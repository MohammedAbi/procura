import { expect, it } from "vitest";
import { period } from "../src/modules/prices/service.js";
import { create } from "../src/modules/prices/schemas.js";
const range = {
  validFrom: new Date("2026-01-01"),
  validUntil: new Date("2026-01-31"),
};
it("includes both boundary dates and accepts an open end", () => {
  expect(period(range, "2025-12-31")).toBe("Scheduled");
  expect(period(range, "2026-01-01")).toBe("Current");
  expect(period(range, "2026-01-31")).toBe("Current");
  expect(period(range, "2026-02-01")).toBe("Expired");
  expect(period({ ...range, validUntil: null }, "2030-02-01")).toBe("Current");
});
it("validates decimal precision and discount limits", () => {
  const price = {
    price: "10.25",
    discount: "100",
    supplierId: 1,
    productId: 1,
    currency: "GBP",
    validFrom: "2026-01-01",
    validUntil: null,
  };
  expect(create.safeParse(price).success).toBe(true);
  for (const invalid of [
    { price: "-1" },
    { price: "1.234" },
    { discount: "100.01" },
    { discount: -1 },
    { validFrom: "2026-02-30" },
    { currency: "XYZ" },
  ])
    expect(create.safeParse({ ...price, ...invalid }).success).toBe(false);
});
