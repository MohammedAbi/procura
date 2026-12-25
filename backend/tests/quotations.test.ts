import { requireScanner } from "../src/lib/pdfUpload.js";
import { it, expect } from "vitest";
import { calculate, status } from "../src/modules/quotations/model.js";
it("keeps quotations valid through their last Oslo calendar day", () => {
  const q = {
    current: true,
    status: "SENT" as const,
    validUntil: new Date("2026-12-31"),
  };
  expect(status(q, "2026-12-31")).toBe("SENT");
  expect(status({ ...q, status: "UNDER_REVIEW" }, "2027-01-01")).toBe(
    "EXPIRED",
  );
  expect(status({ ...q, status: "ACCEPTED" }, "2027-01-01")).toBe("ACCEPTED");
});
it("rounds each discounted sales line before summing", () => {
  const line = {
    code: "",
    analysis: "ICP",
    method: "",
    description: "",
    unit: "sample",
    quantity: "1",
    price: "0.05",
    discount: "10",
  };
  expect(calculate([line, line]).total.toFixed(2)).toBe("0.10");
});

it("blocks production uploads until scanning is configured", () => {
  expect(() => requireScanner(true)).toThrow(/scanner/);
});
