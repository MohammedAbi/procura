import { pdfName } from "../../lib/pdfName.js";
import { createHash } from "node:crypto";
import type { Database } from "../../lib/db.js";
import { company, documents } from "../settings/schemas.js";
import {
  pdfMetadata,
  access,
  audit,
  check,
  conflict,
  missing,
  type Actor,
  type Tx,
} from "./model.js";
import { readDetails } from "./schemas.js";
import { transaction } from "./repository.js";
import { renderOrder } from "./pdf.js";

// Only fields explicitly approved for suppliers cross this boundary.
export async function externalOrder(
  tx: Tx,
  actor: Actor,
  id: number,
  version: number,
) {
  const order = await tx.purchaseOrder.findFirst({
    where: { id, ...access(actor) },
    select: {
      orderNumber: true,
      version: true,
      status: true,
      approvedAt: true,
      details: true,
      description: true,
      delivery: true,
      currency: true,
      total: true,
      discount: true,
      subtotal: true,
      vatTotal: true,
      grossTotal: true,
      reverseVat: true,
      supplier: {
        select: {
          name: true,
          vatNumber: true,
          address: true,
          postalCode: true,
          city: true,
          country: true,
        },
      },
      lines: {
        where: { cancelled: false },
        orderBy: { number: "asc" },
        select: {
          number: true,
          code: true,
          description: true,
          quantity: true,
          unit: true,
          vatCode: true,
          vatAmount: true,
          price: true,
          discount: true,
          total: true,
        },
      },
    },
  });
  if (!order) missing();
  if (order.version !== version) conflict();
  check(
    (order.status === "APPROVED" || order.status === "RECEIVED") &&
      order.approvedAt,
    "Only approved or received orders can generate a PDF.",
  );
  check(
    order.supplier && order.lines.length,
    "A supplier and active order lines are required.",
  );
  const d = readDetails(order.details);
  const language = d.documentLanguage ?? "en";
  const settings = await tx.applicationSetting.findMany({
    where: { section: { in: ["company", "documents"] } },
    select: { section: true, value: true },
  });
  const config = (section: string) =>
    settings.find((s) => s.section === section)?.value;
  const buyer = company
    .pick({
      name: true,
      address: true,
      postalCode: true,
      city: true,
      country: true,
      organization: true,
      vatNumber: true,
      telephone: true,
      email: true,
      website: true,
      logo: true,
    })
    .strip()
    .parse(config("company"));
  const templates = documents.parse(config("documents"));
  return {
    language,
    title: templates[language].title,
    footer: templates[language].footer,
    buyer,
    supplier: order.supplier,
    number: order.orderNumber,
    approvedAt: order.approvedAt,
    description: order.description,
    delivery: order.delivery,
    currency: order.currency,
    lines: order.lines,
    vatTotal: order.vatTotal,
    reverseVat: order.reverseVat,
    grossTotal: order.grossTotal,
    subtotal: order.subtotal,
    discount: order.discount,
    total: order.total,
    address: d.address,
    shipping: d.shipping,
    reference: d.supplierRef,
    contact: d.contact,
    email: d.email,
    ourReference: d.ourReference || undefined,
    supplierLimsNumber: d.supplierLimsNumber || undefined,
    quotation: d.quotationReference,
    quotationDate: d.quotationDate,
    message: d.message,
  };
}
export type ExternalOrder = Awaited<ReturnType<typeof externalOrder>>;

export async function generatePdf(
  db: Database,
  actor: Actor,
  id: number,
  version: number,
) {
  const snapshot = await transaction(db, async (tx) => {
    const input = await externalOrder(tx, actor, id, version);
    const hash = createHash("sha256")
      .update(JSON.stringify({ layoutVersion: 11, input }))
      .digest("hex");
    const latest = await tx.purchaseOrderPdf.findFirst({
      where: { orderId: id },
      orderBy: { revision: "desc" },
      select: { ...pdfMetadata, sourceHash: true },
    });
    if (latest?.sourceHash === hash) {
      return {
        file: {
          id: latest.id,
          name: latest.name,
          revision: latest.revision,
          language: latest.language,
          size: latest.size,
          createdAt: latest.createdAt,
          generatedBy: latest.generatedBy,
        },
      };
    }
    return { input, hash, revision: (latest?.revision ?? 0) + 1 };
  });
  if (snapshot.file) return snapshot.file;
  const { input, hash, revision } = snapshot;
  const createdAt = new Date();
  const bytes = await renderOrder(input, revision, createdAt);
  check(bytes.length < 16 * 1024 * 1024, "PDF exceeds the maximum file size.");
  return transaction(db, async (tx) => {
    const current = await tx.purchaseOrder.findFirst({
      where: { id, version, ...access(actor) },
      select: { id: true, orderNumber: true, status: true },
    });
    if (!current) conflict();
    const file = await tx.purchaseOrderPdf.create({
      data: {
        orderId: id,
        revision,
        language: input.language,
        sourceHash: hash,
        name: pdfName(input.number, input.supplier.name, createdAt),
        size: bytes.length,
        content: new Uint8Array(bytes),
        generatedById: actor.id,
        createdAt,
      },
      select: pdfMetadata,
    });
    await audit(tx, actor, current, "PDF_GENERATED", {
      fileId: file.id,
      revision,
      language: input.language,
      orderVersion: version,
    });
    return file;
  });
}
