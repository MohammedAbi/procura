import { audit, check, type Actor, type Order, type Tx } from "./model.js";

import {
  decodePdf,
  maxSize,
  type Upload,
  requireScanner,
} from "../../lib/pdfUpload.js";
export async function updateFiles(
  tx: Tx,
  actor: Actor,
  order: Order,
  uploads: Upload[],
  remove: string[],
  production: boolean,
) {
  if (!uploads.length && !remove.length) return;
  if (uploads.length) requireScanner(production);
  const kept = order.quotationFiles.filter((f) => !remove.includes(f.id));
  check(
    kept.length + remove.length === order.quotationFiles.length,
    "Unknown or duplicate quotation file.",
  );
  check(kept.length + uploads.length <= 5, "Attach up to five quotation PDFs.");
  let total = kept.reduce((n, f) => n + f.size, 0);
  const files = uploads.map((file) => {
    const content = decodePdf(file);
    total += content.length;
    check(total <= maxSize, "Quotation PDFs must total at most 5 MiB.");
    return {
      name: file.name,
      size: content.length,
      content: new Uint8Array(content),
    };
  });
  if (remove.length) {
    await tx.supplierQuotationFile.deleteMany({
      where: { orderId: order.id, id: { in: remove } },
    });
    await audit(tx, actor, order, "QUOTATION_REMOVED", { fileIds: remove });
  }
  for (const file of files) {
    const saved = await tx.supplierQuotationFile.create({
      data: { ...file, orderId: order.id, uploadedById: actor.id },
      select: { id: true },
    });
    await audit(tx, actor, order, "QUOTATION_ATTACHED", {
      fileId: saved.id,
      size: file.size,
    });
  }
}
