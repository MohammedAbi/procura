import { type Actor, type Audit, roles } from "./workflow";
import { statuses } from "./orders";
import type { Order, Line } from "./orders";
import { rates, rateDate, totals } from "./pricing";

export const currentUser = "DEMO01";
export const defaults = {
  location: "",
  ourReference: "",
  supplierLimsNumber: "",
  quotationReference: "",
  quotationDate: "",
  address: "",
  shipping: "",
  email: "",
  project: "",
  requested: "",
  message: "",
  customerId: null,
  customerQuotationId: null,
  customer: "",
  customerReference: "",
  frequency: "",
  start: "",
  end: "",
  car: "",
  english: true,
  direct: false,
  beforeApproval: false,
  modified: "",
  modifiedBy: "",
  rate: 1,
  rateDate,
  nok: 0,
};
export function blankLine(currency: string): Line {
  return {
    code: "",
    description: "",
    quantity: 1,
    unit: "pcs",
    price: 0,
    discount: 0,
    package: "",
    currency,
    internal: "",
    number: 0,
    remaining: 1,
    complete: false,
    received: 0,
    total: 0,
    date: "",
    receiver: "",
    comment: "",
  };
}
export function newDraft(source?: Order, actor: string = currentUser): Order {
  const base: Order = {
    ...defaults,
    id: 0,
    reference: "",
    supplier: "",
    supplierRef: "",
    contact: "",
    category: "",
    description: "",
    department: "",
    creator: actor,
    created: "",
    delivery: "",
    total: 0,
    currency: "NOK",
    commented: false,
    rechargeable: false,
    investment: false,
    recurring: false,
    status: "DRAFT",
    centre: "",
    job: "",
    justification: "",
    approver: "",
    approval: "",
    cancellation: "",
    lines: [],
    files: [],
    requested: actor,
  };
  if (!source) return base;
  const s = source;
  return {
    ...base,
    supplier: s.supplier,
    supplierRef: s.supplierRef,
    contact: s.contact,
    email: s.email,
    location: s.location,
    address: s.address,
    shipping: s.shipping,
    department: s.department,
    category: s.category,
    centre: s.centre,
    description:
      s.job && s.description.endsWith(", " + s.job)
        ? s.description.slice(0, -s.job.length - 2)
        : s.description,
    currency: s.currency,
    rate: rates[s.currency] ?? 1,
    rechargeable: s.rechargeable,
    investment: s.investment,
    english: s.english,
    recurring: s.recurring,
    frequency: s.frequency,
    message: s.message,
    lines: s.lines
      .filter((l) => !l.cancelled)
      .map((l) => ({
        ...blankLine(s.currency),
        code: l.code,
        description: l.description,
        quantity: l.quantity,
        unit: l.unit,
        price: l.price,
        discount: l.discount,
        vatCode: l.vatCode,
      })),
  };
}
const storageKey = "procura.demo.drafts.v1";
export function savedOrders(): Order[] {
  const data: Order[] = JSON.parse(localStorage.getItem(storageKey) ?? "[]");
  if (
    !Array.isArray(data) ||
    data.some(
      (o) =>
        !statuses.some(([status]) => status === o.status) ||
        !Object.hasOwn(roles, o.creator) ||
        !Array.isArray(o.lines),
    )
  )
    throw new Error("Invalid demo data");
  return data;
}
export function storeOrder(saved: Order, orders: Order[]) {
  localStorage.setItem(
    storageKey,
    JSON.stringify([saved, ...orders.filter((d) => d.id !== saved.id)]),
  );
  return saved;
}
export function saveDraft(
  order: Order,
  original?: Order,
  actor: Actor = currentUser,
  submit?: (saved: Order) => Order,
): Order {
  const drafts = savedOrders();
  const existing = drafts.find((o) => o.id === order.id) ?? original;
  if (
    !Object.hasOwn(roles, actor) ||
    order.status !== "DRAFT" ||
    order.creator !== actor ||
    (order.id &&
      (!existing ||
        existing.status !== "DRAFT" ||
        existing.creator !== actor ||
        existing.history?.length !== order.history?.length ||
        existing.modified !== order.modified))
  )
    throw new Error("This draft has changed. Refresh before editing.");
  const id = order.id || Math.max(32307, ...drafts.map((d) => d.id)) + 1;
  const reference = existing?.reference ?? "PO" + (id - 959);
  const now = new Date().toISOString();
  if (
    order.lines.some(
      (l) =>
        !Number.isInteger(l.quantity) ||
        l.quantity <= 0 ||
        !Number.isFinite(l.price) ||
        l.price < 0 ||
        !Number.isFinite(l.discount) ||
        l.discount < 0 ||
        l.discount > 100,
    )
  )
    throw new Error("Check quantities, prices and discounts.");
  if (order.beforeApproval && !order.justification.trim())
    throw new Error(
      "Enter an internal justification for ordering before approval.",
    );
  const rate = rates[order.currency] ?? 1;
  const sums = totals(order.lines, rate);
  const event: Audit = {
    action: existing ? "Save Draft" : "Create Draft",
    status: "DRAFT",
    stamp: now,
    actor,
    note: "",
  };
  const saved: Order = {
    ...order,
    history: [...(existing?.history ?? []), event],
    movements: existing?.movements ?? [],
    correction: existing?.correction ?? "",
    approval: "",
    approver: "",
    cancellation: "",
    id,
    reference,
    created:
      existing?.created ||
      new Intl.DateTimeFormat("sv-SE", { timeZone: "Europe/Oslo" }).format(
        new Date(),
      ),
    modified: now,
    modifiedBy: actor,
    rate,
    rateDate,
    total: sums.total,
    nok: sums.nok,
    commented: order.lines.some((l) => l.comment),
    lines: order.lines.map((l, i) => ({
      ...l,
      received: 0,
      complete: false,
      receiver: "",
      date: "",
      number: i + 1,
      internal: l.internal || crypto.randomUUID().slice(0, 8),
      currency: order.currency,
      remaining: l.cancelled ? 0 : l.quantity,
      total: sums.values[i] ?? 0,
    })),
  };
  return storeOrder(submit ? submit(saved) : saved, drafts);
}
