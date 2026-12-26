import { expect, it } from "vitest";
import { defaultExpiry, expiryNotice } from "./model";
it("warns only during the final week of a current open quotation", () => {
  const q = {
    validUntil: "2026-03-30",
    status: "SENT",
    current: true,
  } as const;
  expect(expiryNotice(q, "2026-03-22")).toBe("");
  expect(expiryNotice(q, "2026-03-23")).toContain("7 days");
  expect(expiryNotice(q, "2026-03-29")).toContain("tomorrow");
  expect(expiryNotice(q, "2026-03-30")).toContain("today");
  expect(expiryNotice({ ...q, current: false }, "2026-03-30")).toBe("");
  expect(expiryNotice({ ...q, status: "ACCEPTED" }, "2026-03-30")).toBe("");
});

it("uses 30 calendar days across month boundaries and leap years", () => {
  expect(defaultExpiry("2027-01-29")).toBe("2027-02-28");
  expect(defaultExpiry("2028-01-30")).toBe("2028-02-29");
  expect(defaultExpiry("")).toBe("");
});
