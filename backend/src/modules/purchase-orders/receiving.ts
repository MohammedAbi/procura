import { randomUUID } from "node:crypto";
import {
  allow,
  check,
  D,
  missing,
  type Actor,
  type Order,
  type Tx,
} from "./model.js";

export async function receive(
  tx: Tx,
  a: Actor,
  o: Order,
  data: {
    date: string;
    comment: string;
    items?: { lineId: number; quantity: string }[];
  },
) {
  allow(a.id === o.creatorId || a.permissions.includes("receipts.create"));
  check(o.status === "APPROVED", "Only approved orders can be received.");
  const today = new Intl.DateTimeFormat("sv-SE", {
    timeZone: "Europe/Oslo",
  }).format(new Date());
  check(data.date <= today, "Receipt date cannot be in the future.");
  const items =
    data.items ??
    o.lines
      .filter((l) => !l.cancelled && l.received.lt(l.quantity))
      .map((l) => ({
        lineId: l.id,
        quantity: l.quantity.minus(l.received).toFixed(),
      }));
  check(
    items.length && new Set(items.map((i) => i.lineId)).size === items.length,
    "Select distinct outstanding lines.",
  );
  const batchId = randomUUID();
  for (const { lineId, quantity } of items) {
    const line = o.lines.find((l) => l.id === lineId) ?? missing();
    const qty = new D(quantity);
    check(
      !line.cancelled &&
        qty.isInteger() &&
        qty.gt(0) &&
        qty.lte(line.quantity.minus(line.received)),
      "Quantity exceeds the outstanding balance or line is cancelled.",
    );
    line.received = line.received.plus(qty);
    await tx.purchaseOrderReceipt.create({
      data: {
        batchId,
        lineId,
        actorId: a.id,
        quantity: qty,
        date: new Date(data.date),
        comment: data.comment,
      },
    });
    await tx.purchaseOrderLine.update({
      where: { id: lineId },
      data: { received: line.received },
    });
  }
  if (o.lines.every((l) => l.cancelled || l.quantity.eq(l.received)))
    await tx.purchaseOrder.update({
      where: { id: o.id },
      data: { status: "RECEIVED" },
    });
  return { batchId, items, date: data.date, comment: data.comment };
}
export async function reverse(
  tx: Tx,
  a: Actor,
  o: Order,
  entries: { receiptId: number; quantity: string }[],
  reason: string,
) {
  allow(a.permissions.includes("receipts.reverse"));
  check(
    o.status === "RECEIVED" || o.status === "APPROVED",
    "Select an order with active receipts.",
  );
  check(
    reason.trim() &&
      entries.length &&
      new Set(entries.map((i) => i.receiptId)).size === entries.length,
    "Select distinct receipts and enter a reason.",
  );
  for (const { receiptId, quantity } of entries) {
    const line =
      o.lines.find((l) => l.receipts.some((r) => r.id === receiptId)) ??
      missing();
    const receipt = line.receipts.find((r) => r.id === receiptId) ?? missing();
    const available = receipt.reversals.reduce(
      (balance, r) => balance.minus(r.quantity),
      receipt.quantity,
    );
    const qty = new D(quantity);
    check(
      qty.isInteger() &&
        qty.gt(0) &&
        qty.lte(available) &&
        qty.lte(line.received),
      "Reversal exceeds the original receipt balance.",
    );
    await tx.purchaseOrderReceiptReversal.create({
      data: { receiptId, quantity: qty, actorId: a.id, reason },
    });
    line.received = line.received.minus(qty);
    await tx.purchaseOrderLine.update({
      where: { id: line.id },
      data: { received: line.received },
    });
  }
  await tx.purchaseOrder.update({
    where: { id: o.id },
    data: { status: "APPROVED" },
  });
  return { entries, reason };
}
