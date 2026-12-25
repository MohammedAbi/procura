import { z } from "zod";
import {
  CurrencyCode,
  InvoiceFormat,
  VatRegistration,
  SupplierApproval,
} from "../../generated/prisma/client.js";
export const id = z.coerce.number().int().positive().max(2147483647);
const text = (max: number) => z.string().trim().max(max);
const email = z.union([z.email().max(254), z.literal("")]);
const contact = z.strictObject({
  name: text(150).min(1),
  email,
  telephone: text(40),
});
const address = z.strictObject({
  label: text(100).min(1),
  address: text(500).min(1),
});
export const fields = z.strictObject({
  name: text(150).min(1),
  organization: text(50).transform((s) => s || null),
  address: text(300),
  postalCode: text(20),
  city: text(100),
  country: text(100),
  vatRegistered: z.enum(VatRegistration),
  vatNumber: text(50),
  telephone: text(40),
  email,
  website: z.union([z.httpUrl().max(500), z.literal("")]),
  currency: z.enum(CurrencyCode),
  invoiceFormat: z.enum(InvoiceFormat).optional(),
  invoiceEmail: email.optional(),
  electronicAddress: text(150).optional(),
  invoiceReference: text(150).optional(),
  requiresPoNumber: z.boolean().optional(),
  paymentTerms: text(120),
  deliveryDays: z.int().min(0).max(3650).nullable(),
  comments: text(4000),
  contacts: z.array(contact).max(30),
  addresses: z.array(address).max(30),
});
const version = z.int().positive();
export const edit = fields.extend({ version });
export const status = z.strictObject({ version, active: z.boolean() });
export const decision = z.strictObject({
  version,
  approvalStatus: z.enum(SupplierApproval),
  decisionComment: text(1000),
});
