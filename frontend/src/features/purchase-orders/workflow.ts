import type { User } from "../../services/http";
import { totals } from "./pricing";
import Decimal from "decimal.js";
import type { Line, Order, Status } from "./orders";

export const roles = {
  DEMO01: "Employee",
  DEMO02: "Approver",
  DEMO03: "Purchasing Manager",
  DEMO04: "Approver",
  DEMO05: "Employee",
  DEMO06: "Employee",
  DEMO07: "Employee",
  DEMO08: "Logistics",
  DEMO09: "Employee",
  DEMO10: "Employee",
} as const;
export type Actor = keyof typeof roles;
export const itemActions = [
  "Receive Item",
  "Reverse Receipt",
  "Comment on Item",
  "Cancel Item",
] as const;
export type ItemAction = (typeof itemActions)[number];
export type Action =
  | ItemAction
  | "Submit for Approval"
  | "Approve"
  | "Return for Correction"
  | "Cancel Order"
  | "Reactivate"
  | "Receive Entire Order";
export type Request = {
  action: Action;
  reason?: string;
  date?: string;
  comment?: string;
  items?: { line: string; quantity: number }[];
  selected?: string[];
  reversals?: { receipt: string; quantity: number }[];
  receipt?: string;
  quantity?: number;
};
export type Movement = {
  id: string;
  line: string;
  quantity: number;
  date: string;
  user: string;
  comment: string;
  stamp: string;
  reverses?: string;
};
export type Audit = {
  action: string;
  actor: string;
  stamp: string;
  status: Status;
  note: string;
};
export function today() {
  return new Intl.DateTimeFormat("sv-SE", { timeZone: "Europe/Oslo" }).format(
    new Date(),
  );
}
export function outstanding(line: Line) {
  return !line.cancelled && line.remaining > 0;
}
function has(actor: Actor | User, permission: string) {
  if (typeof actor !== "string") return actor.permissions.includes(permission);
  const role = roles[actor];
  switch (permission) {
    case "orders.manage":
    case "receipts.reverse":
      return role === "Purchasing Manager";
    case "orders.approve.department":
      return role === "Approver";
    case "receipts.create":
      return role === "Logistics";
    default:
      return false;
  }
}
export function eligible(
  order: Order,
  actor: Actor | User,
  line: Line,
  action: ItemAction,
) {
  if (
    line.cancelled ||
    (typeof actor === "string" && !Object.hasOwn(roles, actor))
  )
    return false;
  const manager = has(actor, "orders.manage");
  const receiver =
    (typeof actor === "string" ? actor : actor.username) === order.creator ||
    has(actor, "receipts.create");
  if (action === "Reverse Receipt")
    return (
      has(actor, "receipts.reverse") &&
      line.received > 0 &&
      (order.status === "RECEIVED" || order.status === "APPROVED")
    );
  if (order.status !== "APPROVED" || !outstanding(line)) return false;
  switch (action) {
    case "Receive Item":
      return receiver;
    case "Comment on Item":
      return receiver || manager;
    case "Cancel Item":
      return (
        manager &&
        line.received === 0 &&
        order.lines.some(
          (other) => !other.cancelled && other.internal !== line.internal,
        )
      );
  }
}
export function permitted(order: Order, actor: Actor | User, action: Action) {
  if (typeof actor === "string" && !Object.hasOwn(roles, actor)) return false;
  const owner =
      (typeof actor === "string" ? actor : actor.username) === order.creator,
    manager = has(actor, "orders.manage"),
    approver =
      has(actor, "orders.approve.department") &&
      (typeof actor === "string" ||
        (actor.generalApprovers?.length
          ? actor.generalApprovers.includes(actor.username) &&
            (action === "Return for Correction" ||
              !order.requestedApproverId ||
              actor.id === order.requestedApproverId)
          : !order.requestedApproverId &&
            (actor.approvalDepartments?.some(
              (d) => d.name === order.department,
            ) ??
              order.department === actor.department.name)));
  const received = order.lines.some((l) => l.received > 0);
  switch (action) {
    case "Submit for Approval":
      return (
        owner &&
        (typeof actor === "string" ||
          actor.permissions.includes("orders.submit.own")) &&
        order.status === "DRAFT"
      );
    case "Approve":
    case "Return for Correction":
      return (
        approver &&
        !owner &&
        order.status === "PENDING_APPROVAL" &&
        (action === "Return for Correction" ||
          typeof actor === "string" ||
          (order.nok != null &&
            (actor.approvalLimitNok == null ||
              new Decimal(order.nok).lte(actor.approvalLimitNok))))
      );
    case "Cancel Order":
      return (
        !received &&
        ((owner && ["DRAFT", "PENDING_APPROVAL"].includes(order.status)) ||
          (manager && ["PENDING_APPROVAL", "APPROVED"].includes(order.status)))
      );
    case "Reactivate":
      return order.status === "CANCELLED" && (manager || owner) && !received;
    case "Receive Entire Order":
      return order.lines.some((line) =>
        eligible(order, actor, line, "Receive Item"),
      );
    case "Receive Item":
    case "Reverse Receipt":
    case "Comment on Item":
    case "Cancel Item":
      return order.lines.some((line) => eligible(order, actor, line, action));
  }
}
export function activeReceipts(order: Order) {
  const log = order.movements ?? [];
  return log
    .filter((m) => !m.reverses)
    .map((m) => ({
      ...m,
      available: log
        .filter((r) => r.reverses === m.id)
        .reduce((q, r) => q.minus(r.quantity), new Decimal(m.quantity))
        .toNumber(),
    }))
    .filter((m) => m.available > 0);
}
function validAmount(q: number, max: number) {
  if (!Number.isFinite(q) || q <= 0 || q > max || !Number.isInteger(q))
    throw new Error(
      "Enter a positive quantity within the available balance, with up to three decimal places.",
    );
}
function validDay(value: string) {
  const d = new Date(value + "T00:00:00Z");
  return (
    Number.isFinite(d.valueOf()) &&
    d.toISOString().slice(0, 10) === value &&
    value <= today()
  );
}

export function transition(
  order: Order,
  actor: Actor,
  request: Request,
  validSupplier: (name: string) => boolean,
): Order {
  const { action } = request;
  if (!permitted(order, actor, action))
    throw new Error(
      "This action is unavailable for the selected user or order status.",
    );
  const reason = request.reason?.trim() ?? "";
  const stamp = new Date().toISOString();
  const next: Order = { ...order, modified: stamp, modifiedBy: actor };
  let note = reason;
  switch (action) {
    case "Submit for Approval": {
      if (!validSupplier(order.supplier))
        throw new Error("Select a registered supplier.");
      if (!order.department.trim())
        throw new Error("Select an active department.");
      if (!order.category.trim())
        throw new Error(
          "Select a Product Category under Internal Information.",
        );
      if (!order.description.trim())
        throw new Error(
          "Enter an Order Description under Internal Information before submitting for approval.",
        );
      if (order.investment && !order.car.trim())
        throw new Error("Enter a CAR reference for this investment.");
      if (order.beforeApproval && !order.justification.trim())
        throw new Error("Enter an internal justification.");
      const active = order.lines.filter((l) => !l.cancelled);
      if (
        !active.length ||
        active.some(
          (l) =>
            !l.description.trim() ||
            !l.unit.trim() ||
            !Number.isFinite(l.quantity) ||
            l.quantity <= 0 ||
            !Number.isInteger(l.quantity) ||
            !Number.isFinite(l.price) ||
            l.price < 0 ||
            !Number.isFinite(l.discount) ||
            l.discount < 0 ||
            l.discount > 100,
        )
      )
        throw new Error(
          "Add at least one line and check descriptions, units, quantities, prices and discounts.",
        );
      next.status = "PENDING_APPROVAL";
      next.correction = "";
      break;
    }
    case "Approve":
      next.status = "APPROVED";
      next.approver = actor;
      next.approval = today();
      break;
    case "Return for Correction":
      if (!reason) throw new Error("Enter a reason for returning this order.");
      next.status = "DRAFT";
      next.correction = reason;
      break;
    case "Cancel Order":
      if (!reason) throw new Error("Enter a cancellation reason.");
      next.status = "CANCELLED";
      next.cancellation = reason;
      break;
    case "Reactivate":
      next.status = "DRAFT";
      next.approver = "";
      next.approval = "";
      next.cancellation = "";
      break;
    case "Comment on Item":
    case "Cancel Item": {
      const selected = new Set(request.selected);
      const lines = order.lines.filter((l) => selected.has(l.internal));
      if (
        !selected.size ||
        lines.length !== selected.size ||
        lines.some((l) => !eligible(order, actor, l, action))
      )
        throw new Error("Select eligible order lines.");
      const cancel = action === "Cancel Item";
      const message = cancel ? reason : request.comment?.trim();
      if (!message)
        throw new Error(
          cancel ? "Enter a cancellation reason." : "Enter a comment.",
        );
      note = "Lines " + lines.map((l) => l.number).join(", ") + " · " + message;
      next.lines = order.lines.map((l) => {
        if (!selected.has(l.internal)) return l;
        if (cancel) return { ...l, cancelled: true, remaining: 0, total: 0 };
        return {
          ...l,
          comment: [l.comment, message].filter(Boolean).join("\n"),
        };
      });
      if (cancel) {
        const active = next.lines.filter((l) => !l.cancelled);
        if (!active.length)
          throw new Error("Keep at least one active line or use Cancel Order.");
        const amounts = totals(next.lines, order.rate ?? 0);
        next.total = amounts.total;
        next.nok = order.rate === null ? null : amounts.nok;
        if (active.every((l) => l.complete)) next.status = "RECEIVED";
      } else next.commented = true;
      break;
    }
    case "Receive Entire Order":
    case "Receive Item":
    case "Reverse Receipt": {
      const log = [...(order.movements ?? [])];
      const reversal = action === "Reverse Receipt";
      const day = reversal ? today() : (request.date ?? "");
      if (!validDay(day))
        throw new Error("Enter a valid receipt date no later than today.");
      const items: {
        line: string;
        quantity: number;
        receipt?: Movement & { available: number };
      }[] = [];
      if (reversal) {
        const entries =
          request.reversals ??
          (request.receipt
            ? [{ receipt: request.receipt, quantity: request.quantity ?? 0 }]
            : []);
        if (!reason || !entries.length)
          throw new Error("Select an active receipt and enter a reason.");
        const available = new Map(activeReceipts(order).map((m) => [m.id, m]));
        for (const entry of entries) {
          const receipt = available.get(entry.receipt);
          if (!receipt)
            throw new Error("Select each active receipt only once.");
          available.delete(entry.receipt);
          items.push({ line: receipt.line, quantity: entry.quantity, receipt });
        }
      } else {
        const selected =
          action === "Receive Entire Order"
            ? order.lines
                .filter(outstanding)
                .map((l) => ({ line: l.internal, quantity: l.remaining }))
            : (request.items ?? []);
        if (
          !selected.length ||
          new Set(selected.map((i) => i.line)).size !== selected.length
        )
          throw new Error("Select one or more distinct lines.");
        for (const { line, quantity } of selected)
          items.push({ line, quantity });
      }
      next.lines = order.lines.map((l) => ({ ...l }));
      const changes: string[] = [];
      for (const item of items) {
        const { receipt } = item;
        const l = next.lines.find((l) => l.internal === item.line);
        if (!l || l.cancelled) throw new Error("Select an active order line.");
        validAmount(
          item.quantity,
          receipt
            ? Math.min(receipt.available, l.received)
            : new Decimal(l.quantity).minus(l.received).toNumber(),
        );
        const movement = {
          id: crypto.randomUUID(),
          line: l.internal,
          quantity: item.quantity,
          date: day,
          user: actor,
          comment: reversal ? reason : (request.comment?.trim() ?? ""),
          stamp,
          reverses: receipt?.id,
        };
        log.push(movement);
        l.received = new Decimal(l.received)
          .plus(reversal ? -item.quantity : item.quantity)
          .toNumber();
        l.remaining = new Decimal(l.quantity).minus(l.received).toNumber();
        l.complete = l.remaining === 0;
        changes.push("Line " + l.number + " × " + item.quantity);
      }
      next.movements = log;
      const remaining = activeReceipts(next);
      for (const l of next.lines) {
        const latest = remaining.filter((m) => m.line === l.internal).at(-1);
        l.date = latest?.date ?? "";
        l.receiver = latest?.user ?? "";
      }
      next.status = next.lines.every((l) => l.cancelled || l.complete)
        ? "RECEIVED"
        : "APPROVED";
      note = [changes.join(", "), reversal ? reason : request.comment]
        .filter(Boolean)
        .join(" · ");
      break;
    }
  }
  next.history = [
    ...(order.history ?? []),
    { action, actor, stamp, status: next.status, note },
  ];
  return next;
}
