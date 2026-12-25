import type { Actor, Audit, Movement, Request } from "./workflow";
export const statuses = [
  ["DRAFT", "My New"],
  ["PENDING_APPROVAL", "Pending"],
  ["APPROVED", "Approved"],
  ["RECEIVED", "Received"],
  ["CANCELLED", "Cancelled"],
] as const;
export type Status = (typeof statuses)[number][0];
export interface Line {
  vatCode?: import("./pricing").VatCode;
  vatAmount?: number | null;
  cancelled?: boolean;
  discount: number;
  remaining: number;
  complete: boolean;
  number: number;
  internal: string;
  code: string;
  description: string;
  quantity: number;
  received: number;
  unit: string;
  price: number;
  currency: string;
  total: number;
  date: string;
  receiver: string;
  comment: string;
  package: string;
}
export interface OrderPdf {
  emailPreviews?: {
    recipient: string;
    subject: string;
    body: string;
    actor: { username: string };
    createdAt: string;
  }[];
  id: string;
  name: string;
  language: "en" | "nb";
  revision: number;
  size: number;
  createdAt: string;
  generatedBy: { username: string };
}
export type SupplierReview = {
  approvalStatus?: string;
  address: string;
  postalCode: string;
  city: string;
  currency: string;
};
export interface Order {
  supportingFiles?: {
    id: string;
    category: string;
    name: string;
    size: number;
    createdAt: string;
    uploadedBy: { username: string };
  }[];
  shipments?: { number: string; status: string; purpose: string }[];
  supplierReview?: SupplierReview;
  readOnly?: boolean;
  vatTotal?: number | null;
  reverseVat?: number | null;
  grossTotal?: number | null;
  pdfs?: OrderPdf[];
  version?: number;
  history?: Audit[];
  movements?: Movement[];
  correction?: string;
  location: string;
  address: string;
  shipping: string;
  email: string;
  project: string;
  requested: string;
  message: string;
  customerId: number | null;
  customerQuotationId: number | null;
  customerQuotation?: { number: string; revision: number } | null;
  customer: string;
  customerReference: string;
  frequency: string;
  start: string;
  end: string;
  car: string;
  english: boolean;
  direct: boolean;
  beforeApproval: boolean;
  modified: string;
  modifiedBy: string;
  rate: number | null;
  rateDate: string;
  nok: number | null;
  id: number;
  reference: string;
  supplier: string;
  supplierRef: string;
  ourReference: string;
  supplierLimsNumber: string;
  quotationReference: string;
  quotationDate: string;
  pendingFiles?: File[];
  removedFiles?: string[];
  contact: string;
  category: string;
  description: string;
  department: string;
  creator: string;
  created: string;
  delivery: string;
  total: number;
  currency: string;
  commented: boolean;
  rechargeable: boolean;
  investment: boolean;
  recurring: boolean;
  status: Status;
  centre: string;
  job: string;
  justification: string;
  requestedApproverId?: number | null;
  requestedApprover?: string;
  approver: string;
  approval: string;
  cancellation: string;
  lines: Line[];
  files: {
    id?: string;
    bytes?: number;
    name: string;
    size: string;
    user: string;
    date: string;
  }[];
}
export interface OrderService {
  save(order: Order, actor: Actor, submit?: boolean): Order;
  act(order: Order, actor: Actor, request: Request): Order;
  list(): Promise<Order[]>;
}
export const date = (value: string) =>
  value ? value.split("-").reverse().join(".") : "—";
export const money = new Intl.NumberFormat("nb-NO", {
  minimumFractionDigits: 2,
  maximumFractionDigits: 2,
});
export const statusName = (value: Status) =>
  value === "DRAFT"
    ? "Draft"
    : value === "PENDING_APPROVAL"
      ? "Pending approval"
      : statuses.find(([s]) => s === value)?.[1];
export const fields = [
  ["after", "Created After"],
  ["before", "Created Before"],
  ["supplier", "Supplier"],
  ["description", "Description"],
  ["creator", "Created By"],
  ["reference", "Order Number"],
  ["department", "Department"],
  ["category", "Product Category"],
  ["job", "LIMS Job Number"],
] as const;
export function matches(order: Order, params: URLSearchParams, user: string) {
  return (
    (!params.has("mine") || user === order.creator) &&
    fields.every(([key]) => {
      const q = params.get(key)?.trim().toLowerCase();
      if (!q) return true;
      if (key === "after") return order.created >= q;
      if (key === "before") return order.created <= q;
      return (
        order[key].toLowerCase().includes(q) ||
        (key === "description" &&
          order.lines.some((l) => l.description.toLowerCase().includes(q)))
      );
    })
  );
}
export const receiving = [
  "Receive Entire Order",
  "Receive Item",
  "Reverse Receipt",
  "Comment on Item",
  "Cancel Item",
] as const;
