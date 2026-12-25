import { pdfUploads } from "../../lib/pdfUpload.js";
import { z } from "zod";
import {
  CurrencyCode,
  OrderStatus,
  VatCode,
} from "../../generated/prisma/enums.js";

export const id = z.int().positive().max(2147483647);
export const param = z
  .string()
  .regex(/^[1-9]\d*$/)
  .transform(Number)
  .pipe(id);
const text = (n = 200) => z.string().trim().max(n);
const amount = (places: number, digits: number) =>
  z
    .union([z.string(), z.number()])
    .transform(String)
    .pipe(
      z
        .string()
        .regex(
          new RegExp(
            "^(0|[1-9][0-9]{0," +
              (digits - 1) +
              "})([.][0-9]{1," +
              places +
              "})?$",
          ),
        ),
    );
const quantity = z
  .union([z.string(), z.number()])
  .transform(String)
  .pipe(
    z.string().regex(/^[1-9][0-9]{0,8}$/, "Enter a positive whole quantity."),
  );
const job = text(80).min(1);
const details = z
  .strictObject({
    supplierRef: text(),
    ourReference: text(150).regex(/^[^\p{Cc}]*$/u),
    supplierLimsNumber: text(80).regex(/^[^\p{Cc}]*$/u),
    quotationReference: text(150),
    quotationDate: z.iso.date().nullable(),
    contact: text(),
    location: text(),
    address: text(500),
    shipping: text(),
    email: z.union([z.email().max(254), z.literal("")]),
    centre: text(),
    project: text(),
    requested: text(),
    message: text(4000),
    justification: text(4000),
    rechargeable: z.boolean(),
    customer: text(),
    customerId: id.nullable(),
    customerReference: text(),
    beforeApproval: z.boolean(),
    recurring: z.boolean(),
    frequency: text(),
    start: z.iso.date().nullable(),
    end: z.iso.date().nullable(),
    english: z.boolean(),
    documentLanguage: z.enum(["en", "nb"]),
    investment: z.boolean(),
    car: text(),
    direct: z.boolean(),
  })
  .partial();
export const line = z.strictObject({
  vatCode: z.enum(VatCode).optional(),
  code: text(80).optional(),
  description: text(1000).optional(),
  unit: text(40).optional(),
  quantity,
  price: amount(2, 10),
  discount: amount(2, 3)
    .refine((v) => Number(v) <= 100)
    .optional(),
  package: text(80).optional(),
});
export type LineInput = z.infer<typeof line>;
export const draft = z
  .strictObject({
    requestedApproverId: id.nullable(),
    supplierId: id.nullable(),
    customerQuotationId: id.nullable(),
    departmentId: id.nullable(),
    category: text(120),
    description: text(4000),
    delivery: z.iso.date().nullable(),
    currency: z.enum(CurrencyCode),
    jobs: z
      .array(job)
      .max(100)
      .refine(
        (arr) => new Set(arr.map((v) => v.toLowerCase())).size === arr.length,
      ),
    details: details.omit({ documentLanguage: true }),
  })
  .partial();
export type Draft = z.infer<typeof draft>;
export const create = draft.extend({
  requestId: z.uuid(),
  lines: z.array(line).max(200).default([]),
});
export const copy = z.strictObject({
  requestId: z.uuid(),
  version: id,
  reviewed: z.literal(true),
});
export const version = z.strictObject({ version: id });
export const reason = text(1000).min(1);
export const ids = z
  .array(id)
  .min(1)
  .max(200)
  .refine((v) => new Set(v).size === v.length);
export const receipt = version.extend({
  date: z.iso.date(),
  comment: text(1000).default(""),
});
export const partial = receipt.extend({
  items: z
    .array(z.strictObject({ lineId: id, quantity }))
    .min(1)
    .max(200),
});
export const reversal = version.extend({ reason, quantity });
export const batch = version.extend({
  reason,
  items: z
    .array(z.strictObject({ receiptId: id, quantity }))
    .min(1)
    .max(200),
});
export const filters = z.strictObject({
  status: z.enum(OrderStatus).optional(),
  orderNumber: text(20).optional(),
  createdAfter: z.iso.date().optional(),
  createdBefore: z.iso.date().optional(),
  supplier: text(150).optional(),
  description: text().optional(),
  category: text(120).optional(),
  createdBy: text(64).optional(),
  departmentId: param.optional(),
  department: text(100).optional(),
  focusId: param.optional(),
  job: job.optional(),
  mine: z.enum(["true", "false"]).optional(),
  page: param.pipe(z.number().max(100000)).default(1),
  pageSize: param.pipe(z.number().max(100)).default(25),
  sort: z
    .enum([
      "orderNumber",
      "createdAt",
      "total",
      "status",
      "delivery",
      "description",
      "category",
      "id",
      "currency",
      "supplier",
      "department",
      "creator",
    ])
    .default("orderNumber"),
  direction: z.enum(["asc", "desc"]).default("asc"),
});
export function readDetails(value: unknown) {
  return details.parse(value);
}

export const saveForm = draft
  .extend({
    requestId: z.uuid(),
    id: id.optional(),
    version: id.optional(),
    submit: z.boolean(),
    uploads: pdfUploads.default([]),
    removeFiles: z.array(z.uuid()).max(5).default([]),
    source: z
      .strictObject({ id, version: id, reviewed: z.literal(true) })
      .optional(),
    lines: z.array(line.extend({ id: id.optional() })).max(200),
  })
  .refine((v) => Boolean(v.id) === Boolean(v.version) && !(v.id && v.source));
