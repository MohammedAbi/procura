import { approvalLimit } from "../departments/limits.js";
import { checkRouting } from "../departments/companyApproval.js";
import { Router, json } from "express";
import { rateLimit } from "express-rate-limit";
import { z } from "zod";
import { Prisma, RoleName } from "../../generated/prisma/client.js";
import type { Database } from "../../lib/db.js";
import { requireAccount } from "../../middleware/session.js";
import { ApiError } from "../../middleware/errors.js";
import { checkPassword } from "../auth/recovery.js";
import { approvalDepartments } from "../departments/approvals.js";
import { protectPending } from "./service.js";

// Approval, account administration and broad order access require their named roles.
const optional = [
  "customers.manage",
  "quotations.manage",
  "shipments.manage",
  "receipts.create",
  "receipts.reverse",
  "suppliers.manage",
  "rates.manage",
] as const;
const input = z.strictObject({
  version: z.int().positive(),
  roles: z
    .array(z.enum(RoleName))
    .min(1)
    .max(6)
    .refine((r) => r.includes("EMPLOYEE") && new Set(r).size === r.length),
  grants: z
    .array(z.enum(optional))
    .max(optional.length)
    .refine((g) => new Set(g).size === g.length),
  approvalLimitNok: approvalLimit.optional(),
  currentPassword: z.string().min(1).max(256),
});
function stale(): never {
  throw new ApiError(
    409,
    "STALE",
    "Account changed or unavailable. Refresh and reopen the account.",
  );
}
export function accessRoutes(db: Database) {
  const router = Router();
  router.get("/roles", requireAccount(db, "roles.read"), async (req, res) => {
    const { userId } = z
      .strictObject({
        userId: z.coerce.number().int().positive().max(2147483647),
      })
      .parse(req.query);
    const user = await db.user.findUnique({
      where: { id: userId },
      select: {
        id: true,
        version: true,
        username: true,
        department: { select: { id: true } },
      },
    });
    if (!user) stale();
    const names: string[] = res.locals.user.generalApprovers;
    const scope = names.length
      ? names.includes(user.username)
        ? ["All departments"]
        : []
      : (await approvalDepartments(db, user)).map((d) => d.name);
    const roles = await db.role.findMany({
      select: {
        name: true,
        permissions: { select: { permission: { select: { code: true } } } },
      },
      orderBy: { id: "asc" },
    });
    const grants = await db.permission.findMany({
      where: { code: { in: [...optional] } },
      select: { code: true },
      orderBy: { code: "asc" },
    });
    res.json({
      data: {
        scope,
        version: user.version,
        roles: roles.map((r) => ({
          name: r.name,
          permissions: r.permissions.map((p) => p.permission.code).sort(),
        })),
        grants: grants.map((g) => g.code),
      },
    });
  });
  router.post(
    "/:id/access",
    requireAccount(db, "roles.manage"),
    rateLimit({
      windowMs: 900000,
      limit: 10,
      skipSuccessfulRequests: true,
      legacyHeaders: false,
      standardHeaders: true,
      message: {
        error: { code: "ACCESS_LIMIT", message: "Please try again later." },
      },
    }),
    json({ limit: "4kb" }),
    async (req, res) => {
      const id = z.coerce
        .number()
        .int()
        .positive()
        .max(2147483647)
        .parse(req.params.id);
      const { version, roles, grants, currentPassword, approvalLimitNok } =
        input.parse(req.body);
      const actor = res.locals.user;
      if (actor.id === id)
        throw new ApiError(
          403,
          "SELF",
          "Another administrator must change your access.",
        );
      const admin = await checkPassword(
        db,
        req.session.account!,
        currentPassword,
      );
      try {
        await db.$transaction(
          async (tx) => {
            const authorized = await tx.user.findFirst({
              where: {
                id: admin.id,
                sessionVersion: admin.sessionVersion,
                active: true,
                department: { active: true },
                roles: {
                  some: {
                    role: {
                      permissions: {
                        some: { permission: { code: "roles.manage" } },
                      },
                    },
                  },
                },
              },
              select: { id: true },
            });
            if (!authorized)
              throw new ApiError(
                403,
                "FORBIDDEN",
                "Access management permission required.",
              );
            const user = await tx.user.findUnique({
              where: { id },
              select: {
                id: true,
                version: true,
                username: true,
                displayName: true,
                approvalLimitNok: true,
                active: true,
                departmentId: true,
                roles: { select: { role: { select: { name: true } } } },
                grants: { select: { permission: { select: { code: true } } } },
              },
            });
            if (!user || user.version !== version) stale();
            const selected = await tx.role.findMany({
              where: { name: { in: roles } },
              select: {
                id: true,
                permissions: {
                  select: { permission: { select: { code: true } } },
                },
              },
            });
            const extra = await tx.permission.findMany({
              where: { code: { in: grants } },
              select: { id: true },
            });
            const inherited = new Set(
              selected.flatMap((r) =>
                r.permissions.map((p) => p.permission.code),
              ),
            );
            if (
              selected.length !== roles.length ||
              extra.length !== grants.length ||
              grants.some((g) => inherited.has(g))
            )
              throw new ApiError(
                422,
                "ACCESS",
                "Choose only additional permissions outside the selected roles.",
              );
            if (approvalLimitNok !== undefined && !roles.includes("APPROVER"))
              throw new ApiError(
                422,
                "LIMIT",
                "Only an Approver can have a limit edited.",
              );
            const limit =
              approvalLimitNok === undefined
                ? user.approvalLimitNok
                : approvalLimitNok;
            const previous = {
              approvalLimitNok: user.approvalLimitNok?.toFixed(2) ?? null,
              roles: user.roles.map((r) => r.role.name).sort(),
              grants: user.grants.map((g) => g.permission.code).sort(),
            };
            const current = {
              approvalLimitNok: limit?.toFixed(2) ?? null,
              roles: roles.sort(),
              grants: grants.sort(),
            };
            if (JSON.stringify(previous) === JSON.stringify(current)) return;
            const removed = !roles.includes("APPROVER");
            const lowered =
              limit &&
              (!user.approvalLimitNok || limit.lt(user.approvalLimitNok));
            if (
              user.active &&
              previous.roles.includes("APPROVER") &&
              (removed || lowered)
            ) {
              await checkRouting(tx, actor.generalApprovers);
              await protectPending(
                tx,
                user,
                actor.generalApprovers,
                true,
                removed ? undefined : (limit ?? undefined),
              );
            }
            await tx.user.update({
              where: { id, version },
              data: {
                approvalLimitNok: limit,
                version: { increment: 1 },
                sessionVersion: { increment: 1 },
                recoveryDigest: null,
                recoveryExpires: null,
                roles: {
                  deleteMany: {},
                  create: selected.map((r) => ({ roleId: r.id })),
                },
                grants: {
                  deleteMany: {},
                  create: extra.map((p) => ({ permissionId: p.id })),
                },
              },
            });
            await tx.auditLog.create({
              data: {
                actorId: actor.id,
                action: "USER_ACCESS_CHANGED",
                detail: { username: user.username, previous, current },
              },
            });
          },
          { isolationLevel: Prisma.TransactionIsolationLevel.Serializable },
        );
      } catch (e) {
        if (
          e instanceof Prisma.PrismaClientKnownRequestError &&
          ["P2025", "P2034"].includes(e.code)
        )
          stale();
        throw e;
      }
      res.status(204).end();
    },
  );
  return router;
}
