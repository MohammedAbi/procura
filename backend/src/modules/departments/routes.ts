import { ApiError } from "../../middleware/errors.js";
import { generalReviewers, coverage, policy, assign } from "./approvals.js";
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
  router.get(
    "/approval-policies",
    requireAccount(db, "departments.manage"),
    async (_, res) => {
      const names = res.locals.user.generalApprovers;
      res.json({
        data: names.length
          ? {
              general: true,
              users: await generalReviewers(db, names),
              departments: [],
            }
          : await coverage(db),
      });
    },
  );
  router.post(
    "/approval-policies/:id",
    requireAccount(db, "departments.manage"),
    json({ limit: "4kb" }),
    async (req, res) => {
      if (res.locals.user.generalApprovers.length)
        throw new ApiError(
          409,
          "GENERAL_APPROVAL",
          "Company-wide approval is enabled.",
        );
      const data = await db.$transaction((tx) =>
        assign(
          tx,
          id.parse(req.params.id),
          res.locals.user.id,
          policy.parse(req.body),
        ),
      );
      res.json({ data });
    },
  );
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
