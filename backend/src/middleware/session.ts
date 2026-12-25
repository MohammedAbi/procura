import { randomBytes } from "node:crypto";
import type { RequestHandler } from "express";
import type { Database } from "../lib/db.js";
import { identity, unauthorized } from "../modules/auth/service.js";
import { ApiError } from "./errors.js";

declare module "express-session" {
  interface SessionData {
    csrf?: string;
    account?: { id: number; version: number; issued: number };
  }
}
export function token() {
  return randomBytes(32).toString("hex");
}
export const csrf: RequestHandler = (req, _res, next) => {
  if (
    !["GET", "HEAD", "OPTIONS"].includes(req.method) &&
    (!req.session.csrf || req.get("X-CSRF-Token") !== req.session.csrf)
  ) {
    throw new ApiError(403, "CSRF_FAILED", "Request verification failed.");
  }
  next();
};
export function requireAccount(
  db: Database,
  permission?: string,
): RequestHandler {
  return async (req, res, next) => {
    const account = req.session.account;
    if (!account || Date.now() - account.issued >= 8 * 60 * 60 * 1000)
      throw unauthorized();
    const user = await identity(
      db,
      account.id,
      account.version,
      req.app.locals.generalApprovers,
    );
    if (permission && !user.permissions.includes(permission))
      throw new ApiError(403, "FORBIDDEN", "Permission denied.");
    res.locals.user = user;
    next();
  };
}
