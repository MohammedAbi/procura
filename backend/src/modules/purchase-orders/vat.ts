import type { VatCode, Prisma } from "../../generated/prisma/client.js";
import { vat } from "../settings/schemas.js";

export const vatRates: Record<VatCode, number> = {
  VAT25: 25,
  VAT15: 15,
  VAT12: 12,
  ZERO: 0,
  EXEMPT: 0,
  REVERSE25: 25,
};

export async function defaultVat(tx: Prisma.TransactionClient) {
  const row = await tx.applicationSetting.findUniqueOrThrow({
    where: { section: "vat" },
    select: { value: true },
  });
  return vat.parse(row.value).defaultCode;
}
