import { it, expect } from "vitest";
import { Prisma } from "../src/generated/prisma/client.js";
import { approvalLimit, canCover } from "../src/modules/departments/limits.js";
it.each(["0", "-1", "1.234", "2e6", "", "1000000000000", true, 100])(
  "rejects invalid approval limit %s",
  (value) => {
    expect(approvalLimit.safeParse(value).success).toBe(false);
  },
);
it("requires an independent reviewer and a known value in NOK", () => {
  const user = { id: 1, approvalLimitNok: approvalLimit.parse("123,45") };
  const order = {
    creatorId: 2,
    requestedApproverId: null,
    nok: new Prisma.Decimal("123.45"),
  };
  expect(canCover(user, order)).toBe(true);
  expect(canCover(user, { ...order, creatorId: 1 })).toBe(false);
  expect(canCover(user, { ...order, requestedApproverId: 3 })).toBe(false);
  expect(canCover(user, { ...order, nok: null })).toBe(false);
  expect(canCover(user, { ...order, nok: new Prisma.Decimal("123.46") })).toBe(
    false,
  );
  expect(
    canCover(
      { ...user, approvalLimitNok: null },
      { ...order, nok: new Prisma.Decimal("999999999999999.99") },
    ),
  ).toBe(true);
});
