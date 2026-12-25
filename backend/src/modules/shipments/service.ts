import { Prisma } from "../../generated/prisma/client.js";
import { ApiError } from "../../middleware/errors.js";
import { decodePdf, maxSize, requireScanner } from "../../lib/pdfUpload.js";
import { readAccess, type Actor } from "../purchase-orders/model.js";
import {
  check,
  date,
  include,
  requireReady,
  today,
  type Change,
  type Draft,
  type Tx,
} from "./model.js";

export function scope(user: number): Prisma.ShipmentWhereInput {
  return { OR: [{ creatorId: user }, { status: { not: "DRAFT" } }] };
}
export async function get(tx: Tx, user: number, id: number) {
  const row = await tx.shipment.findFirst({
    where: { id, ...scope(user) },
    include,
  });
  if (!row) throw new ApiError(404, "NOT_FOUND", "Shipment not found.");
  return row;
}
export function availableOrders(actor: Actor): Prisma.PurchaseOrderWhereInput {
  return { ...readAccess(actor), status: { in: ["APPROVED", "RECEIVED"] } };
}
async function validateLinks(
  tx: Tx,
  actor: Actor,
  d: Pick<Draft, "departmentId" | "orderId">,
) {
  check(
    await tx.department.count({ where: { id: d.departmentId, active: true } }),
    "Select an active department.",
  );
  if (d.orderId)
    check(
      (
        await tx.$queryRaw<
          { id: number }[]
        >`SELECT id FROM PurchaseOrder WHERE id=${d.orderId} AND status IN ('APPROVED','RECEIVED') FOR UPDATE`
      ).length,
      "Choose an accessible approved or received purchase order.",
    );
  if (d.orderId)
    check(
      await tx.purchaseOrder.count({
        where: { id: d.orderId, ...availableOrders(actor) },
      }),
      "Choose an accessible approved or received purchase order.",
    );
}
export function values(d: Draft) {
  const { packages, shippingDate, expected, cost, ...fields } = d;
  check(
    !expected || !shippingDate || expected >= shippingDate,
    "Expected delivery cannot precede shipment.",
  );
  return {
    ...fields,
    cost: cost || null,
    shippingDate: shippingDate ? new Date(shippingDate) : null,
    expected: expected ? new Date(expected) : null,
    packages: {
      create: packages.map((p, i) => ({
        ...p,
        position: i + 1,
        length: p.length || null,
        width: p.width || null,
        height: p.height || null,
        weight: p.weight || null,
      })),
    },
  };
}
export async function audit(
  tx: Tx,
  actorId: number,
  row: { id: number; number: string; status: string; version: number },
  event: string,
  detail: Prisma.InputJsonObject = {},
) {
  await tx.auditLog.create({
    data: {
      actorId,
      shipmentId: row.id,
      action: "SHIPMENT_" + event,
      detail: {
        number: row.number,
        status: row.status,
        version: row.version,
        ...detail,
      },
    },
  });
}
export async function createShipment(
  tx: Tx,
  actor: Actor,
  input: { data: Draft; requestId: string; sourceId?: number },
) {
  if (input.sourceId) await get(tx, actor.id, input.sourceId);
  await validateLinks(tx, actor, input.data);
  const data = values(input.data);
  const sequence = await tx.documentSequence.update({
    where: { documentType: "SH" },
    data: { value: { increment: 1 } },
  });
  const row = await tx.shipment.create({
    data: {
      ...data,
      requestId: input.requestId,
      number: "SH" + String(sequence.value).padStart(5, "0"),
      creatorId: actor.id,
    },
  });
  await audit(
    tx,
    actor.id,
    row,
    input.sourceId ? "COPY" : "CREATE",
    input.sourceId ? { sourceId: input.sourceId } : {},
  );
  return get(tx, actor.id, row.id);
}
export async function changeShipment(
  tx: Tx,
  actor: Actor,
  id: number,
  input: Change,
  production: boolean,
) {
  await tx.$queryRaw`SELECT id FROM Shipment WHERE id=${id} FOR UPDATE`;
  const row = await get(tx, actor.id, id);
  if (row.version !== input.version)
    throw new ApiError(
      409,
      "STALE",
      "Shipment changed. Refresh and reopen it.",
    );
  const editable = row.status === "DRAFT" || row.status === "READY";
  const data: Prisma.ShipmentUncheckedUpdateInput = {
    version: { increment: 1 },
  };
  const day = today();
  const detail: Record<string, string | number> = {
    previousStatus: row.status,
  };
  switch (input.action) {
    case "save": {
      check(editable, "Only unshipped records can be edited.");
      await validateLinks(tx, actor, input.data);
      const { packages, ...fields } = values(input.data);
      Object.assign(data, fields);
      data.packages = { deleteMany: {}, ...packages };
      break;
    }
    case "ready":
      check(row.status === "DRAFT", "Only a draft can be marked ready.");
      await validateLinks(tx, actor, row);
      requireReady(row);
      data.status = "READY";
      break;
    case "ship":
      check(row.status === "READY", "Mark the shipment ready first.");
      await validateLinks(tx, actor, row);
      requireReady(row);
      check(
        input.shippingDate <= day &&
          (!row.expected || input.shippingDate <= date(row.expected)),
        "Shipping date cannot be in the future or after expected delivery.",
      );
      data.status = "SHIPPED";
      data.shippingDate = new Date(input.shippingDate);
      data.tracking = input.tracking;
      break;
    case "tracking":
      check(
        row.status === "SHIPPED",
        "Tracking can only be updated in transit.",
      );
      check(
        input.tracking !== row.tracking,
        "Enter a different tracking number.",
      );
      detail.previousTracking = row.tracking;
      detail.tracking = input.tracking;
      data.tracking = input.tracking;
      break;
    case "deliver":
      check(
        row.status === "SHIPPED" && row.shippingDate,
        "Only shipped packages can be delivered.",
      );
      check(
        input.delivered >= date(row.shippingDate) && input.delivered <= day,
        "Delivery must be between shipping and today.",
      );
      data.status = "DELIVERED";
      data.delivered = new Date(input.delivered);
      break;
    case "cancel":
      check(editable, "Only drafts or ready shipments can be cancelled.");
      data.status = "CANCELLED";
      data.reason = input.reason;
      break;
    case "attach": {
      check(row.status !== "CANCELLED", "Cancelled shipments are read-only.");
      requireScanner(production);
      check(
        row.files.length + input.uploads.length <= 5,
        "Attach at most five PDFs.",
      );
      let total = row.files.reduce((n, f) => n + f.size, 0);
      data.files = {
        create: input.uploads.map((file) => {
          const content = decodePdf(file);
          total += content.length;
          check(total <= maxSize, "Shipment PDFs must total at most 5 MiB.");
          return {
            name: file.name,
            size: content.length,
            uploadedById: actor.id,
            content: new Uint8Array(content),
          };
        }),
      };
      detail.fileCount = input.uploads.length;
      break;
    }
  }
  const updated = await tx.shipment.update({ where: { id }, data, include });
  if (updated.status === "READY") requireReady(updated);
  await audit(tx, actor.id, updated, input.action.toUpperCase(), detail);
  return get(tx, actor.id, id);
}
