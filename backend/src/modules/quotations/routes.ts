import { listQuotes } from "./list.js";
import { z } from "zod";
import { addEvidence } from "./evidence.js";
import { readAccess } from "../purchase-orders/model.js";
import { quotationName, pdfDisposition } from "../../lib/pdfName.js";
import { transition } from "./workflow.js";
import { Router, json } from "express";
import { requireAccount } from "../../middleware/session.js";
import { ApiError } from "../../middleware/errors.js";
import type { Database } from "../../lib/db.js";
import { customerNumber } from "../customers/service.js";
import {
  action,
  attach,
  check,
  jobUpdate,
  log,
  draft,
  id,
  include,
  present,
  save,
  today,
  status,
  type Tx,
} from "./model.js";
import { documentFor } from "./pdf.js";

async function locked(tx: Tx, actor: number, key: number, version: number) {
  await tx.$queryRaw`SELECT id FROM Quotation WHERE id=${key} FOR UPDATE`;
  const q = await tx.quotation.findUnique({ where: { id: key }, include });
  if (!q || (q.status === "DRAFT" && q.creatorId !== actor))
    throw new ApiError(404, "NOT_FOUND", "Quotation not found.");
  if (version !== q.version)
    throw new ApiError(
      409,
      "STALE",
      "Quotation changed. Refresh and reopen it.",
    );
  return q;
}
export function quotationRoutes(db: Database, production: boolean) {
  const router = Router();
  router.use(requireAccount(db, "quotations.manage"));
  router.post(["/:id/action", "/:id/attachments"], json({ limit: "8mb" }));
  router.use(json({ limit: "512kb" }));
  router.get("/:id/history", async (req, res) => {
    const key = id.parse(Number(req.params.id));
    const quote = await db.quotation.findFirst({
      where: {
        id: key,
        OR: [{ creatorId: res.locals.user.id }, { status: { not: "DRAFT" } }],
      },
      select: { id: true, number: true },
    });
    if (!quote) throw new ApiError(404, "NOT_FOUND", "Quotation not found.");
    const events = await db.auditLog.findMany({
      where: {
        action: { startsWith: "QUOTATION_" },
        quotationNumber: quote.number,
        detail: { path: "$.quotationId", equals: key },
      },
      select: {
        action: true,
        createdAt: true,
        actor: { select: { username: true } },
      },
      orderBy: { id: "desc" },
    });
    res.json({ data: events });
  });
  router.get("/:id/attachments/:fileId", async (req, res) => {
    const file = await db.quotationAttachment.findFirst({
      where: {
        quotationId: id.parse(Number(req.params.id)),
        id: z.uuid().parse(req.params.fileId),
        quotation: {
          OR: [{ creatorId: res.locals.user.id }, { status: { not: "DRAFT" } }],
        },
      },
      select: { name: true, content: true },
    });
    if (!file) throw new ApiError(404, "NOT_FOUND", "Attachment not found.");
    res
      .type("application/pdf")
      .set("Content-Disposition", pdfDisposition(file.name, true))
      .send(Buffer.from(file.content));
  });
  router.get("/:id/pdf/:version", async (req, res) => {
    const file = await db.quotationDocument.findFirst({
      where: {
        quotationId: id.parse(Number(req.params.id)),
        version: id.parse(Number(req.params.version)),
        quotation: {
          OR: [{ creatorId: res.locals.user.id }, { status: { not: "DRAFT" } }],
        },
      },
      include: {
        quotation: {
          select: {
            number: true,
            revision: true,
            customerName: true,
            issued: true,
          },
        },
      },
    });
    if (!file) throw new ApiError(404, "NOT_FOUND", "Document not found.");
    const name = quotationName(file.quotation);
    res
      .type("application/pdf")
      .set(
        "Content-Disposition",
        pdfDisposition(name, req.query.download === "1"),
      )
      .send(Buffer.from(file.content));
  });
  router.get("/:id/purchase-orders", async (req, res) => {
    const customerQuotationId = id.parse(Number(req.params.id));
    const scope = readAccess(res.locals.user);
    const [quote, visible] = await db.$transaction([
      db.quotation.findFirst({
        where: { id: customerQuotationId, status: "ACCEPTED" },
        select: {
          purchaseOrders: {
            where: { OR: [{ status: { not: "DRAFT" } }, scope] },
            orderBy: { id: "asc" },
            select: { id: true, orderNumber: true, status: true },
          },
        },
      }),
      db.purchaseOrder.findMany({
        where: { customerQuotationId, ...scope },
        select: {
          id: true,
          supplier: { select: { name: true } },
          currency: true,
          total: true,
        },
      }),
    ]);
    if (!quote)
      throw new ApiError(404, "NOT_FOUND", "Accepted quotation not found.");
    const details = new Map(visible.map((row) => [row.id, row]));
    res.json({
      data: quote.purchaseOrders.map(({ id, orderNumber, status }) => {
        const order = details.get(id);
        return {
          orderNumber,
          status,
          ...(order && {
            supplier: order.supplier?.name ?? "",
            currency: order.currency,
            net: order.total.toFixed(2),
          }),
        };
      }),
    });
  });
  router.get("/lookups", async (_req, res) => {
    const [customers, departments] = await Promise.all([
      db.customer.findMany({
        where: { active: true },
        select: {
          id: true,
          name: true,
          contacts: true,
          address: true,
          postalCode: true,
          city: true,
          country: true,
          email: true,
          currency: true,
          paymentTerms: true,
        },
        orderBy: { name: "asc" },
      }),
      db.department.findMany({
        where: { active: true },
        select: { id: true, name: true },
        orderBy: { name: "asc" },
      }),
    ]);
    res.json({
      data: {
        customers: customers.map((c) => ({
          ...c,
          number: customerNumber(c.id),
        })),
        departments,
        today: today(),
      },
    });
  });
  router.get("/", async (req, res) => {
    res.json({ data: await listQuotes(db, res.locals.user.id, req.query) });
  });
  router.get("/:id", async (req, res) => {
    const visible = {
      OR: [
        { creatorId: res.locals.user.id },
        { status: { not: "DRAFT" as const } },
      ],
    };
    const quote = await db.quotation.findFirst({
      where: { id: id.parse(Number(req.params.id)), ...visible },
      include,
    });
    if (!quote) throw new ApiError(404, "NOT_FOUND", "Quotation not found.");
    const revisions = await db.quotation.findMany({
      where: { number: quote.number, ...visible },
      select: { id: true, revision: true, current: true },
      orderBy: { revision: "desc" },
    });
    res.json({ data: { quote: present(quote), revisions } });
  });
  router.post("/", async (req, res) => {
    const input = draft.parse(req.body);
    const q = await db.$transaction((tx) =>
      save(tx, res.locals.user.id, input),
    );
    res.status(201).json({ data: present(q) });
  });
  for (const op of ["save", "action", "pdf", "jobs", "attachments"] as const) {
    router.post("/:id/" + op, async (req, res) => {
      const actor = res.locals.user.id,
        key = id.parse(Number(req.params.id)),
        version = id.parse(req.body?.version);
      const result = await db.$transaction(
        async (tx) => {
          const q = await locked(tx, actor, key, version);
          if (op === "jobs") {
            const { limsJobs } = jobUpdate.parse(req.body);
            check(
              q.current && q.status === "ACCEPTED",
              "Only the current accepted quotation can receive job references here.",
            );
            const updated = await tx.quotation.update({
              where: { id: key },
              data: { limsJobs, version: { increment: 1 } },
              include,
            });
            await log(tx, actor, updated, "LIMS_UPDATE");
            return updated;
          }
          if (op === "pdf") {
            const file = await documentFor(tx, actor, q, false);
            return { version: file.version, name: quotationName(q) };
          }
          if (op === "attachments") {
            const { uploads } = attach.parse(req.body);
            check(
              q.current &&
                ["SENT", "UNDER_REVIEW", "ACCEPTED"].includes(status(q)),
              "Attach evidence to a current issued or accepted quotation.",
            );
            await tx.quotation.update({
              where: { id: key },
              data: { version: { increment: 1 } },
            });
            return addEvidence(
              tx,
              actor,
              { ...q, version: q.version + 1 },
              uploads,
              production,
            );
          }
          if (op === "action") {
            const input = action.parse(req.body);
            const next = await transition(tx, actor, q, input);
            return input.uploads?.length
              ? addEvidence(tx, actor, next, input.uploads, production)
              : next;
          }
          const fields = { ...req.body };
          delete fields.version;
          const input = draft.parse(fields);
          return save(tx, actor, input, q);
        },
        { timeout: 20000 },
      );
      if ("name" in result)
        res.json({
          data: result,
        });
      else res.json({ data: present(result) });
    });
  }
  return router;
}
