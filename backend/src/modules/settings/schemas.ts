import { z } from "zod";
export const vat = z.strictObject({
  defaultCode: z.enum(["VAT25", "VAT15", "VAT12", "ZERO"]),
});
const single = (max: number) =>
  z
    .string()
    .trim()
    .max(max)
    .regex(/^[^\p{Cc}]*$/u);
const location = z.strictObject({
  label: single(100).min(1),
  address: single(500).min(1),
});
export const company = z.strictObject({
  name: single(150).min(1),
  organization: single(50),
  vatNumber: single(50),
  address: single(200).min(1),
  postalCode: single(24).min(1),
  city: single(100).min(1),
  country: single(100).min(1),
  telephone: single(50),
  email: z.union([z.literal(""), z.email().max(200)]),
  website: z.union([z.literal(""), z.url({ protocol: /^https?$/ }).max(200)]),
  locations: z
    .array(location)
    .max(20)
    .refine(
      (rows) =>
        new Set([
          "main laboratory",
          ...rows.map((row) => row.label.toLowerCase()),
        ]).size ===
        rows.length + 1,
    ),
  logo: z.string().max(1400000).nullable(),
});
const template = z.strictObject({
  title: single(100).min(1),
  message: z.string().trim().min(1).max(4000),
  footer: z.string().trim().max(1000),
  subject: single(200).min(1),
  body: z.string().trim().min(1).max(4000),
});
export const documents = z.strictObject({
  language: z.enum(["nb", "en"]),
  en: template,
  nb: template,
});
