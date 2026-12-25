import { expect, it } from "vitest";
import { pdfName, quotationName, pdfDisposition } from "../src/lib/pdfName.js";
it("uses the printed Oslo date across UTC midnight", () => {
  expect(pdfName("PO12334", "Shell", new Date("2026-12-11T23:15:00Z"))).toBe(
    "PO12334_Shell_121226.pdf",
  );
});
it("keeps Norwegian names and strips path and header characters", () => {
  const name = quotationName({
    number: "QT00001",
    revision: 2,
    customerName: "  Ålesund / Lab: AS\r\n",
    issued: new Date("2026-02-01"),
  });
  expect(name).toBe("QT00001_R2_Ålesund_Lab_AS_010226.pdf");
  expect(pdfDisposition(name, true)).toContain(
    "filename*=UTF-8''QT00001_R2_%C3%85lesund_Lab_AS_010226.pdf",
  );
  expect(pdfDisposition(name, false)).toMatch(/^inline;/);
  expect(
    pdfName("PO00001", "A".repeat(150), new Date()).length,
  ).toBeLessThanOrEqual(100);
});
