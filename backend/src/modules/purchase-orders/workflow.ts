import {
  amounts,
  allow,
  check,
  missing,
  type Actor,
  type Order,
  type Tx,
} from "./model.js";
import { readDetails } from "./schemas.js";

export type Transition =
  "submit" | "return" | "approve" | "cancel" | "reactivate";
export async function transition(
  tx: Tx,
  a: Actor,
  o: Order,
  action: Transition,
  reason?: string,
) {
  const owner = o.creatorId === a.id;
  const manager = a.permissions.includes("orders.manage");
  const active = o.lines.filter((l) => !l.cancelled);
  const where = { id: o.id };
  switch (action) {
    case "submit": {
      allow(owner && a.permissions.includes("orders.submit.own"));
      check(o.status === "DRAFT", "Only drafts may be submitted.");
      const details = readDetails(o.details);
      check(
        o.supplier?.active &&
          o.department?.active &&
          o.category.trim() &&
          o.description.trim(),
        "Supply an active supplier, department, category and description.",
      );
      check(
        !details.investment || details.car?.trim(),
        "A CAR reference is required.",
      );
      check(
        !details.beforeApproval || details.justification?.trim(),
        "A justification is required.",
      );
      check(
        active.length &&
          active.every(
            (l) =>
              l.description.trim() &&
              l.unit.trim() &&
              l.quantity.gt(0) &&
              l.price.gte(0) &&
              l.discount.gte(0) &&
              l.discount.lte(100),
          ),
        "Supply at least one valid line and complete all active items.",
      );
      await tx.purchaseOrder.update({
        where,
        data: { status: "PENDING_APPROVAL", correction: null },
      });
      break;
    }
    case "approve":
    case "return":
      allow(
        !owner &&
          a.department.id === o.departmentId &&
          a.permissions.includes("orders.approve.department"),
      );
      check(
        o.status === "PENDING_APPROVAL",
        "Review requires a pending order.",
      );
      if (action === "return") check(reason, "Enter a correction reason.");
      await tx.purchaseOrder.update({
        where,
        data:
          action === "approve"
            ? { status: "APPROVED", approverId: a.id, approvedAt: new Date() }
            : { status: "DRAFT", correction: reason },
      });
      break;
    case "cancel":
      allow(manager || (owner && o.status !== "APPROVED"));
      check(
        ["DRAFT", "PENDING_APPROVAL", "APPROVED"].includes(o.status) &&
          !o.lines.some((l) => l.received.gt(0)),
        "Cannot cancel this order while receipts are active or the order is closed.",
      );
      check(reason, "Enter a cancellation reason.");
      await tx.purchaseOrder.update({
        where,
        data: { status: "CANCELLED", cancellation: reason },
      });
      break;
    case "reactivate":
      allow(owner || manager);
      check(
        o.status === "CANCELLED",
        "Only cancelled orders may be reactivated.",
      );
      await tx.purchaseOrder.update({
        where,
        data: {
          status: "DRAFT",
          cancellation: null,
          approverId: null,
          approvedAt: null,
        },
      });
  }
  return reason ? { reason } : {};
}
export async function items(
  tx: Tx,
  a: Actor,
  o: Order,
  lineIds: number[],
  message: string,
  cancel: boolean,
) {
  const manager = a.permissions.includes("orders.manage");
  allow(
    manager ||
      (!cancel &&
        (a.id === o.creatorId || a.permissions.includes("receipts.create"))),
  );
  check(o.status === "APPROVED", "Select an approved order.");
  for (const id of lineIds) {
    const l = o.lines.find((l) => l.id === id) ?? missing();
    check(
      !l.cancelled &&
        l.received.lt(l.quantity) &&
        (!cancel || l.received.isZero()),
      "Select eligible outstanding items.",
    );
    const updated = await tx.purchaseOrderLine.update({
      where: { id },
      data: cancel
        ? { cancelled: true, total: 0 }
        : { comment: [l.comment, message].filter(Boolean).join("\n") },
    });
    Object.assign(l, updated);
  }
  if (cancel) {
    const active = o.lines.filter((l) => !l.cancelled);
    check(active.length, "Use Cancel Order for the last active line.");
    await tx.purchaseOrder.update({
      where: { id: o.id },
      data: {
        ...amounts(active, o.rate),
        status: active.every((l) => l.received.eq(l.quantity))
          ? "RECEIVED"
          : "APPROVED",
      },
    });
  }
  return { lineIds, message };
}
