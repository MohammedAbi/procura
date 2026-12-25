import {
  decodePdf,
  requireScanner,
  maxSize,
  type Upload,
} from "../../lib/pdfUpload.js";
import { check, include, log, type Quote, type Tx } from "./model.js";

export async function addEvidence(
  tx: Tx,
  actor: number,
  q: Quote,
  uploads: Upload[],
  production: boolean,
) {
  requireScanner(production);
  check(
    q.attachments.length + uploads.length <= 5,
    "Attach up to five PDFs per revision.",
  );
  let size = q.attachments.reduce((sum, f) => sum + f.size, 0);
  for (const upload of uploads) {
    const content = decodePdf(upload);
    size += content.length;
    check(
      size <= maxSize,
      "Supporting PDFs must total at most 5 MiB per revision.",
    );
    const file = await tx.quotationAttachment.create({
      data: {
        quotationId: q.id,
        uploadedById: actor,
        name: upload.name,
        size: content.length,
        content: new Uint8Array(content),
      },
      select: { id: true },
    });
    await log(tx, actor, q, "EVIDENCE_ATTACHED", file.id);
  }
  return tx.quotation.findUniqueOrThrow({ where: { id: q.id }, include });
}
