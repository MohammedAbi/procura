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
export interface Order {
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
  rate: number;
  rateDate: string;
  nok: number;
  id: number;
  reference: string;
  supplier: string;
  supplierRef: string;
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
  previous: boolean;
  investment: boolean;
  recurring: boolean;
  status: Status;
  centre: string;
  job: string;
  justification: string;
  approver: string;
  approval: string;
  cancellation: string;
  lines: Line[];
  files: { name: string; size: string; user: string; date: string }[];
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
