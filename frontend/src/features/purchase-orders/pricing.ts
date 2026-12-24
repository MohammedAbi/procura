import Decimal from "decimal.js";
import type { Line } from "./orders";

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
  const values = lines.map((line) => {
    if (line.cancelled) return 0;
    const gross = new Decimal(line.quantity || 0).times(line.price || 0);
    const net = gross
      .times(new Decimal(100).minus(line.discount || 0))
      .div(100)
      .toDecimalPlaces(2);
    subtotal = subtotal.plus(gross.toDecimalPlaces(2));
    amount = amount.plus(net);
    return net.toNumber();
  });
  return {
    values,
    subtotal: subtotal.toNumber(),
    discount: subtotal.minus(amount).toNumber(),
    total: amount.toNumber(),
    nok: amount.times(rate).toDecimalPlaces(2).toNumber(),
  };
}
