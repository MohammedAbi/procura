import { outstanding, permitted } from "./workflow";
import { afterEach, beforeEach, expect, it, vi } from "vitest";
import { mockOrders as service } from "./mockOrders";
import { blankLine, newDraft } from "./drafts";
import { activeReceipts, today, type Actor } from "./workflow";

beforeEach(() => {
  const storage = new Map<string, string>();
  vi.stubGlobal("localStorage", {
    getItem: (key: string) => storage.get(key) ?? null,
    setItem: (key: string, value: string) => storage.set(key, value),
  });
});
afterEach(() => vi.unstubAllGlobals());
function draft(actor: Actor = "DEMO01") {
  return {
    ...newDraft(undefined, actor),
    supplier: "Nordvik Analytical",
    category: "Calibration",
    department: "Petroleum",
    description: "Service",
    lines: [1, 2].map((i) => ({
      ...blankLine("NOK"),
      description: "Product " + i,
      quantity: 3,
    })),
  };
}
function approved() {
  return service.act(service.save(draft(), "DEMO01", true), "DEMO02", {
    action: "Approve",
  });
}
it.each([
  { supplier: "Unknown" },
  { category: " " },
  { description: "" },
  { department: "" },
  { lines: [] },
  { investment: true },
  { beforeApproval: true },
])(
  "rejects incomplete submissions without creating a record %o",
  async (change) => {
    expect(() =>
      service.save({ ...draft(), ...change }, "DEMO01", true),
    ).toThrow();
    expect(await service.list()).toHaveLength(100);
  },
);
it("checks ownership and rejects self-approval, stale actions and locked edits", () => {
  const saved = service.save(draft("DEMO02"), "DEMO02");
  expect(() =>
    service.act(saved, "DEMO01", { action: "Submit for Approval" }),
  ).toThrow();
  const pending = service.act(saved, "DEMO02", {
    action: "Submit for Approval",
  });
  expect(() => service.save(saved, "DEMO02")).toThrow();
  for (const actor of ["DEMO01", "DEMO02", "DEMO03", "DEMO08"] as const)
    expect(() => service.act(pending, actor, { action: "Approve" })).toThrow();
  const result = service.act(pending, "DEMO04", { action: "Approve" });
  expect(result.approver).toBe("DEMO04");
  expect(() => service.act(pending, "DEMO04", { action: "Approve" })).toThrow();
  expect(() =>
    service.save({ ...result, status: "DRAFT" }, "DEMO02"),
  ).toThrow();
});
it("returns for correction, resubmits, cancels and reactivates with the same reference", () => {
  const pending = service.save(draft(), "DEMO01", true);
  expect(() =>
    service.act(pending, "DEMO02", {
      action: "Return for Correction",
      reason: "  ",
    }),
  ).toThrow();
  const returned = service.act(pending, "DEMO02", {
    action: "Return for Correction",
    reason: "Correct price",
  });
  expect(returned.correction).toBe("Correct price");
  const submitted = service.save(returned, "DEMO01", true);
  expect(submitted.correction).toBe("");
  const approved = service.act(submitted, "DEMO02", { action: "Approve" });
  expect(() =>
    service.act(approved, "DEMO03", { action: "Cancel Order" }),
  ).toThrow();
  const cancelled = service.act(approved, "DEMO03", {
    action: "Cancel Order",
    reason: "Duplicate",
  });
  expect(cancelled.status).toBe("CANCELLED");
  const restored = service.act(cancelled, "DEMO03", { action: "Reactivate" });
  expect(restored).toMatchObject({
    status: "DRAFT",
    approval: "",
    approver: "",
    cancellation: "",
    reference: pending.reference,
  });
  expect(restored.history?.some((e) => e.note === "Duplicate")).toBe(true);
});
it.each([-1, 0, 3.01, NaN, 0.0001])(
  "rejects invalid quantity %s without applying any other line",
  async (quantity) => {
    const order = approved();
    expect(() =>
      service.act(order, "DEMO08", {
        action: "Receive Item",
        date: today(),
        items: order.lines.map((l, i) => ({
          line: l.internal,
          quantity: i ? quantity : 1,
        })),
      }),
    ).toThrow();
    expect((await service.list()).find((o) => o.id === order.id)).toEqual(
      order,
    );
  },
);
it("tracks partial, full and reversed receipts independently", async () => {
  const order = approved();
  const line = order.lines[0]!.internal;
  const partial = service.act(order, "DEMO08", {
    action: "Receive Item",
    date: today(),
    items: [{ line, quantity: 1 }],
    comment: "First delivery",
  });
  expect(partial.status).toBe("APPROVED");
  expect(partial.lines[0]?.remaining).toBe(2);
  expect(() =>
    service.act(partial, "DEMO03", { action: "Cancel Order", reason: "Test" }),
  ).toThrow();
  const full = service.act(partial, "DEMO01", {
    action: "Receive Entire Order",
    date: today(),
  });
  expect(full.status).toBe("RECEIVED");
  const first = full.movements![0]!;
  const request = {
    action: "Reverse Receipt",
    receipt: first.id,
    quantity: 1,
    reason: "Wrong item",
  } as const;
  expect(() => service.act(full, "DEMO08", request)).toThrow();
  expect(() =>
    service.act(full, "DEMO03", { ...request, reason: "" }),
  ).toThrow();
  expect(() =>
    service.act(full, "DEMO03", { ...request, quantity: 2 }),
  ).toThrow();
  const reopened = service.act(full, "DEMO03", request);
  expect(reopened.status).toBe("APPROVED");
  expect(reopened.lines[0]?.remaining).toBe(1);
  expect(reopened.movements?.[0]).toEqual(first);
  expect(reopened.movements?.at(-1)).toMatchObject({
    user: "DEMO03",
    reverses: first.id,
    comment: "Wrong item",
  });
  expect(() => service.act(reopened, "DEMO03", request)).toThrow();
  expect((await service.list()).find((o) => o.id === order.id)).toEqual(
    reopened,
  );
});
it("supports reversals on seeded receipts", async () => {
  const order = (await service.list()).find((o) => o.status === "RECEIVED")!;
  const first = activeReceipts(order)[0]!;
  const result = service.act(order, "DEMO03", {
    action: "Reverse Receipt",
    receipt: first.id,
    quantity: 1,
    reason: "Inspection",
  });
  expect(result.status).toBe("APPROVED");
  expect(activeReceipts(result)[0]?.available).toBe(first.available - 1);
});
it("blocks receiving drafts, pending orders and unauthorized receipts", () => {
  const order = service.save(draft(), "DEMO01");
  const request = { action: "Receive Entire Order", date: today() } as const;
  expect(() => service.act(order, "DEMO08", request)).toThrow();
  const pending = service.act(order, "DEMO01", {
    action: "Submit for Approval",
  });
  expect(() => service.act(pending, "DEMO08", request)).toThrow();
  const approved = service.act(pending, "DEMO02", { action: "Approve" });
  expect(() => service.act(approved, "DEMO05", request)).toThrow();
  expect(() =>
    service.act(approved, "DEMO08", { ...request, date: "2026-02-31" }),
  ).toThrow();
});

it("applies only selected receipt quantities and excludes fully received lines", () => {
  const order = approved();
  const [first, second] = order.lines;
  const result = service.act(order, "DEMO08", {
    action: "Receive Item",
    date: today(),
    items: [{ line: second!.internal, quantity: second!.quantity }],
  });
  expect(result.lines[0]).toEqual(first);
  expect(result.lines[1]?.complete).toBe(true);
  expect(result.status).toBe("APPROVED");
  expect(result.lines.filter(outstanding)).toEqual([first]);
  expect(outstanding({ ...first!, cancelled: true })).toBe(false);
  expect(() =>
    service.act(result, "DEMO08", {
      action: "Receive Item",
      date: today(),
      items: [{ line: second!.internal, quantity: 1 }],
    }),
  ).toThrow();
});

it("reverses several original receipts including two on the same line, atomically", async () => {
  const order = approved();
  const partial = service.act(order, "DEMO08", {
    action: "Receive Item",
    date: today(),
    items: [{ line: order.lines[0]!.internal, quantity: 1 }],
  });
  const full = service.act(partial, "DEMO08", {
    action: "Receive Entire Order",
    date: today(),
  });
  const receipts = activeReceipts(full);
  const reversals = receipts.map((m) => ({ receipt: m.id, quantity: 1 }));
  const request = {
    action: "Reverse Receipt",
    reason: "Damaged shipment",
    reversals,
  } as const;
  for (const quantity of [0, 4, -1, 0.5]) {
    expect(() =>
      service.act(full, "DEMO03", {
        ...request,
        reversals: [...reversals.slice(0, 2), { ...reversals[2]!, quantity }],
      }),
    ).toThrow();
  }
  expect(() =>
    service.act(full, "DEMO03", {
      ...request,
      reversals: [reversals[0]!, reversals[0]!],
    }),
  ).toThrow();
  expect((await service.list()).find((o) => o.id === full.id)).toEqual(full);
  const result = service.act(full, "DEMO03", request);
  expect(result.lines.map((l) => l.received)).toEqual([1, 2]);
  expect(result.status).toBe("APPROVED");
  expect(result.movements?.slice(0, 3)).toEqual(full.movements);
  expect(result.movements?.slice(3).map((r) => r.reverses)).toEqual(
    receipts.map((r) => r.id),
  );
});
it("appends comments only on selected lines and prevents unauthorized changes", () => {
  const order = approved();
  const selected = [order.lines[0]!.internal];
  const request = {
    action: "Comment on Item",
    selected,
    comment: "Inspect",
  } as const;
  expect(() => service.act(order, "DEMO05", request)).toThrow();
  expect(() =>
    service.act(order, "DEMO08", { ...request, comment: "  " }),
  ).toThrow();
  const commented = service.act(order, "DEMO08", request);
  expect(commented.lines.map((l) => l.comment)).toEqual(["Inspect", ""]);
  const again = service.act(commented, "DEMO03", {
    ...request,
    comment: "Ready",
    selected: order.lines.map((l) => l.internal),
  });
  expect(again.lines.map((l) => l.comment)).toEqual([
    "Inspect\nReady",
    "Ready",
  ]);
  expect(again.commented).toBe(true);
});
it("excludes cancelled lines from totals and receiving and protects active receipts", () => {
  const input = draft();
  input.lines.forEach((l) => (l.price = 10));
  const order = service.act(service.save(input, "DEMO01", true), "DEMO02", {
    action: "Approve",
  });
  const selected = order.lines.map((l) => l.internal);
  const request = {
    action: "Cancel Item",
    reason: "Duplicate",
    selected: selected.slice(0, 1),
  } as const;
  expect(() => service.act(order, "DEMO08", request)).toThrow();
  expect(() =>
    service.act(order, "DEMO03", { ...request, selected }),
  ).toThrow();
  expect(() =>
    service.act(order, "DEMO03", { ...request, reason: "" }),
  ).toThrow();
  const partial = service.act(order, "DEMO08", {
    action: "Receive Item",
    date: today(),
    items: [{ line: selected[1]!, quantity: 1 }],
  });
  expect(() =>
    service.act(partial, "DEMO03", { ...request, selected: selected.slice(1) }),
  ).toThrow();
  const cancelled = service.act(partial, "DEMO03", request);
  expect(cancelled.total).toBe(30);
  expect(cancelled.nok).toBe(30);
  expect(cancelled.lines[0]).toMatchObject({
    cancelled: true,
    remaining: 0,
    total: 0,
  });
  const full = service.act(cancelled, "DEMO08", {
    action: "Receive Entire Order",
    date: today(),
  });
  expect(full.lines.map((l) => l.received)).toEqual([0, 3]);
  expect(full.status).toBe("RECEIVED");
});
it("lets another general approver return a pending PO but reserves approval for the selected person", () => {
  const order = {
    ...draft(),
    status: "PENDING_APPROVAL" as const,
    requestedApproverId: 4,
  };
  const user = {
    id: 2,
    username: "DEMO02",
    displayName: "Reviewer",
    department: { id: 2, name: "Other" },
    roles: ["APPROVER"],
    permissions: ["orders.approve.department", "orders.review.department"],
    generalApprovers: ["DEMO02", "DEMO04", "SUPERUSER"],
  };
  expect(permitted(order, user, "Approve")).toBe(false);
  expect(permitted(order, user, "Return for Correction")).toBe(true);
  expect(
    permitted(
      { ...order, creator: user.username },
      user,
      "Return for Correction",
    ),
  ).toBe(false);
});

it("allows approval at the NOK maximum and preserves returns above it", () => {
  const user = {
    id: 2,
    username: "DEMO02",
    displayName: "Reviewer",
    department: { id: 2, name: "Other" },
    roles: ["APPROVER"],
    permissions: ["orders.approve.department"],
    generalApprovers: ["DEMO02"],
    approvalLimitNok: "596.90",
  };
  const order = { ...draft(), status: "PENDING_APPROVAL" as const, nok: 596.9 };
  expect(permitted(order, user, "Approve")).toBe(true);
  expect(permitted({ ...order, nok: 596.91 }, user, "Approve")).toBe(false);
  expect(
    permitted({ ...order, nok: 596.91 }, user, "Return for Correction"),
  ).toBe(true);
  expect(permitted({ ...order, nok: null }, user, "Approve")).toBe(false);
});
