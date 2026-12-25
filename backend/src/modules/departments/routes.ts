import { Router, json } from "express";
import { z } from "zod";
import type { Database } from "../../lib/db.js";
import { requireAccount } from "../../middleware/session.js";
import { changes, id } from "./schemas.js";
import { list, save } from "./service.js";
export function departmentRoutes(db: Database) {
  const router = Router();
  router.get("/departments", requireAccount(db), async (req, res) => {
    z.strictObject({}).parse(req.query);
    res.json({ data: await list(db) });
  });
  for (const [path, kind] of [
    ["/departments", "department"],
    ["/departments/:id", "editDepartment"],
    ["/departments/:id/status", "departmentStatus"],
    ["/cost-centres", "centre"],
    ["/cost-centres/:id", "editCentre"],
    ["/cost-centres/:id/status", "centreStatus"],
  ] as const) {
    router.post(
      path,
      requireAccount(db, "departments.manage"),
      json({ limit: "8kb" }),
      async (req, res) => {
        const change = changes.parse({
          kind,
          data: req.body,
          ...("id" in req.params ? { id: id.parse(req.params.id) } : {}),
        });
        const data = await save(db, res.locals.user.id, change);
        res.status("id" in change ? 200 : 201).json({ data });
      },
    );
  }
  return router;
}
