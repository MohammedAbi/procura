import { Prisma, type CurrencyCode } from "../../generated/prisma/client.js";
type Reader = Pick<Prisma.TransactionClient, "exchangeRate">;
export function osloMonth(now = new Date()) {
  return new Intl.DateTimeFormat("sv-SE", {
    year: "numeric",
    month: "2-digit",
    timeZone: "Europe/Oslo",
  }).format(now);
}
export async function rateFor(
  db: Reader,
  currency: CurrencyCode,
  saved?: {
    currency: CurrencyCode;
    rate: Prisma.Decimal | null;
    rateDate: Date | null;
  },
) {
  // Keep the first saved conversion even after a correction or month change.
  if (saved?.currency === currency && saved.rate && saved.rateDate)
    return { rate: saved.rate, rateDate: saved.rateDate };
  const day = new Date(osloMonth() + "-01");
  const rate =
    currency === "NOK"
      ? new Prisma.Decimal(1)
      : (
          await db.exchangeRate.findUnique({
            where: { currency_day: { currency, day } },
          })
        )?.rate;
  return rate?.gt(0) ? { rate, rateDate: day } : { rate: null, rateDate: null };
}
const Decimal = Prisma.Decimal.clone({ precision: 48 });
export async function refreshDrafts(
  db: Reader,
  orders: {
    status: string;
    currency: CurrencyCode;
    total: Prisma.Decimal;
    rate: Prisma.Decimal | null;
    rateDate: Date | null;
    nok: Prisma.Decimal | null;
  }[],
) {
  const drafts = orders.filter((o) => o.status === "DRAFT" && o.rate === null);
  const currencies = new Set(drafts.map((o) => o.currency));
  await Promise.all(
    [...currencies].map(async (currency) => {
      const snapshot = await rateFor(db, currency);
      for (const o of drafts)
        if (o.currency === currency)
          Object.assign(o, snapshot, {
            nok: snapshot.rate
              ? new Decimal(o.total).times(snapshot.rate).toDecimalPlaces(2)
              : null,
          });
    }),
  );
}
