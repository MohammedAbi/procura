import { expect, it } from "vitest";
import { decimalText, parseDecimal } from "./decimal";
it("accepts either decimal separator and displays a comma", () => {
  for (const text of ["0,01", "0.01", "00,01"]) {
    const result = parseDecimal(text, 3, 0.001, 999999);
    expect(result).toEqual({ value: "0.01", error: "" });
    expect(decimalText(result.value)).toBe("0,01");
  }
});
it("keeps fractional weights and rejects excess precision without rounding", () => {
  expect(parseDecimal("0,001", 3, 0.001, 1).value).toBe("0.001");
  expect(parseDecimal("0,001", 2, 0, 100).error).toBeTruthy();
  expect(parseDecimal("1,01", 0, 1, 100).error).toBeTruthy();
});
it("enforces positive amounts and receipt bounds", () => {
  for (const text of ["0", "0,", "0,011", "-1", "1e2", "0,0.1"]) {
    expect(parseDecimal(text, 3, 0.001, 0.01).error).toBeTruthy();
  }
  expect(parseDecimal("0,01", 3, 0.001, 0.01).error).toBe("");
});
