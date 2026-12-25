import { changeFiles } from "./supportingFiles.js";
import { pdfDisposition } from "../../lib/pdfName.js";
import { previewEmail } from "./email.js";
import { generatePdf } from "./documents.js";
import { customerNumber } from "../customers/service.js";
import { present } from "../suppliers/service.js";
import { saveFormOrder } from "./save.js";
import { Router, json, type Response } from "express";
import { z } from "zod";
import { requireAccount } from "../../middleware/session.js";
import type { Database } from "../../lib/db.js";
import {
  readAccess,
  fileMetadata,
  allow,
  conflict,
  load,
  missing,
  type Actor,
} from "./model.js";
import { createOrder, copyOrder, editLine, editOrder } from "./drafts.js";
import { detail, list, mutate, transaction } from "./repository.js";
import { items, transition } from "./workflow.js";
import { receive, reverse } from "./receiving.js";
import * as schema from "./schemas.js";

function account(res: Response): Actor {
  return res.locals.user;
}
export function purchaseRoutes(db: Database, production: boolean) {
  const router = Router();
  const root = "/purchase-orders";
  const path = root + "/:id";
  router.use(
    [root, "/receipts"],
    requireAccount(db),
    (req, res, next) => {
      const limit =
        req.method === "POST" &&
        (req.path === "/save" || req.path.endsWith("/supporting-files"))
          ? "8mb"
          : "512kb";
      json({ limit })(req, res, next);
    },
    (req, _res, next) => {
      if (req.method !== "GET") z.strictObject({}).parse(req.query);
      next();
    },
  );
  router.param("id", (_req, res, next, value) => {
    res.locals.id = schema.param.parse(value);
    next();
  });
  router.get(root, async (req, res) => {
    res.json(await list(db, account(res), schema.filters.parse(req.query)));
  });
  router.get(root + "/lookups", async (req, res) => {
    z.strictObject({}).parse(req.query);
    allow(account(res).permissions.includes("orders.create"));
    const [customerQuotations, customers, suppliers, departments] =
      await Promise.all([
        db.quotation.findMany({
          where: {
            current: true,
            status: "ACCEPTED",
            customer: { active: true },
          },
          select: {
            id: true,
            customerId: true,
            number: true,
            revision: true,
            reference: true,
          },
          orderBy: { number: "asc" },
        }),
        db.customer.findMany({
          where: { active: true },
          select: { id: true, name: true },
          orderBy: { name: "asc" },
        }),
        db.supplier.findMany({
          where: { active: true },
          orderBy: { name: "asc" },
        }),
        db.department.findMany({
          orderBy: { name: "asc" },
          select: {
            id: true,
            name: true,
            costCentres: {
              where: { active: true },
              orderBy: { code: "asc" },
              select: { code: true, name: true },
            },
          },
          where: {
            active: true,
            ...(account(res).permissions.includes("orders.manage")
              ? {}
              : { id: account(res).department.id }),
          },
        }),
      ]);
    res.json({
      data: {
        suppliers: suppliers.map((row) => {
          const {
            id,
            number,
            name,
            organization,
            currency,
            email,
            contacts,
            addresses,
            deliveryDays,
            approvalStatus,
          } = present(row);
          return {
            address: row.address,
            postalCode: row.postalCode,
            city: row.city,
            id,
            number,
            name,
            organization,
            currency,
            email,
            contacts,
            addresses,
            deliveryDays,
            approvalStatus,
          };
        }),
        customerQuotations,
        customers: customers.map((c) => ({
          ...c,
          number: customerNumber(c.id),
        })),
        departments,
      },
    });
  });
  router.post(path + "/send-email", async (req, res) => {
    res.json({
      data: await previewEmail(db, account(res), res.locals.id, req.body),
    });
  });
  router.post(path + "/pdfs", async (req, res) => {
    const { version } = z.strictObject({ version: schema.id }).parse(req.body);
    res.json({
      data: await generatePdf(db, account(res), res.locals.id, version),
    });
  });
  router.get(path + "/pdfs/:fileId", async (req, res) => {
    const { download } = z
      .strictObject({ download: z.literal("1").optional() })
      .parse(req.query);
    const file = await db.purchaseOrderPdf.findFirst({
      where: {
        id: z.uuid().parse(req.params.fileId),
        orderId: res.locals.id,
        order: readAccess(account(res)),
      },
      select: { name: true, content: true },
    });
    if (!file) missing();
    res
      .type("application/pdf")
      .set("Content-Disposition", pdfDisposition(file.name, !!download))
      .send(Buffer.from(file.content));
  });
  router.post(path + "/supporting-files", async (req, res) => {
    await changeFiles(db, account(res), res.locals.id, req.body, production);
    res.json({ data: true });
  });
  router.get(path + "/supporting-files/:fileId", async (req, res) => {
    const file = await db.orderFile.findFirst({
      where: {
        id: z.uuid().parse(req.params.fileId),
        orderId: res.locals.id,
        deletedAt: null,
        order: readAccess(account(res)),
      },
      select: { content: true, name: true },
    });
    if (!file) missing();
    res
      .type("application/pdf")
      .set(
        "Content-Disposition",
        pdfDisposition(file.name, req.query.download === "1"),
      )
      .send(Buffer.from(file.content));
  });
  router.get(path + "/attachments", async (req, res) => {
    z.strictObject({}).parse(req.query);
    const order = await db.purchaseOrder.findFirst({
      where: { id: res.locals.id, ...readAccess(account(res)) },
      select: {
        quotationFiles: { select: fileMetadata, orderBy: { createdAt: "asc" } },
      },
    });
    if (!order) missing();
    res.json({ data: order.quotationFiles });
  });
  router.get(path + "/attachments/:fileId", async (req, res) => {
    const { download } = z
      .strictObject({ download: z.literal("1").optional() })
      .parse(req.query);
    const file = await db.supplierQuotationFile.findFirst({
      where: {
        id: z.uuid().parse(req.params.fileId),
        orderId: res.locals.id,
        order: readAccess(account(res)),
      },
      select: { name: true, content: true },
    });
    if (!file) missing();
    res.type("application/pdf");
    res.set(
      "Content-Disposition",
      (download ? "attachment" : "inline") +
        "; filename=quotation.pdf; filename*=UTF-8''" +
        encodeURIComponent(file.name).replace(
          /['()*]/g,
          (c) => "%" + c.charCodeAt(0).toString(16),
        ),
    );
    res.send(Buffer.from(file.content));
  });
  router.get(path, async (req, res) => {
    z.strictObject({}).parse(req.query);
    res.json({ data: await detail(db, account(res), res.locals.id) });
  });
  router.post(root + "/save", async (req, res) => {
    const form = schema.saveForm.parse(req.body);
    res
      .status(form.id ? 200 : 201)
      .json({ data: await saveFormOrder(db, account(res), form, production) });
  });
  router.post(root, async (req, res) => {
    const { lines, requestId, ...data } = schema.create.parse(req.body);
    res.status(201).json({
      data: await transaction(db, (tx) =>
        createOrder(tx, account(res), data, lines, requestId),
      ),
    });
  });
  router.post(path + "/copy", async (req, res) => {
    const { requestId, version } = schema.copy.parse(req.body);
    const actor = account(res);
    const data = await transaction(db, async (tx) => {
      const source = await load(tx, actor, res.locals.id);
      if (source.version !== version) conflict();
      return copyOrder(tx, actor, source, requestId);
    });
    res.status(201).json({ data });
  });
  router.patch(path, async (req, res) => {
    const { version, ...data } = schema.draft
      .extend({ version: schema.id })
      .parse(req.body);
    const actor = account(res);
    res.json({
      data: await mutate(db, actor, res.locals.id, version, "EDIT", (tx, o) =>
        editOrder(tx, actor, o, data),
      ),
    });
  });
  router.post(path + "/lines", async (req, res) => {
    const { version, ...data } = schema.line
      .extend({ version: schema.id })
      .parse(req.body);
    const actor = account(res);
    res.status(201).json({
      data: await mutate(
        db,
        actor,
        res.locals.id,
        version,
        "ADD_LINE",
        (tx, o) => editLine(tx, actor, o, undefined, data),
      ),
    });
  });
  router.patch(path + "/lines/:lineId", async (req, res) => {
    const lineId = schema.param.parse(req.params.lineId);
    const { version, ...data } = schema.line
      .partial()
      .extend({ version: schema.id })
      .parse(req.body);
    const actor = account(res);
    res.json({
      data: await mutate(
        db,
        actor,
        res.locals.id,
        version,
        "EDIT_LINE",
        (tx, o) => editLine(tx, actor, o, lineId, data),
      ),
    });
  });
  router.delete(path + "/lines/:lineId", async (req, res) => {
    const lineId = schema.param.parse(req.params.lineId);
    const { version } = schema.version.parse(req.body);
    const actor = account(res);
    res.json({
      data: await mutate(
        db,
        actor,
        res.locals.id,
        version,
        "DELETE_LINE",
        (tx, o) => editLine(tx, actor, o, lineId, undefined),
      ),
    });
  });
  for (const action of [
    "submit",
    "approve",
    "return",
    "cancel",
    "reactivate",
  ] as const) {
    router.post(path + "/" + action, async (req, res) => {
      const { version, reason } = schema.version
        .extend({
          reason:
            action === "cancel" || action === "return"
              ? schema.reason
              : z.never().optional(),
        })
        .parse(req.body);
      const actor = account(res);
      res.json({
        data: await mutate(
          db,
          actor,
          res.locals.id,
          version,
          action.toUpperCase(),
          (tx, o) => transition(tx, actor, o, action, reason),
        ),
      });
    });
  }
  for (const action of ["comment", "cancel"] as const) {
    router.post(path + "/lines/" + action, async (req, res) => {
      const { version, lineIds, message } = schema.version
        .extend({ lineIds: schema.ids, message: schema.reason })
        .parse(req.body);
      const actor = account(res);
      res.json({
        data: await mutate(
          db,
          actor,
          res.locals.id,
          version,
          action.toUpperCase() + "_LINES",
          (tx, o) => items(tx, actor, o, lineIds, message, action === "cancel"),
        ),
      });
    });
  }
  router.get(path + "/receipts", async (req, res) => {
    z.strictObject({}).parse(req.query);
    const order = await detail(db, account(res), res.locals.id);
    res.json({
      data: order.lines.flatMap((l) => l.receipts),
      meta: { version: order.version },
    });
  });
  for (const action of ["receipts", "receive-all"] as const) {
    router.post(path + "/" + action, async (req, res) => {
      const data = (
        action === "receipts" ? schema.partial : schema.receipt
      ).parse(req.body);
      const actor = account(res);
      res.json({
        data: await mutate(
          db,
          actor,
          res.locals.id,
          data.version,
          "RECEIVE",
          (tx, o) => receive(tx, actor, o, data),
        ),
      });
    });
  }
  router.post(path + "/receipts/reverse", async (req, res) => {
    const { version, items, reason } = schema.batch.parse(req.body);
    const actor = account(res);
    res.json({
      data: await mutate(
        db,
        actor,
        res.locals.id,
        version,
        "REVERSE",
        (tx, o) => reverse(tx, actor, o, items, reason),
      ),
    });
  });
  router.post("/receipts/:id/reverse", async (req, res) => {
    const { version, quantity, reason } = schema.reversal.parse(req.body);
    const actor = account(res);
    allow(actor.permissions.includes("receipts.reverse"));
    const receipt =
      (await db.purchaseOrderReceipt.findUnique({
        where: { id: res.locals.id },
        select: { line: { select: { orderId: true } } },
      })) ?? missing();
    res.json({
      data: await mutate(
        db,
        actor,
        receipt.line.orderId,
        version,
        "REVERSE",
        (tx, o) =>
          reverse(
            tx,
            actor,
            o,
            [{ receiptId: res.locals.id, quantity }],
            reason,
          ),
      ),
    });
  });
  return router;
}
