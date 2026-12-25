import { Router, json } from "express";
import type { Database } from "../../lib/db.js";
import { requireAccount } from "../../middleware/session.js";
import { id } from "../suppliers/schemas.js";
import { changes, customerFields, editors, present, save } from "./service.js";
export function customerRoutes(db: Database) {
  const router = Router();
  router.use(requireAccount(db, "customers.manage"), json({ limit: "128kb" }));
  router.get("/", async (_req, res) => {
    const rows = await db.customer.findMany({
      include: editors,
      orderBy: { id: "asc" },
    });
    res.json({ data: rows.map(present) });
  });
  router.post("/", async (req, res) => {
    const data = await save(db, res.locals.user.id, {
      data: customerFields.parse(req.body),
    });
    res.status(201).json({ data });
  });
  router.post("/:id", async (req, res) => {
    const data = await save(db, res.locals.user.id, {
      id: id.parse(req.params.id),
      data: changes.parse(req.body),
    });
    res.json({ data });
  });
  return router;
}
