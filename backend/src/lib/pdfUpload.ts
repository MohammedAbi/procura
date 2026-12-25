import { z } from "zod";
import { ApiError } from "../middleware/errors.js";
export const pdfUploads = z
  .array(
    z.strictObject({
      name: z
        .string()
        .trim()
        .max(180)
        .min(5)
        .regex(/^[^\\/\p{Cc}\p{Cf}\p{Cs}]+\.pdf$/iu),
      content: z.string().min(1).max(6990508),
    }),
  )
  .max(5);

function check(valid: boolean, message: string) {
  if (!valid) throw new ApiError(422, "INVALID_PDF", message);
}
export function requireScanner(production: boolean) {
  if (production)
    throw new ApiError(
      503,
      "SCANNING_REQUIRED",
      "Quotation uploads require a configured malware scanner in production.",
    );
}
export const maxSize = 5 * 1024 * 1024;
export type Upload = { name: string; content: string };

export function decodePdf(file: Upload) {
  const bytes = Buffer.from(file.content, "base64");
  check(
    bytes.length <= maxSize && bytes.toString("base64") === file.content,
    "Invalid PDF encoding or file too large.",
  );
  const text = bytes.toString("latin1");
  check(
    /^%PDF-(?:1\.[0-7]|2\.0)[\r\n]/.test(text) &&
      /startxref\s+\d+\s+%%EOF\s*$/.test(text) &&
      /\/Type\s*\/(?:Catalog|ObjStm)\b/.test(text),
    "Choose a valid PDF.",
  );
  return bytes;
}
