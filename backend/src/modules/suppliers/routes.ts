import { ApiError } from "../../middleware/errors.js";
import { Router, json } from "express";
import { z } from "zod";
import { requireAccount } from "../../middleware/session.js";
import type { Database } from "../../lib/db.js";
import { editor, present, save } from "./service.js";
import { fields, id, edit, status, decision } from "./schemas.js";
export function supplierRoutes(db: Database) {
  const router = Router();
  router.get("/", requireAccount(db), async (req, res) => {
    z.strictObject({}).parse(req.query);
    const rows = await db.supplier.findMany({
      include: editor,
      orderBy: { id: "asc" },
    });
    res.json({ data: rows.map(present) });
  });
  router.get("/:id", requireAccount(db), async (req, res) => {
    z.strictObject({}).parse(req.query);
    const supplier = await db.supplier.findUnique({
      where: { id: id.parse(req.params.id) },
      include: editor,
    });
    if (!supplier) throw new ApiError(404, "NOT_FOUND", "Supplier not found.");
    res.json({ data: present(supplier) });
  });
  router.use(requireAccount(db, "suppliers.manage"), json({ limit: "128kb" }));
  router.post("/", async (req, res) => {
    const data = await save(db, res.locals.user.id, {
      data: fields.parse(req.body),
    });
    res.status(201).json({ data });
  });
  for (const [path, schema] of [
    ["/:id", edit],
    ["/:id/status", status],
    ["/:id/approval", decision],
  ] as const) {
    router.post(path, async (req, res) => {
      const data = await save(db, res.locals.user.id, {
        id: id.parse(req.params.id),
        data: schema.parse(req.body),
      });
      res.json({ data });
    });
  }
  return router;
}
