import { it, expect } from "vitest";
import {
  blank,
  blankPackage,
  fromRecord,
  kg,
  trackingLink,
  type Shipment,
} from "./model";
const record: Shipment = {
  ...blank(),
  number: "SH00001",
  id: 1,
  status: "SHIPPED",
  version: 2,
  creator: { username: "DEMO08" },
  department: { name: "Logistics" },
  totalKg: "1",
  documents: [],
  files: [],
  history: [],
  reason: null,
  order: null,
  overdue: false,
  delivered: "",
  tracking: "abc&def",
  carrier: "DHL",
  comments: "Confidential",
  lims: "Private",
  packages: [{ ...blankPackage(), sampleId: "A", reference: "B" }],
};
it("clears sample, routing and internal references on copy", () => {
  const copy = fromRecord(record, true);
  expect(
    copy.tracking +
      copy.lims +
      copy.comments +
      copy.packages[0]!.sampleId +
      copy.packages[0]!.reference,
  ).toBe("");
  expect(copy).not.toHaveProperty("number");
  expect(record.packages[0]!.sampleId).toBe("A");
});
it("only opens supported carrier sites", () => {
  expect(trackingLink(record)).toContain("abc%26def");
  expect(trackingLink({ ...record, carrier: "other" })).toBeUndefined();
});
it("uses mixed units for the live package total", () => {
  expect(
    kg([
      { ...blankPackage(), weight: "1.2" },
      { ...blankPackage(), unit: "g", weight: "300" },
    ]),
  ).toBe("1,5 kg");
});
