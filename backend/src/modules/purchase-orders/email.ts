import { z } from "zod";
import type { Database } from "../../lib/db.js";
import { documents } from "../settings/schemas.js";
import { generatePdf } from "./documents.js";
import {
  access,
  allow,
  audit,
  check,
  conflict,
  missing,
  type Actor,
} from "./model.js";
import { id, readDetails } from "./schemas.js";

const request = z.union([
  z.strictObject({ version: id }),
  z.strictObject({
    version: id,
    pdfId: z.uuid(),
    templateVersion: id,
    recipient: z.email().max(254),
  }),
]);
// Local adapter only. Build both the preview and the archived copy on the server.
export async function previewEmail(
  db: Database,
  actor: Actor,
  key: number,
  body: unknown,
) {
  const input = request.parse(body);
  const order =
    (await db.purchaseOrder.findFirst({
      where: { id: key, ...access(actor) },
      select: {
        id: true,
        version: true,
        orderNumber: true,
        creatorId: true,
        status: true,
        details: true,
      },
    })) ?? missing();
  allow(
    order.creatorId === actor.id || actor.permissions.includes("orders.manage"),
  );
  check(
    order.status === "APPROVED" || order.status === "RECEIVED",
    "Only approved or received orders support email previews.",
  );
  const file = await generatePdf(db, actor, key, input.version);
  return db.$transaction(async (tx) => {
    await tx.$queryRaw`SELECT id FROM PurchaseOrder WHERE id=${key} FOR UPDATE`;
    const current = await tx.purchaseOrder.findFirst({
      where: { id: key, version: input.version, ...access(actor) },
      select: {
        pdfs: { orderBy: { revision: "desc" }, take: 1, select: { id: true } },
      },
    });
    if (current?.pdfs[0]?.id !== file.id) conflict();
    const config = await tx.applicationSetting.findUniqueOrThrow({
      where: { section: "documents" },
    });
    const template = documents.parse(config.value)[
      file.language === "nb" ? "nb" : "en"
    ];
    const saving = "pdfId" in input;
    const message = {
      recipient: saving
        ? input.recipient
        : (readDetails(order.details).email ?? ""),
      subject: template.subject + " · " + order.orderNumber,
      body: template.body,
    };
    if (saving) {
      if (input.pdfId !== file.id || input.templateVersion !== config.version)
        conflict();
      const saved = await tx.orderEmailPreview.create({
        data: { ...message, pdfId: file.id, actorId: actor.id },
      });
      await audit(tx, actor, order, "EMAIL_PREVIEW_SAVED", {
        previewId: saved.id,
        fileId: file.id,
        revision: file.revision,
      });
    }
    return {
      ...message,
      file,
      templateVersion: config.version,
      saved: saving,
      delivered: false,
    };
  });
}
