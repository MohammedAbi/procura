import { Router, json } from "express";
import { z } from "zod";
import type { Prisma } from "../../generated/prisma/client.js";
import type { Database } from "../../lib/db.js";
import { requireAccount } from "../../middleware/session.js";
import { createAccount, updateAccount, saveAccount } from "./service.js";

import { accessRoutes } from "./access.js";
export function userRoutes(db: Database) {
  const router = Router();
  router.use(accessRoutes(db));
  const directory = z.strictObject({
    page: z.coerce.number().int().min(1).max(100000).default(1),
    pageSize: z.coerce.number().int().min(1).max(100).default(25),
    search: z.string().trim().max(120).optional(),
    status: z.enum(["active", "inactive"]).optional(),
  });
  router.get("/", requireAccount(db, "users.read"), async (req, res) => {
    const { page, pageSize, search, status } = directory.parse(req.query);
    const where: Prisma.UserWhereInput = {
      active: status ? status === "active" : undefined,
      OR: search
        ? [
            { username: { contains: search } },
            { displayName: { contains: search } },
            { department: { name: { contains: search } } },
          ]
        : undefined,
    };
    const [total, data] = await db.$transaction([
      db.user.count({ where }),
      db.user.findMany({
        where,
        select: {
          id: true,
          version: true,
          username: true,
          displayName: true,
          departmentId: true,
          active: true,
          department: { select: { name: true, active: true } },
          ...(res.locals.user.permissions.includes("roles.read")
            ? {
                approvalLimitNok: true,
                grants: { select: { permission: { select: { code: true } } } },
                roles: {
                  select: {
                    role: {
                      select: {
                        name: true,
                        permissions: {
                          select: { permission: { select: { code: true } } },
                        },
                      },
                    },
                  },
                },
              }
            : {}),
        },
        orderBy: { username: "asc" },
        take: pageSize,
        skip: (page - 1) * pageSize,
      }),
    ]);
    res.json({ data, meta: { page, pageSize, total } });
  });

  const manage = requireAccount(db, "users.manage");
  const parse = json({ limit: "4kb" });
  router.post("/", manage, parse, async (req, res) => {
    const input = createAccount.parse(req.body);
    res
      .status(201)
      .json({ data: await saveAccount(db, res.locals.user, input) });
  });
  router.post("/:id", manage, parse, async (req, res) => {
    const id = z.coerce
      .number()
      .int()
      .positive()
      .max(2147483647)
      .parse(req.params.id);
    res.json({
      data: await saveAccount(db, res.locals.user, {
        ...updateAccount.parse(req.body),
        id,
      }),
    });
  });
  return router;
}
