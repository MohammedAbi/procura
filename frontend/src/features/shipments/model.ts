import Decimal from "decimal.js";
import { api } from "../../services/http";
export const statuses = {
  DRAFT: "My New",
  READY: "Ready to Ship",
  SHIPPED: "Shipped",
  DELIVERED: "Delivered",
  CANCELLED: "Cancelled",
};
export type Status = keyof typeof statuses;
export const blankPackage = () => ({
  description: "",
  sampleId: "",
  quantity: 1,
  length: "",
  width: "",
  height: "",
  weight: "",
  unit: "kg",
  reference: "",
});
export type Parcel = ReturnType<typeof blankPackage>;
const contactFields = {
  company: "",
  contact: "",
  address: "",
  postalCode: "",
  city: "",
  country: "",
  telephone: "",
  email: "",
};
export const blank = () => ({
  ...contactFields,
  purpose: "Other",
  language: "en" as "en" | "nb",
  sender: "",
  senderAddress: "",
  departmentId: 0,
  orderId: null as number | null,
  description: "",
  handling: "",
  comments: "",
  lims: "",
  carrier: "",
  method: "",
  tracking: "",
  shippingDate: "",
  expected: "",
  cost: "",
  currency: "NOK",
  packages: [blankPackage()],
});
export type Draft = ReturnType<typeof blank>;
type Person = { username: string };
export type Shipment = Draft & {
  page?: number;
  id: number;
  number: string;
  version: number;
  status: Status;
  creator: Person;
  department: { name: string };
  order: { orderNumber: string; status: string } | null;
  totalKg: string | null;
  delivered: string;
  overdue: boolean;
  reason: string | null;
  documents: {
    kind: string;
    version: number;
    language: "en" | "nb";
    name: string;
    createdAt: string;
    generatedBy: Person;
  }[];
  files: {
    id: string;
    name: string;
    size: number;
    createdAt: string;
    uploadedBy: Person;
  }[];
  history: { action: string; createdAt: string; actor: Person }[];
};
export type Recipient = Omit<typeof contactFields, "company" | "contact"> & {
  id: number;
  name: string;
  contacts: { name: string; telephone?: string; email?: string }[] | null;
};
export type Lookups = {
  customers: Recipient[];
  suppliers: Recipient[];
  departments: { id: number; name: string }[];
  orders: { id: number; orderNumber: string; supplierId: number | null }[];
};
export function recipient(r: Recipient) {
  const c = r.contacts?.[0];
  return {
    company: r.name,
    contact: c?.name ?? "",
    address: r.address,
    postalCode: r.postalCode,
    city: r.city,
    country: r.country,
    telephone: c?.telephone || r.telephone,
    email: c?.email || r.email,
  };
}
export function linkOrder(
  data: Draft,
  orderId: number | null,
  options: Lookups,
): Partial<Draft> {
  const order = options.orders.find((o) => o.id === orderId);
  const supplier = options.suppliers.find((s) => s.id === order?.supplierId);
  const empty = (
    Object.keys(contactFields) as (keyof typeof contactFields)[]
  ).every((key) => !data[key].trim());
  return { orderId, ...(supplier && empty ? recipient(supplier) : {}) };
}
export function repeatPackage(parcel: Parcel): Parcel {
  return { ...parcel, sampleId: "", reference: "" };
}
export function fromRecord(s: Shipment, copy: boolean): Draft {
  const fields = blank();
  for (const key of Object.keys(fields) as (keyof Draft)[])
    Object.assign(fields, { [key]: s[key] });
  if (!copy) return fields;
  return {
    ...fields,
    orderId: null,
    lims: "",
    tracking: "",
    shippingDate: "",
    expected: "",
    cost: "",
    comments: "",
    packages: fields.packages.map(repeatPackage),
  };
}
export function kg(items: Parcel[]) {
  if (!items.length || items.some((p) => !p.weight)) return "—";
  return (
    items
      .reduce(
        (sum, p) =>
          sum.plus(new Decimal(p.weight).div(p.unit === "g" ? 1000 : 1)),
        new Decimal(0),
      )
      .toFixed()
      .replace(".", ",") + " kg"
  );
}
export const today = () =>
  new Intl.DateTimeFormat("sv-SE", { timeZone: "Europe/Oslo" }).format(
    new Date(),
  );
export const date = (s: string) => (s ? s.split("-").reverse().join(".") : "—");
export const trackingSites = new Map([
  ["Bring", "https://tracking.bring.com/tracking/"],
  ["Posten", "https://sporing.posten.no/sporing/"],
  ["DHL", "https://www.dhl.com/global-en/home/tracking.html?tracking-id="],
  ["UPS", "https://www.ups.com/track?tracknum="],
  ["FedEx", "https://www.fedex.com/fedextrack/?trknbr="],
]);
export function trackingLink(s: Shipment) {
  const site = [...trackingSites].find(
    ([key]) => key.toLowerCase() === s.carrier.toLowerCase(),
  )?.[1];
  return site && s.tracking ? site + encodeURIComponent(s.tracking) : undefined;
}
export async function request<T>(
  path: string,
  body?: object,
  signal?: AbortSignal,
) {
  return (await api<{ data: T }>("/shipments" + path, body, signal)).data;
}
export const events: Record<string, string> = {
  CREATE: "Draft created",
  SAVE: "Edited",
  COPY: "Copied to draft",
  READY: "Ready to ship",
  SHIP: "Shipped",
  TRACKING: "Tracking updated",
  DELIVER: "Delivery confirmed",
  CANCEL: "Cancelled",
  ATTACH: "PDF attached",
  LABELS: "Labels generated",
  PACKING_LIST: "Packing list generated",
};
export function openDialog(el: HTMLDialogElement | null) {
  if (!el) return;
  el.showModal();
  return () => el.close();
}
