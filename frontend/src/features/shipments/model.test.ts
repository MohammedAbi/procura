import { it, expect } from "vitest";
import {
  linkOrder,
  repeatPackage,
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

it("fills only an empty recipient and keeps edited addresses when linking or unlinking", () => {
  const options = {
    departments: [],
    customers: [],
    orders: [{ id: 2, orderNumber: "PO00002", supplierId: 3 }],
    suppliers: [
      {
        id: 3,
        name: "Test Lab",
        address: "Lab Road",
        city: "Oslo",
        postalCode: "0123",
        country: "Norway",
        telephone: "",
        email: "",
        contacts: [{ name: "Test Contact" }],
      },
    ],
  };
  expect(linkOrder(blank(), 2, options)).toMatchObject({
    orderId: 2,
    company: "Test Lab",
    contact: "Test Contact",
    address: "Lab Road",
  });
  expect(
    linkOrder({ ...blank(), address: "Custom entrance" }, 2, options),
  ).toEqual({ orderId: 2 });
  expect(linkOrder(blank(), null, options)).toEqual({ orderId: null });
});
it("repeats package measurements without copying shipment identifiers", () => {
  const first = {
    ...blankPackage(),
    sampleId: "LAB-01",
    reference: "Box A",
    length: "10",
    weight: "2.5",
  };
  const second = repeatPackage(first);
  expect(second).toEqual({ ...first, sampleId: "", reference: "" });
  expect(kg([first, second])).toBe("5 kg");
  expect(first.sampleId).toBe("LAB-01");
});
