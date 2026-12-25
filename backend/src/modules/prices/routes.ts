import { Router, json } from "express";
import { requireAccount } from "../../middleware/session.js";
import type { Database } from "../../lib/db.js";
import { create, revise, status, filters, id } from "./schemas.js";
import { save, list } from "./service.js";
export function priceRoutes(db: Database) {
  const router = Router();
  router.get("/", requireAccount(db), async (req, res) => {
    res.json({ data: await list(db, filters.parse(req.query)) });
  });
  router.use(requireAccount(db, "prices.manage"), json({ limit: "8kb" }));
  router.post("/", async (req, res) => {
    res.status(201).json({
      data: await save(db, res.locals.user.id, {
        data: create.parse(req.body),
      }),
    });
  });
  for (const [path, schema] of [
    ["/:id", revise],
    ["/:id/status", status],
  ] as const) {
    router.post(path, async (req, res) => {
      res.json({
        data: await save(db, res.locals.user.id, {
          id: id.parse(req.params.id),
          data: schema.parse(req.body),
        }),
      });
    });
  }
  return router;
}
