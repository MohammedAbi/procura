import { createHash, randomBytes } from "node:crypto";
import { verify } from "@node-rs/argon2";
import { Router } from "express";
import { rateLimit } from "express-rate-limit";
import { z } from "zod";
import type { Database } from "../../lib/db.js";
import { ApiError } from "../../middleware/errors.js";
import { requireAccount } from "../../middleware/session.js";
import { hashPassword, newPassword as password } from "./password.js";

const currentPassword = z.string().min(1).max(256);
const change = z.strictObject({ currentPassword, password });
const issue = z.strictObject({
  id: z.int().positive().max(2147483647),
  version: z.int().positive(),
  currentPassword,
});
const redeem = z.strictObject({
  code: z
    .string()
    .trim()
    .regex(/^[A-Za-z0-9_-]{32}$/),
  password,
});
const digest = (code: string) => createHash("sha256").update(code).digest();
const enabled = { active: true, department: { active: true } };
const invalid = () =>
  new ApiError(422, "INVALID_CODE", "Invalid or expired recovery code.");
const stale = () =>
  new ApiError(
    409,
    "STALE",
    "Account unavailable or changed. Refresh and try again.",
  );
export async function checkPassword(
  db: Database,
  session: { id: number; version: number },
  value: string,
) {
  const user = await db.user.findFirst({
    where: { id: session.id, sessionVersion: session.version, ...enabled },
    select: {
      passwordHash: true,
      id: true,
      sessionVersion: true,
      username: true,
    },
  });
  if (!user || !(await verify(user.passwordHash, value)))
    throw new ApiError(422, "PASSWORD", "Current password is incorrect.");
  return user;
}
export function passwordRoutes(db: Database) {
  const router = Router();
  const limit = rateLimit({
    windowMs: 15 * 60 * 1000,
    limit: 10,
    skipSuccessfulRequests: true,
    legacyHeaders: false,
    standardHeaders: true,
    message: {
      error: { code: "PASSWORD_LIMIT", message: "Please try again later." },
    },
  });
  async function replace(
    user: { id: number; sessionVersion: number; username: string },
    value: string,
    recovery?: ReturnType<typeof digest>,
  ) {
    const passwordHash = await hashPassword(value);
    await db.$transaction(async (tx) => {
      const result = await tx.user.updateMany({
        where: {
          id: user.id,
          sessionVersion: user.sessionVersion,
          ...enabled,
          ...(recovery
            ? { recoveryDigest: recovery, recoveryExpires: { gt: new Date() } }
            : {}),
        },
        data: {
          passwordHash,
          recoveryDigest: null,
          recoveryExpires: null,

          sessionVersion: { increment: 1 },
        },
      });
      if (!result.count) throw recovery ? invalid() : stale();
      await tx.auditLog.create({
        data: {
          actorId: user.id,
          action: recovery
            ? "USER_PASSWORD_RECOVERED"
            : "USER_PASSWORD_CHANGED",
          detail: { username: user.username },
        },
      });
    });
  }
  router.post(
    "/change-password",
    requireAccount(db),
    limit,
    async (req, res) => {
      const input = change.parse(req.body);
      const user = await checkPassword(
        db,
        req.session.account!,
        input.currentPassword,
      );
      if (input.password === input.currentPassword)
        throw new ApiError(422, "PASSWORD", "Choose a different password.");
      await replace(user, input.password);
      res.status(204).end();
    },
  );
  router.post(
    "/reset-password",
    requireAccount(db, "users.manage"),
    limit,
    async (req, res) => {
      const input = issue.parse(req.body);
      const admin = await checkPassword(
        db,
        req.session.account!,
        input.currentPassword,
      );
      if (admin.id === input.id)
        throw new ApiError(
          403,
          "SELF",
          "Use Change Password for your own account.",
        );
      const code = randomBytes(24).toString("base64url");
      // Disable the old credential immediately. The recovery code never works as a login password.
      const passwordHash = await hashPassword(randomBytes(32).toString("hex"));
      const expires = new Date(Date.now() + 15 * 60 * 1000);
      await db.$transaction(async (tx) => {
        const authorized = await tx.user.findFirst({
          where: {
            id: admin.id,
            sessionVersion: admin.sessionVersion,
            ...enabled,
            roles: {
              some: {
                role: {
                  permissions: {
                    some: { permission: { code: "users.manage" } },
                  },
                },
              },
            },
          },
          select: { id: true },
        });
        if (!authorized) throw stale();
        const result = await tx.user.updateMany({
          where: { id: input.id, version: input.version, ...enabled },
          data: {
            passwordHash,
            recoveryDigest: digest(code),
            recoveryExpires: expires,
            version: { increment: 1 },
            sessionVersion: { increment: 1 },
          },
        });
        if (!result.count) throw stale();
        const { username } = await tx.user.findUniqueOrThrow({
          where: { id: input.id },
          select: { username: true },
        });
        await tx.auditLog.create({
          data: {
            actorId: admin.id,
            action: "USER_PASSWORD_RESET",
            detail: { username },
          },
        });
      });
      res.json({ data: { code, expires } });
    },
  );
  router.post("/recover", limit, async (req, res) => {
    const input = redeem.parse(req.body);
    const recovery = digest(input.code);
    const user = await db.user.findFirst({
      where: {
        recoveryDigest: recovery,
        recoveryExpires: { gt: new Date() },
        ...enabled,
      },
      select: { id: true, username: true, sessionVersion: true },
    });
    if (!user || input.password === input.code) throw invalid();
    await replace(user, input.password, recovery);
    res.status(204).end();
  });
  return router;
}
