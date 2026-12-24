import type { CurrencyCode } from "../../generated/prisma/client.js";
import {
  amounts,
  allow,
  check,
  numberFor,
  priced,
  input,
  audit,
  include,
  missing,
  type Actor,
  type Order,
  type Tx,
} from "./model.js";
import { readDetails, type Draft, type LineInput } from "./schemas.js";

async function rateFor(tx: Tx, currency: CurrencyCode) {
  const rate = await tx.exchangeRate.findFirst({
    where: { currency, day: { lte: new Date() } },
    orderBy: { day: "desc" },
  });
  check(rate && rate.rate.gt(0), "No valid exchange rate for this currency.");
  return { rate: rate.rate, rateDate: rate.day };
}
async function fields(tx: Tx, actor: Actor, data: Draft, existing?: Order) {
  if (data.departmentId) {
    allow(
      data.departmentId === actor.department.id ||
        actor.permissions.includes("orders.manage"),
    );
    check(
      await tx.department.findFirst({
        where: { id: data.departmentId, active: true },
      }),
      "Unknown or inactive department.",
    );
  }
  if (data.supplierId)
    check(
      await tx.supplier.findFirst({
        where: { id: data.supplierId, active: true },
      }),
      "Unknown or inactive supplier.",
    );
  const details = { ...readDetails(existing?.details ?? {}), ...data.details };
  check(
    !details.beforeApproval || details.justification?.trim(),
    "Internal justification is required.",
  );
  check(
    !details.start || !details.end || details.start <= details.end,
    "Invalid recurrence dates.",
  );
  return {
    supplierId: data.supplierId,
    departmentId: data.departmentId,
    description: data.description,
    category: data.category,
    delivery:
      data.delivery === undefined
        ? undefined
        : data.delivery
          ? new Date(data.delivery)
          : null,
    details,
    currency: data.currency,
    ...(existing && (!data.currency || existing.currency === data.currency)
      ? { rate: existing.rate, rateDate: existing.rateDate }
      : await rateFor(tx, data.currency ?? "NOK")),
  };
}
export async function createOrder(
  tx: Tx,
  actor: Actor,
  data: Draft,
  lines: LineInput[],
  requestId: string,
  source?: string,
) {
  allow(actor.permissions.includes("orders.create"));
  const values = await fields(tx, actor, data);
  const sequence = await tx.documentSequence.update({
    where: { documentType: "PO" },
    data: { value: { increment: 1 } },
  });
  const items = lines.map((l, i) => ({
    ...priced(l),
    number: i + 1,
    comment: "",
    cancelled: false,
  }));
  const order = await tx.purchaseOrder.create({
    data: {
      ...values,
      creatorId: actor.id,
      updatedById: actor.id,
      requestId,
      sequence: sequence.value,
      orderNumber: numberFor(sequence.value),
      description: data.description ?? "",
      currency: data.currency ?? "NOK",
      ...amounts(items, values.rate),
      lines: { create: items },
      jobs: { create: data.jobs?.map((job) => ({ job })) ?? [] },
    },
    include,
  });
  await audit(
    tx,
    actor,
    order,
    source ? "COPY" : "CREATE",
    source ? { source } : {},
  );
  return order;
}
export function copyOrder(
  tx: Tx,
  actor: Actor,
  source: Order,
  requestId: string,
) {
  const d = readDetails(source.details);
  const data: Draft = {
    departmentId:
      source.departmentId === actor.department.id ||
      actor.permissions.includes("orders.manage")
        ? source.departmentId
        : null,
    supplierId: source.supplierId,
    category: source.category,
    currency: source.currency,
    description: source.description,
    details: {
      location: d.location,
      address: d.address,
      shipping: d.shipping,
      email: d.email,
      contact: d.contact,
      supplierRef: d.supplierRef,
      message: d.message,
      english: d.english,
      investment: d.investment,
      rechargeable: d.rechargeable,
      recurring: d.recurring,
    },
  };
  return createOrder(
    tx,
    actor,
    data,
    source.lines
      .filter((l) => !l.cancelled)
      .map((l) => ({ ...input(l), package: "" })),
    requestId,
    source.orderNumber,
  );
}
export function editable(actor: Actor, o: Order) {
  allow(
    actor.id === o.creatorId && actor.permissions.includes("orders.create"),
  );
  check(o.status === "DRAFT", "Only drafts are editable.");
}
export async function editOrder(tx: Tx, actor: Actor, o: Order, data: Draft) {
  editable(actor, o);
  const values = await fields(tx, actor, data, o);
  if (data.jobs) {
    await tx.purchaseOrderJobReference.deleteMany({ where: { orderId: o.id } });
    if (data.jobs.length)
      await tx.purchaseOrderJobReference.createMany({
        data: data.jobs.map((job) => ({ orderId: o.id, job })),
      });
  }
  await tx.purchaseOrder.update({
    where: { id: o.id },
    data: { ...values, ...amounts(o.lines, values.rate) },
  });
  return {
    fields: Object.keys(data),
    previousSupplierId: o.supplierId,
    previousDepartmentId: o.departmentId,
    previousCurrency: o.currency,
  };
}
export async function editLine(
  tx: Tx,
  actor: Actor,
  o: Order,
  lineId: number | undefined,
  change: Partial<LineInput> | undefined,
) {
  editable(actor, o);
  if (lineId) {
    const line = o.lines.find((l) => l.id === lineId) ?? missing();
    check(
      !line.cancelled && !line.receipts.length,
      "Historical lines cannot be changed.",
    );
    if (change)
      await tx.purchaseOrderLine.update({
        where: { id: lineId },
        data: priced({ ...input(line), ...change }),
      });
    else await tx.purchaseOrderLine.delete({ where: { id: lineId } });
  } else {
    check(o.lines.length < 200, "Order line limit reached.");
    const added = await tx.purchaseOrderLine.create({
      data: {
        orderId: o.id,
        number: (o.lines.at(-1)?.number ?? 0) + 1,
        comment: "",
        ...priced({ quantity: "1", price: "0", ...change }),
      },
    });
    lineId = added.id;
  }
  const lines = await tx.purchaseOrderLine.findMany({
    where: { orderId: o.id },
  });
  await tx.purchaseOrder.update({
    where: { id: o.id },
    data: amounts(lines, o.rate),
  });
  return { lineId };
}
