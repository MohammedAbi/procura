import { ApiError } from "../../middleware/errors.js";
import { canCover, currentAuthority } from "../departments/limits.js";
import { checkRouting } from "../departments/companyApproval.js";
import { generalReviewers, approvers } from "../departments/approvals.js";
import { rateFor } from "../rates/service.js";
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
  let approvalEvidence:
    { approvalLimitNok: string | null; netNok: string } | undefined;
  const owner = o.creatorId === a.id;
  const manager = a.permissions.includes("orders.manage");
  const active = o.lines.filter((l) => !l.cancelled);
  const where = { id: o.id };
  async function reviewers() {
    await checkRouting(tx, a.generalApprovers);
    if (!a.generalApprovers.length)
      return o.requestedApproverId === null && o.departmentId
        ? approvers(tx, o.departmentId)
        : [];
    const users = await generalReviewers(tx, a.generalApprovers);
    if (action === "return") return users;
    return users.filter(
      (u) => o.requestedApproverId === null || o.requestedApproverId === u.id,
    );
  }
  async function requirePurchasingAccess() {
    const { customerId, rechargeable } = readDetails(o.details);
    if (rechargeable) {
      check(
        customerId,
        "Select an active customer under Customer Recharge before submitting for approval.",
      );
      check(
        await tx.customer.findFirst({
          where: { id: customerId, active: true },
          select: { id: true },
        }),
        "Select an active customer.",
      );
    }
    check(o.department?.active, "Select an active department.");
    if (o.costCentreId || readDetails(o.details).centre)
      check(
        o.costCentre?.active && o.costCentre.departmentId === o.departmentId,
        "Select an active cost centre in this department.",
      );
    check(
      o.supplier?.active && o.supplier.approvalStatus === "APPROVED",
      "Purchasing requires an active, approved supplier.",
    );
  }
  switch (action) {
    case "submit": {
      allow(owner && a.permissions.includes("orders.submit.own"));
      check(o.status === "DRAFT", "Only drafts may be submitted.");
      await requirePurchasingAccess();
      const details = readDetails(o.details);
      check(
        o.category.trim(),
        "Select a Product Category under Internal Information.",
      );
      check(
        o.description.trim(),
        "Enter an Order Description under Internal Information before submitting for approval.",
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
              l.quantity.isInteger() &&
              l.quantity.gt(0) &&
              l.price.gte(0) &&
              l.discount.gte(0) &&
              l.discount.lte(100),
          ),
        "Supply at least one valid line and complete all active items.",
      );
      check(
        active.every((l) => l.vatCode && l.vatAmount !== null),
        "Select VAT for every active order line.",
      );
      await tx.$queryRaw`SELECT id FROM Department WHERE id=${o.departmentId} FOR UPDATE`;
      const candidates = await reviewers();
      check(
        candidates.some((u) => u.id !== o.creatorId),
        a.generalApprovers.length
          ? "No eligible approver. Select another approver or contact Administration."
          : "No other active approver for this department. Save your draft and contact Administration.",
      );
      const snapshot = await rateFor(tx, o.currency, o);
      check(
        snapshot.rate,
        "Missing " +
          o.currency +
          " exchange rate for the current month. Save the draft and contact Purchasing.",
      );
      const totals = amounts(active, snapshot.rate);
      const authorized = await currentAuthority(
        tx,
        candidates.map((u) => u.id),
      );
      check(
        authorized.some((u) => canCover(u, { ...o, nok: totals.nok })),
        o.requestedApproverId
          ? "The named approver cannot authorize this net NOK amount. Select another reviewer or clear Approver for shared approval."
          : "No independent approver can authorize this net NOK amount. Save the draft and contact Administration.",
      );
      await tx.purchaseOrder.update({
        where,
        data: {
          ...snapshot,
          ...totals,
          status: "PENDING_APPROVAL",
          correction: null,
        },
      });
      break;
    }
    case "approve":
    case "return":
      allow(
        !owner &&
          o.departmentId !== null &&
          (await reviewers()).some((u) => u.id === a.id) &&
          a.permissions.includes("orders.approve.department"),
      );
      check(
        o.status === "PENDING_APPROVAL",
        "Review requires a pending order.",
      );
      if (action === "approve") {
        const [authority] = await currentAuthority(tx, [a.id]);
        if (!authority || !o.nok || !canCover(authority, o))
          throw new ApiError(
            403,
            "APPROVAL_LIMIT",
            "You cannot approve this amount. Another eligible reviewer can approve a shared order, or you can return it for correction.",
          );
        approvalEvidence = {
          approvalLimitNok: authority.approvalLimitNok?.toFixed(2) ?? null,
          netNok: o.nok.toFixed(2),
        };
        await requirePurchasingAccess();
      }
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
      check(
        !(
          await tx.$queryRaw<
            { id: number }[]
          >`SELECT id FROM Shipment WHERE orderId=${o.id} AND status IN ('DRAFT','READY','SHIPPED') FOR UPDATE`
        ).length,
        "An active shipment is linked. Ask Logistics to unlink or cancel unshipped records, or complete delivery first.",
      );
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
  return approvalEvidence ?? (reason ? { reason } : {});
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
        ? { cancelled: true, total: 0, vatAmount: l.vatCode ? 0 : null }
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
