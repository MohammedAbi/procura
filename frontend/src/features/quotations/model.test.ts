import { expect, it } from "vitest";
import { expiryNotice } from "./model";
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
