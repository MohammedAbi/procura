import { purchaseRoutes } from "./modules/purchase-orders/routes.js";
import express from "express";
import helmet from "helmet";
import cors from "cors";
import session from "express-session";
import { rateLimit } from "express-rate-limit";
import { PrismaSessionStore } from "@quixo3/prisma-session-store";
import { z } from "zod";
import type { Config } from "./config/env.js";
import type { Database } from "./lib/db.js";
import { ApiError, errors } from "./middleware/errors.js";
import { csrf, requireAccount } from "./middleware/session.js";
import { authRoutes } from "./modules/auth/routes.js";

export function createApp(config: Config, db: Database) {
  const app = express();
  const secure = config.NODE_ENV === "production";
  const cookie = secure ? "__Host-procura" : "procura.sid";
  const store = new PrismaSessionStore(db, {
    checkPeriod: 300000,
    dbRecordIdIsSessionId: true,
    logger: false,
  });
  app.disable("x-powered-by");
  if (secure) app.set("trust proxy", "loopback");
  app.use(
    helmet(),
    rateLimit({
      limit: 180,
      windowMs: 60000,
      standardHeaders: true,
      legacyHeaders: false,
      message: { error: { code: "RATE_LIMIT", message: "Too many requests." } },
    }),
  );
  app.use((req, res, next) => {
    res.set("Cache-Control", "no-store");
    const origin = req.get("Origin");
    if (
      (origin || !["GET", "HEAD"].includes(req.method)) &&
      origin !== config.FRONTEND_ORIGIN
    )
      throw new ApiError(403, "INVALID_ORIGIN", "Origin not allowed.");
    next();
  });
  app.use(
    cors({
      origin: config.FRONTEND_ORIGIN,
      credentials: true,
      methods: ["GET", "POST", "PATCH", "DELETE"],
      allowedHeaders: ["Content-Type", "X-CSRF-Token"],
    }),
  );
  const api = express.Router();
  app.use("/api/v1", api);
  api.get("/health", (_req, res) => res.json({ data: { status: "ok" } }));
  api.get("/ready", async (_req, res) => {
    try {
      await db.user.count();
      res.json({ data: { status: "ready" } });
    } catch {
      throw new ApiError(503, "UNAVAILABLE", "Database unavailable.");
    }
  });
  api.use(
    session({
      name: cookie,
      store,
      secret: config.SESSION_SECRET,
      resave: false,
      saveUninitialized: false,
      rolling: true,
      cookie: {
        httpOnly: true,
        sameSite: "lax",
        secure,
        path: "/",
        maxAge: 30 * 60 * 1000,
      },
    }),
    csrf,
  );
  api.use(
    "/auth",
    express.json({ limit: "16kb" }),
    authRoutes(db, cookie, secure),
  );
  api.use(purchaseRoutes(db));
  api.get("/users", requireAccount(db, "users.read"), async (req, res) => {
    const { page, pageSize } = z
      .strictObject({
        page: z.coerce.number().int().min(1).max(100000).default(1),
        pageSize: z.coerce.number().int().min(1).max(100).default(25),
      })
      .parse(req.query);
    const data = await db.user.findMany({
      select: {
        id: true,
        username: true,
        displayName: true,
        departmentId: true,
        active: true,
      },
      orderBy: { username: "asc" },
      take: pageSize,
      skip: (page - 1) * pageSize,
    });
    res.json({ data, meta: { page, pageSize } });
  });
  app.use(() => {
    throw new ApiError(404, "NOT_FOUND", "Resource not found.");
  });
  app.use(errors);
  return { app, store };
}
