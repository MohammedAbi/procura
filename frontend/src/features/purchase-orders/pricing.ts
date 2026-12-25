import DecimalJs from "decimal.js";
import type { Line } from "./orders";

const Decimal = DecimalJs.clone({ precision: 48 });
export const vatOptions = {
  VAT25: "25%",
  VAT15: "15%",
  VAT12: "12%",
  ZERO: "0%",
  EXEMPT: "Exempt",
  REVERSE25: "Reverse charge 25%",
};
export type VatCode = keyof typeof vatOptions;
const percentages: Record<VatCode, number> = {
  VAT25: 25,
  VAT15: 15,
  VAT12: 12,
  ZERO: 0,
  EXEMPT: 0,
  REVERSE25: 25,
};
export const rates: Record<string, number> = {
  NOK: 1,
  GBP: 13.6,
  EUR: 11.7,
  USD: 10.5,
  SEK: 1.02,
  DKK: 1.57,
};
export const rateDate = "2026-12-01";
export function totals(lines: Line[], rate: number) {
  let subtotal = new Decimal(0),
    amount = new Decimal(0);
  let vat = new Decimal(0),
    reverse = new Decimal(0),
    complete = true;
  const values = lines.map((line) => {
    if (line.cancelled) return 0;
    const gross = new Decimal(line.quantity || 0).times(line.price || 0);
    const net = gross
      .times(new Decimal(100).minus(line.discount || 0))
      .div(100)
      .toDecimalPlaces(2);
    subtotal = subtotal.plus(gross.toDecimalPlaces(2));
    amount = amount.plus(net);
    if (!line.vatCode) complete = false;
    else {
      const tax = net
        .times(percentages[line.vatCode])
        .div(100)
        .toDecimalPlaces(2);
      if (line.vatCode === "REVERSE25") reverse = reverse.plus(tax);
      else vat = vat.plus(tax);
    }
    return net.toNumber();
  });
  return {
    vatTotal: complete ? vat.toNumber() : null,
    reverseVat: complete ? reverse.toNumber() : null,
    grossTotal: complete ? amount.plus(vat).toNumber() : null,
    values,
    subtotal: subtotal.toNumber(),
    discount: subtotal.minus(amount).toNumber(),
    total: amount.toNumber(),
    nok: amount.times(rate).toDecimalPlaces(2).toNumber(),
  };
}
