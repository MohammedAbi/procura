import { englishCountry } from "../src/modules/purchase-orders/pdf.js";
import { osloMonth } from "../src/modules/rates/service.js";
import { it, expect } from "vitest";
import {
  amounts,
  priced,
  D,
  numberFor,
} from "../src/modules/purchase-orders/model.js";
import { create, line } from "../src/modules/purchase-orders/schemas.js";
import { randomUUID } from "node:crypto";
it("formats a continuous sequence independently of calendar dates", () => {
  expect([1, 2, 99, 100, 99999, 100000].map(numberFor)).toEqual([
    "PO00001",
    "PO00002",
    "PO00099",
    "PO00100",
    "PO99999",
    "PO100000",
  ]);
});
it("rounds individual amounts and converts the discounted total", () => {
  const item = {
    ...priced({ quantity: "3", price: "12.55", discount: "10" }),
    cancelled: false,
  };
  const result = amounts([item, item], new D("13.6"));
  expect(result.total.toFixed(2)).toBe("67.78");
  expect(result.nok?.toFixed(2)).toBe("921.81");
  expect(result.discount.toFixed(2)).toBe("7.52");
});
it.each([
  { price: -1 },
  { quantity: 0 },
  { quantity: "0.0001" },
  { quantity: "0.01" },
  { quantity: 1.5 },
  { quantity: "0,01" },
  { discount: 101 },
  { discount: -1 },
  { price: "0.005" },
  { total: 100 },
  { received: 3 },
])("rejects invalid line input %o", (change) => {
  expect(line.safeParse({ quantity: 1, price: 12, ...change }).success).toBe(
    false,
  );
});
it.each([
  "id",
  "orderNumber",
  "sequence",
  "status",
  "creatorId",
  "rate",
  "total",
  "approverId",
])("rejects a supplied %s", (key) => {
  expect(create.safeParse({ requestId: randomUUID(), [key]: 1 }).success).toBe(
    false,
  );
});

it("uses the Oslo month across winter and summer boundaries", () => {
  expect(osloMonth(new Date("2026-12-31T22:59:59Z"))).toBe("2026-12");
  expect(osloMonth(new Date("2026-12-31T23:00:00Z"))).toBe("2027-01");
  expect(osloMonth(new Date("2026-06-30T22:00:00Z"))).toBe("2026-07");
  expect(amounts([], null).nok).toBeNull();
});
it("rounds discounted VAT per line and separates buyer reverse charge", () => {
  const items = (
    ["VAT25", "VAT15", "VAT12", "ZERO", "EXEMPT", "REVERSE25"] as const
  ).map((vatCode) => ({
    ...priced({ quantity: "2", price: "50", discount: "10", vatCode }),
    cancelled: false,
  }));
  const sums = amounts(items, new D(1));
  expect(sums.total.toFixed(2)).toBe("540.00");
  expect(sums.vatTotal?.toFixed(2)).toBe("46.80");
  expect(sums.grossTotal?.toFixed(2)).toBe("586.80");
  expect(sums.reverseVat?.toFixed(2)).toBe("22.50");
  items[0]!.cancelled = true;
  expect(amounts(items, null).grossTotal?.toFixed(2)).toBe("474.30");
  const penny = {
    ...priced({ quantity: "1", price: "0.02", vatCode: "VAT25" }),
    cancelled: false,
  };
  expect(amounts([penny, penny], null).vatTotal?.toFixed(2)).toBe("0.02");
  const historical = {
    ...priced({ quantity: "1", price: "100" }),
    cancelled: false,
  };
  expect(amounts([historical], null).grossTotal).toBeNull();
  expect(
    line.safeParse({ quantity: 1, price: 10, vatCode: "VAT99" }).success,
  ).toBe(false);
  expect(
    line.safeParse({ quantity: 1, price: 10, vatAmount: 25 }).success,
  ).toBe(false);
});

it("renders English country names and preserves unfamiliar names", () => {
  expect(englishCountry(" Sverige ")).toBe("Sweden");
  expect(englishCountry("Norway")).toBe("Norway");
});
