import {
  Prisma,
  type OrderStatus,
  type PurchaseOrderLine,
} from "../../generated/prisma/client.js";
import { vatRates } from "./vat.js";
import type { identity } from "../auth/service.js";
import { ApiError } from "../../middleware/errors.js";
import type { LineInput } from "./schemas.js";

export type Actor = Awaited<ReturnType<typeof identity>>;
export type Tx = Prisma.TransactionClient;
export const fileMetadata = {
  id: true,
  name: true,
  size: true,
  createdAt: true,
  uploadedBy: { select: { username: true } },
} as const;
export const pdfMetadata = {
  id: true,
  name: true,
  revision: true,
  size: true,
  language: true,
  createdAt: true,
  generatedBy: { select: { username: true } },
} as const;

export const include = {
  pdfs: { select: pdfMetadata, orderBy: { revision: "desc" } },
  quotationFiles: { select: fileMetadata, orderBy: { createdAt: "asc" } },
  supplier: {
    select: {
      id: true,
      name: true,
      active: true,
      approvalStatus: true,
      address: true,
      city: true,
      postalCode: true,
      currency: true,
    },
  },
  department: true,
  costCentre: true,
  creator: { select: { username: true } },
  updatedBy: { select: { username: true } },
  requestedApprover: { select: { username: true, displayName: true } },
  approver: { select: { username: true } },
  customerQuotation: { select: { number: true, revision: true } },
  jobs: true,
  lines: {
    orderBy: { number: "asc" },
    include: {
      receipts: {
        orderBy: { id: "asc" },
        include: {
          actor: { select: { username: true } },
          reversals: { include: { actor: { select: { username: true } } } },
        },
      },
    },
  },
} satisfies Prisma.PurchaseOrderInclude;
export type Order = Prisma.PurchaseOrderGetPayload<{ include: typeof include }>;
export function check(ok: unknown, message: string): asserts ok {
  if (!ok) throw new ApiError(422, "INVALID_ORDER", message);
}
export function allow(ok: unknown): asserts ok {
  if (!ok)
    throw new ApiError(
      403,
      "FORBIDDEN",
      "This purchase order action is not permitted.",
    );
}
export function missing(): never {
  throw new ApiError(404, "NOT_FOUND", "Order or item not found.");
}
export function conflict(): never {
  throw new ApiError(
    409,
    "CONFLICT",
    "Duplicate request or order changed. Refresh before retrying.",
  );
}
export function numberFor(value: number) {
  return "PO" + String(value).padStart(5, "0");
}
// Keep intermediate products precise through discount and NOK conversion.
export const D = Prisma.Decimal.clone({ precision: 48 });
export function priced(
  line: LineInput,
  vatCode: PurchaseOrderLine["vatCode"] = line.vatCode ?? null,
) {
  const quantity = new D(line.quantity),
    price = new D(line.price),
    discount = new D(line.discount ?? 0);
  const total = quantity
    .times(price)
    .times(new D(100).minus(discount))
    .div(100)
    .toDecimalPlaces(2);
  return {
    vatCode,
    vatAmount: vatCode
      ? total.times(vatRates[vatCode]).div(100).toDecimalPlaces(2)
      : null,
    quantity,
    price,
    discount,
    total,
    code: line.code ?? "",
    description: line.description ?? "",
    unit: line.unit ?? "",
    package: line.package ?? "",
  };
}
export function input(l: PurchaseOrderLine): LineInput {
  return {
    vatCode: l.vatCode ?? undefined,
    code: l.code,
    description: l.description,
    unit: l.unit,
    quantity: l.quantity.toFixed(),
    price: l.price.toFixed(),
    discount: l.discount.toFixed(),
    package: l.package,
  };
}
export function amounts(
  lines: Pick<
    PurchaseOrderLine,
    "quantity" | "price" | "total" | "cancelled" | "vatCode" | "vatAmount"
  >[],
  rate: Prisma.Decimal | null,
) {
  let vatTotal = new D(0),
    reverseVat = new D(0),
    complete = true;
  let subtotal = new D(0),
    total = new D(0);
  for (const line of lines)
    if (!line.cancelled) {
      subtotal = subtotal.plus(
        new D(line.quantity).times(line.price).toDecimalPlaces(2),
      );
      total = total.plus(line.total);
      if (line.vatAmount === null || !line.vatCode) complete = false;
      else if (line.vatCode === "REVERSE25")
        reverseVat = reverseVat.plus(line.vatAmount);
      else vatTotal = vatTotal.plus(line.vatAmount);
    }
  return {
    subtotal,
    vatTotal: complete ? vatTotal : null,
    reverseVat: complete ? reverseVat : null,
    grossTotal: complete ? total.plus(vatTotal) : null,
    discount: subtotal.minus(total),
    total,
    nok: rate ? total.times(rate).toDecimalPlaces(2) : null,
  };
}
// Only read endpoints use the cross-department administrator grant.
export function readAccess(actor: Actor): Prisma.PurchaseOrderWhereInput {
  return actor.permissions.includes("orders.read.all") ? {} : access(actor);
}
export function access(actor: Actor): Prisma.PurchaseOrderWhereInput {
  const has = (p: string) => actor.permissions.includes(p);
  const OR: Prisma.PurchaseOrderWhereInput[] = [];
  if (has("orders.read.own")) OR.push({ creatorId: actor.id });
  if (has("orders.manage")) OR.push({ status: { not: "DRAFT" } });
  if (has("orders.review.department")) {
    const general = actor.generalApprovers.length > 0;
    OR.push({
      departmentId: { in: actor.approvalDepartments.map((d) => d.id) },
      status: {
        in: general
          ? ["APPROVED", "RECEIVED"]
          : ["PENDING_APPROVAL", "APPROVED", "RECEIVED"],
      },
    });
    if (
      actor.generalApprovers.includes(actor.username) &&
      has("orders.approve.department")
    ) {
      OR.push(
        { status: "PENDING_APPROVAL" },
        { approverId: actor.id, status: { in: ["APPROVED", "RECEIVED"] } },
      );
    }
  }
  if (has("receipts.create") || has("receipts.reverse"))
    OR.push({ status: { in: ["APPROVED", "RECEIVED"] } });
  return { OR };
}
export async function load(tx: Tx, actor: Actor, id: number) {
  return (
    (await tx.purchaseOrder.findFirst({
      where: { id, ...access(actor) },
      include,
    })) ?? missing()
  );
}
export async function audit(
  tx: Tx,
  actor: Actor,
  order: { id: number; orderNumber: string; status: OrderStatus },
  action: string,
  detail: Prisma.InputJsonObject = {},
) {
  await tx.auditLog.create({
    data: {
      actorId: actor.id,
      orderId: order.id,
      status: order.status,
      action,
      detail: {
        entity: "PurchaseOrder",
        orderNumber: order.orderNumber,
        previousStatus: null,
        newStatus: order.status,
        ...detail,
      },
    },
  });
}
