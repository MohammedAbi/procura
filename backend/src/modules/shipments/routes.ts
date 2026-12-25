import { company } from "../settings/schemas.js";
import { Router, json } from "express";
import { z } from "zod";
import { Prisma } from "../../generated/prisma/client.js";
import { requireAccount } from "../../middleware/session.js";
import { ApiError } from "../../middleware/errors.js";
import type { Database } from "../../lib/db.js";
import { pdfDisposition } from "../../lib/pdfName.js";
import {
  action,
  check,
  create,
  id,
  date,
  today,
  totalKg,
  present,
  query,
} from "./model.js";
import {
  audit,
  availableOrders,
  changeShipment,
  createShipment,
  get,
  scope,
} from "./service.js";
import { external, render } from "./pdf.js";

const recipient = {
  id: true,
  name: true,
  address: true,
  postalCode: true,
  city: true,
  country: true,
  telephone: true,
  email: true,
  contacts: true,
} as const;
async function positioned(db: Database, row: Parameters<typeof present>[0]) {
  const before = await db.shipment.count({
    where: {
      status: row.status,
      creatorId: row.status === "DRAFT" ? row.creatorId : undefined,
      id: { lt: row.id },
    },
  });
  return { ...present(row), page: Math.floor(before / 25) + 1 };
}
export function shipmentRoutes(db: Database, production: boolean) {
  const router = Router();
  router.use(requireAccount(db, "shipments.manage"), json({ limit: "8mb" }));
  router.get("/lookups", async (_req, res) => {
    const [customers, suppliers, departments, orders] = await Promise.all([
      db.customer.findMany({
        where: { active: true },
        select: recipient,
        orderBy: { name: "asc" },
      }),
      db.supplier.findMany({
        where: { active: true },
        select: recipient,
        orderBy: { name: "asc" },
      }),
      db.department.findMany({
        where: { active: true },
        select: { id: true, name: true },
        orderBy: { name: "asc" },
      }),
      db.purchaseOrder.findMany({
        where: availableOrders(res.locals.user),
        select: { id: true, orderNumber: true, supplierId: true },
        orderBy: { sequence: "asc" },
      }),
    ]);
    res.json({ data: { customers, suppliers, departments, orders } });
  });
  router.get("/", async (req, res) => {
    const { status, search, page } = query.parse(req.query);
    const contains = { contains: search };
    const where: Prisma.ShipmentWhereInput = {
      status,
      creatorId: status === "DRAFT" ? res.locals.user.id : undefined,
      OR: search
        ? [
            { number: contains },
            { purpose: contains },
            { company: contains },
            { contact: contains },
            { description: contains },
            { country: contains },
            { carrier: contains },
            { tracking: contains },
            { lims: contains },
            { order: { orderNumber: contains } },
            {
              packages: {
                some: {
                  OR: [
                    { description: contains },
                    { sampleId: contains },
                    { reference: contains },
                  ],
                },
              },
            },
          ]
        : undefined,
    };
    const [count, rows] = await db.$transaction([
      db.shipment.count({ where }),
      db.shipment.findMany({
        where,
        select: {
          id: true,
          version: true,
          number: true,
          status: true,
          company: true,
          contact: true,
          country: true,
          description: true,
          carrier: true,
          tracking: true,
          shippingDate: true,
          expected: true,
          creator: { select: { username: true } },
          packages: { select: { unit: true, weight: true } },
        },
        orderBy: { id: "asc" },
        take: 25,
        skip: (page - 1) * 25,
      }),
    ]);
    const day = today();
    res.json({
      data: {
        count,
        rows: rows.map(({ packages, shippingDate, expected, ...row }) => ({
          ...row,
          shippingDate: date(shippingDate),
          expected: date(expected),
          overdue:
            row.status === "SHIPPED" && !!expected && date(expected) < day,
          packageCount: packages.length,
          totalKg: totalKg(packages),
        })),
      },
    });
  });
  router.get("/:id", async (req, res) => {
    const row = await get(
      db,
      res.locals.user.id,
      id.parse(Number(req.params.id)),
    );
    res.json({ data: present(row) });
  });
  router.post("/", async (req, res) => {
    const input = create.parse(req.body);
    try {
      const row = await db.$transaction((tx) =>
        createShipment(tx, res.locals.user, input),
      );
      res.status(201).json({ data: await positioned(db, row) });
    } catch (e) {
      if (
        e instanceof Prisma.PrismaClientKnownRequestError &&
        e.code === "P2002"
      )
        throw new ApiError(
          409,
          "DUPLICATE",
          "Shipment already created. Refresh My New.",
        );
      throw e;
    }
  });
  router.post("/:id/action", async (req, res) => {
    const key = id.parse(Number(req.params.id));
    const input = action.parse(req.body);
    const row = await db.$transaction(
      (tx) => changeShipment(tx, res.locals.user, key, input, production),
      { timeout: 20000 },
    );
    res.json({ data: await positioned(db, row) });
  });
  router.get("/:id/files/:file", async (req, res) => {
    const file = await db.shipmentFile.findFirst({
      where: {
        shipmentId: id.parse(Number(req.params.id)),
        id: z.uuid().parse(req.params.file),
        shipment: scope(res.locals.user.id),
      },
      select: { name: true, content: true },
    });
    if (!file) throw new ApiError(404, "NOT_FOUND", "File not found.");
    res
      .type("application/pdf")
      .set("Content-Disposition", pdfDisposition(file.name, true))
      .send(Buffer.from(file.content));
  });
  router.get("/:id/pdf/:kind/:version", async (req, res) => {
    const kind = z.enum(["labels", "packing-list"]).parse(req.params.kind);
    const row = await get(
      db,
      res.locals.user.id,
      id.parse(Number(req.params.id)),
    );
    const version = id.parse(Number(req.params.version));
    const key = { shipmentId: row.id, version, kind };
    const where = { shipmentId_version_kind: key };
    const archived = await db.shipmentDocument.findUnique({ where });
    const file =
      archived ??
      (await db.$transaction(async (tx) => {
        await tx.$queryRaw`SELECT id FROM Shipment WHERE id=${row.id} FOR UPDATE`;
        const existing = await tx.shipmentDocument.findUnique({ where });
        if (existing) return existing;
        const current = await tx.shipment.findUniqueOrThrow({
          where: { id: row.id },
          select: { version: true },
        });
        check(
          current.version === version && row.version === version,
          "Shipment changed. Refresh and reopen the document.",
        );
        check(
          ["READY", "SHIPPED", "DELIVERED"].includes(row.status),
          "Mark the shipment ready before printing.",
        );
        const config = await tx.applicationSetting.findUniqueOrThrow({
          where: { section: "company" },
        });
        const content = await render(
          external(row),
          kind,
          company.parse(config.value),
        );
        await audit(
          tx,
          res.locals.user.id,
          row,
          kind === "labels" ? "LABELS" : "PACKING_LIST",
          { version },
        );
        return tx.shipmentDocument.create({
          data: {
            ...key,
            generatedById: res.locals.user.id,
            name: row.number + "_" + kind + ".pdf",
            language: row.language,
            content: new Uint8Array(content),
          },
        });
      }));
    res
      .type("application/pdf")
      .set(
        "Content-Disposition",
        pdfDisposition(file.name, req.query.download === "1"),
      )
      .send(Buffer.from(file.content));
  });
  return router;
}
