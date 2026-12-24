import {
  Prisma,
  type OrderStatus,
  type PurchaseOrderLine,
} from "../../generated/prisma/client.js";
import type { identity } from "../auth/service.js";
import { ApiError } from "../../middleware/errors.js";
import type { LineInput } from "./schemas.js";

export type Actor = Awaited<ReturnType<typeof identity>>;
export type Tx = Prisma.TransactionClient;
export const include = {
  supplier: true,
  department: true,
  creator: { select: { username: true } },
  approver: { select: { username: true } },
  jobs: true,
  lines: {
    orderBy: { number: "asc" },
    include: {
      receipts: { orderBy: { id: "asc" }, include: { reversals: true } },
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
export function priced(line: LineInput) {
  const quantity = new D(line.quantity),
    price = new D(line.price),
    discount = new D(line.discount ?? 0);
  const total = quantity
    .times(price)
    .times(new D(100).minus(discount))
    .div(100)
    .toDecimalPlaces(2);
  return {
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
    "quantity" | "price" | "total" | "cancelled"
  >[],
  rate: Prisma.Decimal,
) {
  let subtotal = new D(0),
    total = new D(0);
  for (const line of lines)
    if (!line.cancelled) {
      subtotal = subtotal.plus(
        new D(line.quantity).times(line.price).toDecimalPlaces(2),
      );
      total = total.plus(line.total);
    }
  return {
    subtotal,
    discount: subtotal.minus(total),
    total,
    nok: total.times(rate).toDecimalPlaces(2),
  };
}
export function access(actor: Actor): Prisma.PurchaseOrderWhereInput {
  const has = (p: string) => actor.permissions.includes(p);
  const OR: Prisma.PurchaseOrderWhereInput[] = [];
  if (has("orders.read.own")) OR.push({ creatorId: actor.id });
  if (has("orders.manage")) OR.push({ status: { not: "DRAFT" } });
  if (has("orders.review.department"))
    OR.push({
      departmentId: actor.department.id,
      status: { in: ["PENDING_APPROVAL", "APPROVED", "RECEIVED"] },
    });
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
