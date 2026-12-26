import Decimal from "decimal.js";
import { api } from "../../services/http";
export const labels = {
  DRAFT: "My New",
  SENT: "Sent",
  UNDER_REVIEW: "Under Review",
  ACCEPTED: "Accepted",
  REJECTED: "Rejected",
  EXPIRED: "Expired",
  CANCELLED: "Cancelled",
};
export type Status = keyof typeof labels;
export type Customer = {
  id: number;
  name: string;
  number: string;
  contacts: { name: string; email: string }[];
  email: string;
  address: string;
  postalCode: string;
  city: string;
  country: string;
  paymentTerms: string;
  currency: string;
};
export type Choices = {
  customers: Customer[];
  departments: { id: number; name: string }[];
  today: string;
};
export const blank = () => ({
  code: "",
  analysis: "",
  method: "",
  description: "",
  quantity: "1",
  unit: "sample",
  price: "0",
  discount: "0",
});
export type Line = ReturnType<typeof blank>;
export type Draft = {
  language: "en" | "nb";
  customerId: number;
  departmentId: number;
  contact: string;
  email: string;
  address: string;
  reference: string;
  limsJobs: string;
  turnaround: string;
  terms: string;
  description: string;
  comments: string;
  issued: string;
  validUntil: string;
  currency: string;
  lines: Line[];
};
export type Quote = Draft & {
  acceptanceDate: string | null;
  confirmationReference: string | null;
  attachments: {
    id: string;
    name: string;
    size: number;
    createdAt: string;
    uploadedBy: { username: string };
  }[];
  id: number;
  number: string;
  revision: number;
  version: number;
  current: boolean;
  customerName: string;
  department: { name: string };
  creator: { username: string };
  status: Status;
  total: string;
  reason: string;
  emailPreview: {
    to: string;
    subject: string;
    body: string;
    attachment: string;
  };
  documents: {
    version: number;
    preview: null | {
      to: string;
      subject: string;
      body: string;
      attachment: string;
    };
  }[];
};
export function defaultExpiry(issued: string) {
  const end = new Date(issued);
  if (!Number.isFinite(end.getTime())) return "";
  end.setUTCDate(end.getUTCDate() + 30);
  return end.toISOString().slice(0, 10);
}
export function initial(
  today: string,
  departmentId: number,
  source?: Quote,
  copy = false,
): Draft {
  const defaults: Draft = {
    customerId: 0,
    departmentId,
    contact: "",
    email: "",
    address: "",
    limsJobs: "",
    reference: "",
    turnaround: "",
    terms: "",
    language: "en",
    currency: "NOK",
    description: "",
    comments: "",
    issued: today,
    validUntil: defaultExpiry(today),
    lines: [blank()],
  };
  if (!source) return defaults;
  return {
    ...defaults,
    customerId: source.customerId,
    departmentId: source.departmentId,
    contact: source.contact,
    email: source.email,
    address: source.address,
    limsJobs: copy ? "" : source.limsJobs,
    reference: copy ? "" : source.reference,
    turnaround: source.turnaround,
    terms: source.terms,
    language: source.language,
    currency: source.currency,
    description: source.description,
    comments: copy ? "" : source.comments,
    issued: copy ? today : source.issued,
    validUntil: copy ? defaults.validUntil : source.validUntil,
    lines: source.lines.map(
      ({
        code,
        analysis,
        method,
        description,
        quantity,
        unit,
        price,
        discount,
      }) => ({
        code,
        analysis,
        method,
        description,
        quantity,
        unit,
        price,
        discount,
      }),
    ),
  };
}
export const date = (s: string) => s.split("-").reverse().join(".");
const D = Decimal.clone({ precision: 48 });
export const amount = (line: Line) =>
  new D(line.quantity || 0)
    .times(line.price || 0)
    .times(new D(100).minus(line.discount || 0))
    .div(100)
    .toDecimalPlaces(2);
export function money(n: Decimal.Value) {
  const [a, b] = new D(n).toFixed(2).split(".");
  return a!.replace(/\B(?=(\d{3})+(?!\d))/g, " ") + "," + b;
}
export async function request<T>(
  path: string,
  body?: object,
  signal?: AbortSignal,
) {
  return (await api<{ data: T }>("/quotations" + path, body, signal)).data;
}
export const columns = [
  ["code", "Item No.", 80],
  ["analysis", "Analysis", 200],
  ["method", "Method", 150],
  ["description", "Description", 500],
  ["quantity", "Qty", 0],
  ["unit", "Unit", 40],
  ["price", "Unit Price", 0],
  ["discount", "Discount %", 0],
] as const;

export function expiryNotice(
  q: Pick<Quote, "validUntil" | "status" | "current">,
  today: string,
) {
  if (!q.current || (q.status !== "SENT" && q.status !== "UNDER_REVIEW"))
    return "";
  const days = (Date.parse(q.validUntil) - Date.parse(today)) / 86400000;
  if (days === 0) return "· Expires today";
  if (days === 1) return "· Expires tomorrow";
  return days > 1 && days <= 7 ? "· Expires in " + days + " days" : "";
}
