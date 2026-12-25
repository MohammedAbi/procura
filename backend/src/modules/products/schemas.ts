import { z } from "zod";
import { ProductType } from "../../generated/prisma/client.js";

const positive = z.int().positive().max(2147483647);
export const id = z.coerce.number().pipe(positive);
const text = (max: number) => z.string().trim().max(max);
const link = z.strictObject({ supplierId: positive, supplierCode: text(80) });
export const product = z.strictObject({
  code: text(80).min(1),
  name: text(150).min(1),
  description: text(1000),
  type: z.enum(ProductType),
  category: text(120).min(1),
  unit: text(40).min(1),
  method: text(150),
  suppliers: z.array(link).max(100),
});
export const edit = product.extend({ version: positive });
export const status = z.strictObject({
  version: positive,
  active: z.boolean(),
});
