import { it, expect } from "vitest";
import { Prisma } from "../src/generated/prisma/client.js";
import { totalKg, action } from "../src/modules/shipments/model.js";
it("adds packed weights without multiplying by item quantity", () => {
  expect(
    totalKg([
      { weight: new Prisma.Decimal("2.005"), unit: "kg" },
      { weight: new Prisma.Decimal("1.001"), unit: "g" },
    ]),
  ).toBe("2.006001");
  expect(totalKg([{ weight: null, unit: "kg" }])).toBeNull();
});
it("rejects client-assigned shipment status and invalid dates", () => {
  expect(
    action.safeParse({ action: "ready", version: 2, status: "SHIPPED" })
      .success,
  ).toBe(false);
  expect(
    action.safeParse({ action: "deliver", version: 3, delivered: "2026-02-29" })
      .success,
  ).toBe(false);
});
