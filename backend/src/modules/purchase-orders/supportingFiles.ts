import { z } from "zod";
import {
  decodePdf,
  maxSize,
  pdfUploads,
  requireScanner,
} from "../../lib/pdfUpload.js";
import type { Database } from "../../lib/db.js";
import { audit, allow, check, conflict, load, type Actor } from "./model.js";
import { transaction } from "./repository.js";
import { id } from "./schemas.js";

const change = z.discriminatedUnion("action", [
  z.strictObject({
    action: z.literal("upload"),
    version: id,
    category: z.enum([
      "Order Confirmation",
      "Delivery Note",
      "Invoice",
      "Analysis Report",
      "Packing List",
      "Other",
    ]),
    uploads: pdfUploads.min(1),
  }),
  z.strictObject({
    action: z.literal("remove"),
    version: id,
    fileId: z.uuid(),
  }),
]);
export function changeFiles(
  db: Database,
  actor: Actor,
  key: number,
  body: unknown,
  production: boolean,
) {
  const input = change.parse(body);
  return transaction(db, async (tx) => {
    await tx.$queryRaw`SELECT id FROM PurchaseOrder WHERE id=${key} FOR UPDATE`;
    const order = await load(tx, actor, key);
    if (order.version !== input.version) conflict();
    const owner = order.creatorId === actor.id,
      manager = actor.permissions.includes("orders.manage");
    const issued = ["APPROVED", "RECEIVED"].includes(order.status);
    allow(
      owner ||
        manager ||
        (issued && actor.permissions.includes("receipts.create")),
    );
    check(order.status !== "CANCELLED", "Cancelled orders are read-only.");
    const files = await tx.orderFile.findMany({
      where: { orderId: key, deletedAt: null },
      select: { id: true, size: true, uploadedById: true },
    });
    if (input.action === "remove") {
      const file = files.find((f) => f.id === input.fileId);
      check(file, "This attachment has already been removed.");
      allow(manager || file?.uploadedById === actor.id);
      await tx.orderFile.update({
        where: { id: input.fileId },
        data: { deletedAt: new Date() },
      });
      await audit(tx, actor, order, "SUPPORTING_FILE_REMOVED", {
        fileId: input.fileId,
      });
      return;
    }
    requireScanner(production);
    check(
      input.category === "Other" || issued,
      "This category requires an approved or received order.",
    );
    check(
      files.length + input.uploads.length <= 10,
      "Up to ten supporting PDFs per order.",
    );
    let size = files.reduce((sum, f) => sum + f.size, 0);
    for (const upload of input.uploads) {
      const bytes = decodePdf(upload);
      size += bytes.length;
      check(size <= maxSize, "Supporting PDFs must total at most 5 MiB.");
      const file = await tx.orderFile.create({
        data: {
          orderId: key,
          uploadedById: actor.id,
          name: upload.name,
          category: input.category,
          content: new Uint8Array(bytes),
          size: bytes.length,
        },
        select: { id: true },
      });
      await audit(tx, actor, order, "SUPPORTING_FILE_ADDED", {
        fileId: file.id,
        category: input.category,
      });
    }
  });
}
