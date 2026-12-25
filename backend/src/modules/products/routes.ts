import { Router, json } from "express";
import { z } from "zod";
import type { Database } from "../../lib/db.js";
import { requireAccount } from "../../middleware/session.js";
import { product, edit, id, status } from "./schemas.js";
import { list, save } from "./service.js";

export function productRoutes(db: Database) {
  const router = Router();
  router.get("/", requireAccount(db), async (req, res) => {
    const { active } = z
      .strictObject({ active: z.enum(["true", "false"]).optional() })
      .parse(req.query);
    res.json({
      data: await list(
        db,
        active === undefined ? undefined : active === "true",
      ),
    });
  });
  router.use(requireAccount(db, "products.manage"), json({ limit: "64kb" }));
  router.post("/", async (req, res) => {
    res.status(201).json({
      data: await save(db, res.locals.user.id, {
        data: product.parse(req.body),
      }),
    });
  });
  for (const [path, schema] of [
    ["/:id", edit],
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
