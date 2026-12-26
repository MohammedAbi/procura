import { jobNumbers } from "../../utils/registration";
import { encodePdf } from "../../utils/encodePdf";
import type { SupplierOption } from "../registers/suppliers";
import Decimal from "decimal.js";
import { api } from "../../services/http";
import { newDraft } from "./drafts";
import type { Order, Line, Status, OrderPdf } from "./orders";
import type { Request, Movement } from "./workflow";

const base = "/purchase-orders";
export const pdfUrl = (orderId: number, id: string) =>
  "/api/v1" + base + "/" + orderId + "/pdfs/" + id;
export async function generatePdf(order: Order) {
  return (
    await api<{ data: OrderPdf }>(base + "/" + order.id + "/pdfs", {
      version: order.version,
    })
  ).data;
}
type Named = { id: number; name: string };
export type Lookups = {
  approvers: {
    id: number;
    username: string;
    displayName: string;
    approvalLimitNok?: string | null;
  }[];
  customerQuotations: {
    id: number;
    number: string;
    revision: number;
    customerId: number;
    reference: string;
  }[];
  customers: (Named & { number: string })[];
  suppliers: SupplierOption[];
  departments: (Named & { costCentres: { name: string; code: string }[] })[];
};
type Person = { username: string };
type Entry = { id: number; actor: Person; quantity: string; createdAt: string };
type Receipt = Entry & {
  date: string;
  comment: string;
  reversals: (Entry & { reason: string })[];
};
type StoredLine = Pick<
  Line,
  | "code"
  | "unit"
  | "description"
  | "package"
  | "number"
  | "comment"
  | "cancelled"
> & {
  id: number;
  quantity: string;
  price: string;
  total: string;
  received: string;
  discount: string;
  vatCode?: Line["vatCode"];
  vatAmount: string | null;
  receipts: Receipt[];
};
type Stored = {
  supportingFiles?: Order["supportingFiles"];
  shipments?: Order["shipments"];
  readOnly?: boolean;
  vatTotal: string | null;
  reverseVat: string | null;
  grossTotal: string | null;
  pdfs?: OrderPdf[];
  id: number;
  version: number;
  customerQuotationId: number | null;
  customerQuotation: Order["customerQuotation"];
  orderNumber: string;
  status: Status;
  creator: Person;
  updatedBy?: Person;
  createdAt: string;
  updatedAt: string;
  requestedApproverId: number | null;
  requestedApprover?: Person;
  approver?: Person;
  approvedAt?: string;
  correction?: string;
  cancellation?: string;
  supplier?: Named & Order["supplierReview"];
  department?: Named;
  category: string;
  description: string;
  delivery?: string;
  details: Partial<Order> & { documentLanguage?: "en" | "nb" };
  quotationFiles?: {
    id: string;
    name: string;
    size: number;
    createdAt: string;
    uploadedBy: Person;
  }[];
  jobs: { job: string }[];
  currency: string;
  rate: string | null;
  rateDate: string | null;
  total: string;
  nok: string | null;
  lines?: StoredLine[];
  _count?: { lines: number };
  history?: {
    actor: Person;
    action: string;
    createdAt: string;
    status: Status;
    detail?: { message?: string; reason?: string; comment?: string };
  }[];
};
const day = (value?: string) => value?.slice(0, 10) ?? "";
export function fromApi(o: Stored): Order {
  const movements: Movement[] = [];
  const lines = (o.lines ?? []).map((l) => {
    let last: Receipt | undefined;
    for (const r of l.receipts) {
      const line = String(l.id);
      movements.push({
        id: String(r.id),
        line,
        quantity: Number(r.quantity),
        date: day(r.date),
        user: r.actor.username,
        comment: r.comment,
        stamp: r.createdAt,
      });
      let active = new Decimal(r.quantity);
      for (const v of r.reversals) {
        movements.push({
          id: "rev-" + v.id,
          line,
          quantity: Number(v.quantity),
          date: day(v.createdAt),
          user: v.actor.username,
          comment: v.reason,
          stamp: v.createdAt,
          reverses: String(r.id),
        });
        active = active.minus(v.quantity);
      }
      if (active.gt(0)) last = r;
    }
    const remaining = l.cancelled
      ? 0
      : new Decimal(l.quantity).minus(l.received).toNumber();
    return {
      number: l.number,
      internal: String(l.id),
      description: l.description,
      code: l.code,
      unit: l.unit,
      package: l.package,
      comment: l.comment,
      cancelled: l.cancelled,
      price: Number(l.price),
      discount: Number(l.discount),
      vatCode: l.vatCode ?? undefined,
      vatAmount: l.vatAmount === null ? null : Number(l.vatAmount),
      quantity: Number(l.quantity),
      received: Number(l.received),
      total: Number(l.total),
      remaining,
      complete: !l.cancelled && !remaining,
      currency: o.currency,
      date: day(last?.date),
      receiver: last?.actor.username ?? "",
    };
  });
  return {
    ...newDraft(undefined, o.creator.username),
    ...o.details,
    english: o.details?.documentLanguage !== "nb",
    readOnly: o.readOnly,
    customerQuotationId: o.customerQuotationId,
    customerQuotation: o.customerQuotation,
    pdfs: o.pdfs ?? [],
    supportingFiles: o.supportingFiles,
    shipments: o.shipments,
    quotationDate: o.details?.quotationDate ?? "",
    files: (o.quotationFiles ?? []).map((f) => ({
      id: f.id,
      name: f.name,
      bytes: f.size,
      size: Math.ceil(f.size / 1024) + " KB",
      date: day(f.createdAt),
      user: f.uploadedBy.username,
    })),
    start: o.details?.start ?? "",
    end: o.details?.end ?? "",
    id: o.id,
    version: o.version,
    reference: o.orderNumber,
    status: o.status,
    creator: o.creator.username,
    created: day(o.createdAt),
    modified: o.updatedAt,
    modifiedBy: o.updatedBy?.username ?? "",
    requestedApproverId: o.requestedApproverId,
    requestedApprover: o.requestedApprover?.username,
    approver: o.approver?.username ?? "",
    approval: day(o.approvedAt),
    correction: o.correction ?? "",
    cancellation: o.cancellation ?? "",
    supplierReview: o.supplier,
    supplier: o.supplier?.name ?? "",
    department: o.department?.name ?? "",
    description: o.description,
    category: o.category,
    delivery: day(o.delivery),
    job: o.jobs.map((j) => j.job).join(", "),
    currency: o.currency,
    rate: o.rate === null ? null : Number(o.rate),
    rateDate: day(o.rateDate ?? undefined),
    total: Number(o.total),
    vatTotal: o.vatTotal === null ? null : Number(o.vatTotal),
    reverseVat: o.reverseVat === null ? null : Number(o.reverseVat),
    grossTotal: o.grossTotal === null ? null : Number(o.grossTotal),
    nok: o.nok === null ? null : Number(o.nok),
    lines,
    commented: !!o._count?.lines || lines.some((l) => !!l.comment),
    movements: movements.sort((a, b) => a.stamp.localeCompare(b.stamp)),
    history: o.history?.map((e) => ({
      action: e.action,
      actor: e.actor.username,
      stamp: e.createdAt,
      status: e.status,
      note: e.detail?.reason ?? e.detail?.comment ?? e.detail?.message ?? "",
    })),
  };
}
export const lookups = async (signal: AbortSignal) =>
  (await api<{ data: Lookups }>(base + "/lookups", undefined, signal)).data;
export const detail = async (id: number, signal: AbortSignal) =>
  fromApi(
    (await api<{ data: Stored }>(base + "/" + id, undefined, signal)).data,
  );
type ListRow = Pick<
  Stored,
  | "id"
  | "version"
  | "orderNumber"
  | "status"
  | "createdAt"
  | "updatedAt"
  | "creator"
  | "category"
  | "description"
  | "delivery"
  | "currency"
  | "total"
  | "_count"
> & {
  supplier: { name: string } | null;
  department: { name: string } | null;
  details: Pick<
    Order,
    | "supplierRef"
    | "rechargeable"
    | "beforeApproval"
    | "investment"
    | "recurring"
  >;
};
function listOrder(row: ListRow): Order {
  return {
    ...newDraft(undefined, row.creator.username),
    ...row.details,
    id: row.id,
    version: row.version,
    reference: row.orderNumber,
    status: row.status,
    created: day(row.createdAt),
    modified: row.updatedAt,
    delivery: day(row.delivery),
    supplier: row.supplier?.name ?? "",
    department: row.department?.name ?? "",
    category: row.category,
    description: row.description,
    currency: row.currency,
    total: Number(row.total),
    commented: !!row._count?.lines,
  };
}
export async function page(query: string, signal: AbortSignal) {
  const response = await api<{
    data: ListRow[];
    meta: { total: number; page: number };
  }>(base + "?" + query, undefined, signal);
  return { rows: response.data.map(listOrder), ...response.meta };
}
function lookup(values: Named[], name: string, label: string) {
  if (!name.trim()) return null;
  const value = values.find(
    (v) => v.name.toLowerCase() === name.trim().toLowerCase(),
  );
  if (!value)
    throw new Error(
      "Choose a listed " +
        label +
        " or clear the field to save an incomplete draft.",
    );
  return value.id;
}
export async function save(
  o: Order,
  submit: boolean,
  options: Lookups,
  requestId: string,
  source?: Order,
) {
  const {
    supplierRef,
    contact,
    location,
    address,
    shipping,
    email,
    centre,
    project,
    requested,
    message,
    justification,
    rechargeable,
    customer,
    customerReference,
    beforeApproval,
    recurring,
    frequency,
    start,
    end,
    english,
    investment,
    car,
    direct,
  } = o;
  const jobs = jobNumbers(o.job);
  if (jobs.length > 100 || jobs.some((job) => job.length > 80))
    throw new Error(
      "Enter up to 100 internal LIMS job numbers, each up to 80 characters.",
    );
  const body = {
    uploads: await Promise.all((o.pendingFiles ?? []).map(encodePdf)),
    removeFiles: o.removedFiles ?? [],
    requestId,
    submit,
    id: o.id || undefined,
    version: o.version,
    source:
      source && !o.id
        ? { id: source.id, version: source.version, reviewed: true }
        : undefined,
    customerQuotationId: o.rechargeable ? o.customerQuotationId : null,
    requestedApproverId: o.requestedApproverId || null,
    supplierId: lookup(options.suppliers, o.supplier, "supplier"),
    departmentId: lookup(options.departments, o.department, "department"),
    description: o.description,
    category: o.category,
    delivery: o.delivery || null,
    currency: o.currency,
    jobs,
    details: {
      ourReference: o.ourReference,
      supplierLimsNumber: o.supplierLimsNumber,
      quotationReference: o.quotationReference,
      quotationDate: o.quotationDate || null,
      supplierRef,
      contact,
      location,
      address,
      shipping,
      email,
      centre,
      project,
      requested,
      message,
      justification,
      rechargeable,
      customer,
      customerId: o.rechargeable ? o.customerId : null,
      customerReference,
      beforeApproval,
      recurring,
      frequency,
      start: start || null,
      end: end || null,
      english,
      investment,
      car,
      direct,
    },
    lines: o.lines.map(
      ({
        internal,
        quantity,
        code,
        description,
        unit,
        price,
        discount,
        vatCode,
        package: pack,
      }) => ({
        id: internal ? Number(internal) : undefined,
        quantity,
        code,
        description,
        unit,
        price,
        discount,
        vatCode: vatCode || undefined,
        package: pack,
      }),
    ),
  };
  return fromApi((await api<{ data: Stored }>(base + "/save", body)).data);
}
export async function act(o: Order, r: Request) {
  const paths = {
    "Submit for Approval": "submit",
    Approve: "approve",
    "Return for Correction": "return",
    "Cancel Order": "cancel",
    Reactivate: "reactivate",
    "Receive Item": "receipts",
    "Receive Entire Order": "receive-all",
    "Reverse Receipt": "receipts/reverse",
    "Cancel Item": "lines/cancel",
    "Comment on Item": "lines/comment",
  };
  const body: Record<string, unknown> = { version: o.version };
  switch (r.action) {
    case "Cancel Order":
    case "Return for Correction":
      body.reason = r.reason;
      break;
    case "Receive Item":
    case "Receive Entire Order":
      body.date = r.date;
      body.comment = r.comment;
      if (r.action === "Receive Item")
        body.items = r.items?.map((i) => ({
          lineId: Number(i.line),
          quantity: i.quantity,
        }));
      break;
    case "Reverse Receipt":
      body.reason = r.reason;
      body.items = r.reversals?.map((i) => ({
        receiptId: Number(i.receipt),
        quantity: i.quantity,
      }));
      break;
    case "Cancel Item":
    case "Comment on Item":
      body.lineIds = r.selected?.map(Number);
      body.message = r.action === "Cancel Item" ? r.reason : r.comment;
      break;
  }
  return fromApi(
    (
      await api<{ data: Stored }>(
        base + "/" + o.id + "/" + paths[r.action],
        body,
      )
    ).data,
  );
}
