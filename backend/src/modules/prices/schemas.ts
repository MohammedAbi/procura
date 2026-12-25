import { z } from "zod";
import { CurrencyCode } from "../../generated/prisma/client.js";
const positive = z.int().positive().max(2147483647);
export const id = z.coerce.number().pipe(positive);
const decimal = z
  .union([z.number(), z.string()])
  .transform(String)
  .pipe(z.string().regex(/^(0|[1-9]\d{0,9})(\.\d{1,2})?$/));
const date = z.iso.date().refine((s) => s >= "1000-01-01");
export const terms = z.strictObject({
  price: decimal,
  discount: decimal.refine((v) => Number(v) <= 100),
  currency: z.enum(CurrencyCode),
  validFrom: date,
  validUntil: date.nullable(),
});
export const create = terms.extend({
  supplierId: positive,
  productId: positive,
});
export const revise = terms.extend({ version: positive });
export const status = z.strictObject({
  version: positive,
  active: z.boolean(),
});
export const filters = z.strictObject({
  supplierId: id.optional(),
  currency: z.enum(CurrencyCode).optional(),
  current: z.literal("true").optional(),
});
