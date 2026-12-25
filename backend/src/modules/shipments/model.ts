import { z } from "zod";
import {
  CurrencyCode,
  Prisma,
  ShipmentStatus,
} from "../../generated/prisma/client.js";
import { ApiError } from "../../middleware/errors.js";
import { pdfUploads } from "../../lib/pdfUpload.js";

export const id = z.int().positive().max(2147483647);
const text = (max: number) =>
  z
    .string()
    .trim()
    .max(max)
    .regex(/^[^\p{Cc}]*$/u);
const day = z.iso.date().refine((s) => s >= "1000-01-01");
const optionalDate = z.union([day, z.literal("")]);
const measurement = (pattern: RegExp) =>
  z
    .string()
    .regex(pattern)
    .refine((v) => v === "" || Number(v) > 0);
const dimension = measurement(/^(?:\d{1,6}(?:\.\d{1,2})?)?$/);
const parcel = z.strictObject({
  description: text(300),
  sampleId: text(150),
  quantity: z.int().min(1).max(1000000),
  length: dimension,
  width: dimension,
  height: dimension,
  weight: measurement(/^(?:\d{1,7}(?:\.\d{1,3})?)?$/),
  unit: z.enum(["kg", "g"]),
  reference: text(100),
});
export const draft = z.strictObject({
  departmentId: id,
  purpose: z
    .enum([
      "External Analysis",
      "Sample Return",
      "Equipment Calibration",
      "Supplier Return",
      "Customer Delivery",
      "Documents",
      "Other",
    ])
    .default("Other"),
  orderId: id.nullable(),
  language: z.enum(["en", "nb"]).default("en"),
  sender: text(200),
  senderAddress: text(600),
  company: text(150),
  contact: text(150),
  address: text(300),
  postalCode: text(24),
  city: text(100),
  country: text(100),
  telephone: text(50),
  email: z.union([z.email().max(254), z.literal("")]),
  carrier: text(100),
  method: text(100),
  tracking: text(150),
  shippingDate: optionalDate,
  expected: optionalDate,
  description: text(500),
  handling: text(500),
  lims: text(300),
  comments: z.string().trim().max(4000),
  cost: z.string().regex(/^(?:\d{1,12}(?:\.\d{1,2})?)?$/),
  currency: z.enum(CurrencyCode),
  packages: z.array(parcel).max(50),
});
export const create = z.strictObject({
  requestId: z.uuid(),
  data: draft,
  sourceId: id.optional(),
});
export const action = z.discriminatedUnion("action", [
  z.strictObject({ version: id, action: z.literal("save"), data: draft }),
  z.strictObject({ version: id, action: z.literal("ready") }),
  z.strictObject({
    version: id,
    action: z.literal("ship"),
    shippingDate: day,
    tracking: text(150),
  }),
  z.strictObject({
    version: id,
    action: z.literal("tracking"),
    tracking: text(150).min(1),
  }),
  z.strictObject({ version: id, action: z.literal("deliver"), delivered: day }),
  z.strictObject({
    version: id,
    action: z.literal("cancel"),
    reason: z.string().trim().min(1).max(1000),
  }),
  z.strictObject({
    version: id,
    action: z.literal("attach"),
    uploads: pdfUploads.min(1),
  }),
]);
export const query = z.strictObject({
  status: z.enum(ShipmentStatus),
  search: text(150).default(""),
  page: z.coerce.number().int().min(1).max(100000).default(1),
});
export type Draft = z.infer<typeof draft>;
export type Change = z.infer<typeof action>;
export type Tx = Prisma.TransactionClient;
export const include = {
  creator: { select: { username: true } },
  department: { select: { name: true } },
  order: { select: { orderNumber: true, status: true } },
  packages: { orderBy: { position: "asc" } },
  documents: {
    orderBy: { createdAt: "desc" },
    select: {
      version: true,
      kind: true,
      language: true,
      name: true,
      createdAt: true,
      generatedBy: { select: { username: true } },
    },
  },
  files: {
    select: {
      id: true,
      name: true,
      size: true,
      createdAt: true,
      uploadedBy: { select: { username: true } },
    },
    orderBy: { createdAt: "desc" },
  },
  history: {
    select: {
      action: true,
      createdAt: true,
      actor: { select: { username: true } },
    },
    orderBy: { id: "desc" },
  },
} satisfies Prisma.ShipmentInclude;
export type Row = Prisma.ShipmentGetPayload<{ include: typeof include }>;
export function check(condition: unknown, message: string): asserts condition {
  if (!condition) throw new ApiError(422, "INVALID_SHIPMENT", message);
}
export const today = () =>
  new Intl.DateTimeFormat("sv-SE", { timeZone: "Europe/Oslo" }).format(
    new Date(),
  );
export const date = (d: Date | null) => d?.toISOString().slice(0, 10) ?? "";
export function totalKg(
  items: Pick<Row["packages"][number], "weight" | "unit">[],
) {
  if (!items.length || items.some((p) => !p.weight)) return null;
  return items
    .reduce(
      (sum, p) => sum.plus(p.weight!.div(p.unit === "g" ? 1000 : 1)),
      new Prisma.Decimal(0),
    )
    .toFixed();
}
export function present(s: Row) {
  const rest = { ...s, requestId: undefined };
  return {
    ...rest,
    cost: s.cost?.toFixed(2) ?? "",
    shippingDate: date(s.shippingDate),
    expected: date(s.expected),
    delivered: date(s.delivered),
    overdue:
      s.status === "SHIPPED" && !!s.expected && date(s.expected) < today(),
    totalKg: totalKg(s.packages),
    packages: s.packages.map(
      ({
        description,
        sampleId,
        quantity,
        length,
        width,
        height,
        weight,
        unit,
        reference,
      }) => ({
        description,
        sampleId,
        quantity,
        length: length?.toString() ?? "",
        width: width?.toString() ?? "",
        height: height?.toString() ?? "",
        weight: weight?.toString() ?? "",
        unit,
        reference,
      }),
    ),
  };
}
export function requireReady(s: Row) {
  check(s.sender && s.senderAddress, "Complete the sender and return address.");
  check(
    (s.company || s.contact) &&
      s.address &&
      s.postalCode &&
      s.city &&
      s.country,
    "Enter a company or contact and the complete recipient address.",
  );
  check(
    s.description && s.carrier && s.method,
    "Enter contents, carrier and shipping method.",
  );
  check(
    s.packages.length &&
      s.packages.every(
        (p) => p.description && p.weight && p.length && p.width && p.height,
      ),
    "Add at least one package and complete its description, dimensions and weight.",
  );
}
