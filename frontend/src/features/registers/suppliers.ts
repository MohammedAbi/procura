import { api, client } from "../../services/http";
export const approvals = {
  PENDING: "Pending Approval",
  APPROVED: "Approved",
  SUSPENDED: "Suspended",
  REJECTED: "Rejected",
} as const;
export const vatOptions = { UNKNOWN: "Unknown", YES: "Yes", NO: "No" } as const;
export function decisionText(s: Supplier) {
  return [
    approvals[s.approvalStatus],
    s.decisionBy?.username,
    s.decisionAt && localTime.format(new Date(s.decisionAt)),
    s.decisionComment,
  ]
    .filter(Boolean)
    .join(" · ");
}
export const invoiceFormats = {
  UNSPECIFIED: "Not specified",
  PDF: "PDF by email",
  ELECTRONIC: "Electronic invoice",
} as const;
const localTime = new Intl.DateTimeFormat("nb-NO", {
  day: "2-digit",
  month: "2-digit",
  year: "numeric",
  hour: "2-digit",
  minute: "2-digit",
  timeZone: "Europe/Oslo",
});
export function lastUpdate(s: Pick<Supplier, "updatedAt" | "updatedBy">) {
  return s.updatedAt
    ? localTime.format(new Date(s.updatedAt)).replace(",", "") +
        (s.updatedBy ? " · " + s.updatedBy.username : "")
    : "Not recorded";
}
export type Company = {
  name: string;
  organization: string;
  address: string;
  postalCode: string;
  city: string;
  country: string;
  vatRegistered: keyof typeof vatOptions;
  vatNumber: string;
  telephone: string;
  email: string;
  website: string;
  currency: string;
  invoiceFormat: keyof typeof invoiceFormats;
  invoiceEmail: string;
  electronicAddress: string;
  invoiceReference: string;
  requiresPoNumber: boolean;
  paymentTerms: string;
  deliveryDays: number | null;
  comments: string;
  contacts: { name: string; email: string; telephone: string }[];
  addresses: { label: string; address: string }[];
};
export type Supplier = Company & {
  id: number;
  number: string;
  version: number;
  active: boolean;
  approvalStatus: keyof typeof approvals;
  decisionAt: string | null;
  decisionBy: { username: string } | null;
  decisionComment: string;
  updatedAt: string | null;
  updatedBy: { username: string } | null;
};
export type SupplierOption = Pick<
  Supplier,
  | "id"
  | "number"
  | "approvalStatus"
  | "name"
  | "organization"
  | "currency"
  | "email"
  | "contacts"
  | "address"
  | "postalCode"
  | "city"
  | "addresses"
  | "deliveryDays"
>;
export const empty: Company = {
  name: "",
  organization: "",
  address: "",
  postalCode: "",
  city: "",
  country: "",
  vatRegistered: "UNKNOWN",
  vatNumber: "",
  telephone: "",
  email: "",
  website: "",
  currency: "NOK",
  invoiceFormat: "UNSPECIFIED",
  invoiceEmail: "",
  electronicAddress: "",
  invoiceReference: "",
  requiresPoNumber: false,
  paymentTerms: "",
  deliveryDays: null,
  comments: "",
  contacts: [],
  addresses: [],
};
export async function list(signal: AbortSignal) {
  return (await api<{ data: Supplier[] }>("/suppliers", undefined, signal))
    .data;
}
export async function write(path: string, body: object) {
  const { data } = await api<{ data: Supplier }>("/suppliers" + path, body);
  await Promise.all(
    ["suppliers", "orders", "prices", "products"].map((key) =>
      client.invalidateQueries({ queryKey: [key] }),
    ),
  );
  return data;
}
