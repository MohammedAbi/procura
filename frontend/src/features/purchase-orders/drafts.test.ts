import { supplierNotes, submissionIssues } from "./supplierReview";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { newDraft, blankLine, saveDraft, savedOrders } from "./drafts";
import { totals } from "./pricing";

describe("Demo purchase orders", () => {
  beforeEach(() => {
    const values = new Map<string, string>();
    vi.stubGlobal("localStorage", {
      getItem: (key: string) => values.get(key) ?? null,
      setItem: (key: string, value: string) => values.set(key, value),
    });
  });
  afterEach(() => {
    vi.unstubAllGlobals();
  });
  it("rounds discounted lines independently before conversion", () => {
    const line = {
      ...blankLine("GBP"),
      quantity: 3,
      price: 12.55,
      discount: 10,
    };
    expect(totals([line, line], 13.6)).toEqual({
      vatTotal: null,
      reverseVat: null,
      grossTotal: null,
      subtotal: 75.3,
      discount: 7.52,
      total: 67.78,
      nok: 921.81,
      values: [33.89, 33.89],
    });
  });
  it("accepts free lines and full discounts", () => {
    expect(
      totals(
        [blankLine("NOK"), { ...blankLine("NOK"), price: 100, discount: 100 }],
        1,
      ).total,
    ).toBe(0);
  });
  it("assigns a reference only on first save and persists edits", () => {
    const draft = newDraft();
    expect(draft.reference).toBe("");
    const first = saveDraft(draft);
    const second = saveDraft({ ...first, description: "Changed" });
    expect(second.reference).toBe(first.reference);
    expect(savedOrders()).toEqual([second]);
    expect(saveDraft(newDraft()).reference).not.toBe(first.reference);
  });
  it("drops transaction details and embedded job suffix on copy", () => {
    const source = {
      ...newDraft(),
      reference: "PO32001",
      ourReference: "Alex",
      supplierLimsNumber: "2026-0042",
      job: "2026-001",
      description: "Analysis, 2026-001",
      delivery: "2026-12-24",
      approver: "DEMO02",
      lines: [{ ...blankLine("NOK"), received: 1, package: "BOX", price: 210 }],
    };
    const copy = newDraft({ ...source, status: "RECEIVED" });
    expect(copy).toMatchObject({
      status: "DRAFT",
      reference: "",
      ourReference: "",
      supplierLimsNumber: "",
      job: "",
      description: "Analysis",
      delivery: "",
      approver: "",
      lines: [{ received: 0, package: "", price: 210 }],
    });
  });
  it.each([
    { quantity: 0 },
    { quantity: -1 },
    { price: -1 },
    { discount: 101 },
    { discount: -1 },
    { quantity: NaN },
  ])("rejects invalid values %o", (invalid) => {
    expect(() =>
      saveDraft({
        ...newDraft(),
        lines: [{ ...blankLine("NOK"), ...invalid }],
      }),
    ).toThrow();
    expect(savedOrders()).toHaveLength(0);
  });
  it("requires justification when ordered before approval", () => {
    expect(() =>
      saveDraft({ ...newDraft(), beforeApproval: true, justification: "  " }),
    ).toThrow(/justification/);
  });
  it("rejects locked orders and other owners", () => {
    expect(() => saveDraft({ ...newDraft(), status: "APPROVED" })).toThrow();
    expect(() => saveDraft({ ...newDraft(), creator: "DEMO02" })).toThrow();
  });
});

it("flags visible customer names, missing supplier details and optional PDF omissions", () => {
  const order = {
    ...newDraft(),
    customer: "Havbris Energy",
    currency: "GBP",
    lines: [
      { ...blankLine("GBP"), description: "Analysis for HAVBRIS  Energy" },
    ],
  };
  const notes = supplierNotes(order, {
    currency: "GBP",
    address: "",
    postalCode: "",
    city: "",
  }).join(" ");
  expect(notes).toContain("line 1");
  expect(notes).toContain("street address, postal code, city");
  expect(notes).toContain("Our Reference and LIMS");
  expect(notes).not.toContain("default currency");
  expect(
    supplierNotes({
      ...order,
      ourReference: "Alex",
      supplierLimsNumber: "123",
      lines: [],
      message: "Analysis",
    }),
  ).toEqual([]);
});

it("collects recharge and missing order details without requiring a quotation", () => {
  const draft = { ...newDraft(), rechargeable: true };
  expect(submissionIssues(draft)).toEqual(
    expect.arrayContaining([
      "recharge customer",
      "product category",
      "order description",
      "at least one order line",
    ]),
  );
  expect(
    submissionIssues({
      ...draft,
      customerId: 1,
      supplier: "Lab",
      department: "QA",
      category: "Analysis",
      description: "Oil",
      lines: [
        { ...blankLine("GBP"), description: "Analysis", vatCode: "ZERO" },
      ],
    }),
  ).toEqual([]);
});
