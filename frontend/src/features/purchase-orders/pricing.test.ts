import { it, expect } from "vitest";
import { blankLine } from "./drafts";
import { totals } from "./pricing";
it("previews VAT after discount and keeps buyer-assessed VAT out of supplier totals", () => {
  const item = { ...blankLine("GBP"), price: 100, discount: 10 };
  const values = totals(
    [
      { ...item, vatCode: "VAT25" },
      { ...item, vatCode: "REVERSE25" },
      { ...item, vatCode: "VAT15", cancelled: true },
    ],
    10,
  );
  expect(values).toMatchObject({
    vatTotal: 22.5,
    reverseVat: 22.5,
    grossTotal: 202.5,
    total: 180,
    nok: 1800,
  });
  expect(totals([item], 1).vatTotal).toBeNull();
});
