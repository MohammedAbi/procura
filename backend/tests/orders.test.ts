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
  expect(result.nok.toFixed(2)).toBe("921.81");
  expect(result.discount.toFixed(2)).toBe("7.52");
});
it.each([
  { price: -1 },
  { quantity: 0 },
  { quantity: "0.0001" },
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
