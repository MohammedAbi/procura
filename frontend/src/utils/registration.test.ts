import { expect, it } from "vitest";
import { jobNumbers, lineSummary } from "./registration";

it("accepts pasted jobs without repeating an existing number", () => {
  expect(jobNumbers(" LAB-22,LAB-24\n LAB-22,  ")).toEqual([
    "LAB-22",
    "LAB-24",
  ]);
  expect(jobNumbers("")).toEqual([]);
});
it("uses distinct visible descriptions without silently truncating long text", () => {
  expect(lineSummary([" Water ", "", "Oil", "Water"])).toBe("Water; Oil");
  expect(lineSummary(["12345"], 4)).toBe("");
});
