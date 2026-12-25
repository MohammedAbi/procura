import type { Prisma } from "./generated/prisma/client.js";
import { shipmentRoutes } from "./modules/shipments/routes.js";
import { settingsRoutes } from "./modules/settings/routes.js";
import { rateRoutes } from "./modules/rates/routes.js";
import { priceRoutes } from "./modules/prices/routes.js";
import { productRoutes } from "./modules/products/routes.js";
import { departmentRoutes } from "./modules/departments/routes.js";
import { quotationRoutes } from "./modules/quotations/routes.js";
import { customerRoutes } from "./modules/customers/routes.js";
import { supplierRoutes } from "./modules/suppliers/routes.js";
import { numberFor } from "./modules/purchase-orders/model.js";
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
  app.locals.generalApprovers = config.PO_GENERAL_APPROVERS;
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
  api.use((req, res, next) => {
    const start = performance.now();
    res.once("finish", () => {
      const ms = Math.round(performance.now() - start);
      if (ms >= config.SLOW_API_MS && req.route) {
        // Only log route templates, never URLs, headers, identities or payloads.
        console.warn("Slow API request", {
          method: req.method,
          route: req.baseUrl + req.route.path,
          status: res.statusCode,
          ms,
        });
      }
    });
    next();
  });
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
  api.use("/settings", settingsRoutes(db));
  api.use("/shipments", shipmentRoutes(db, secure));
  api.use("/quotations", quotationRoutes(db, secure));
  api.use("/customers", customerRoutes(db));
  api.use("/suppliers", supplierRoutes(db));
  api.use("/exchange-rates", rateRoutes(db));
  api.use("/price-lists", priceRoutes(db));
  api.use("/products", productRoutes(db));
  api.use(departmentRoutes(db));
  api.use(purchaseRoutes(db, secure));
  const pagination = z.strictObject({
    page: z.coerce.number().int().min(1).max(100000).default(1),
    pageSize: z.coerce.number().int().min(1).max(100).default(25),
  });
  api.get("/users", requireAccount(db, "users.read"), async (req, res) => {
    const { page, pageSize } = pagination.parse(req.query);
    const [total, data] = await db.$transaction([
      db.user.count(),
      db.user.findMany({
        select: {
          id: true,
          username: true,
          displayName: true,
          departmentId: true,
          active: true,
          department: { select: { name: true } },
          ...(res.locals.user.permissions.includes("roles.read")
            ? {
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
  const auditQuery = pagination.extend({
    direction: z.enum(["asc", "desc"]).default("desc"),
    document: z
      .string()
      .trim()
      .regex(/^(PO|QT|SH)?[0-9]{1,10}$/i)
      .optional(),
    module: z.enum(["PO", "QT", "SH"]).optional(),
    actor: z.string().trim().max(64).optional(),
    department: z.string().trim().max(100).optional(),
    action: z.string().trim().max(100).optional(),
    from: z.iso.date().optional(),
    to: z.iso.date().optional(),
    orderNumber: z
      .string()
      .trim()
      .regex(/^(?:PO)?[0-9]{1,10}$/i)
      .transform((v) => numberFor(Number(v.replace(/^PO/i, ""))))
      .optional(),
  });
  api.get("/audit-log", requireAccount(db, "audit.read"), async (req, res) => {
    const {
      page,
      pageSize,
      direction,
      orderNumber,
      document,
      module,
      actor,
      department,
      action,
      from,
      to,
    } = auditQuery.parse(req.query);
    const clauses: Prisma.AuditLogWhereInput[] = [];
    const doc = document?.toUpperCase() ?? orderNumber;
    if (doc) {
      const prefix = doc.match(/^[A-Z]+/)?.[0] ?? "PO";
      const number =
        prefix + String(Number(doc.replace(/^[A-Z]+/, ""))).padStart(5, "0");
      clauses.push(
        prefix === "PO"
          ? { order: { orderNumber: number } }
          : prefix === "SH"
            ? { shipment: { number } }
            : {
                action: { startsWith: "QUOTATION_" },
                orderId: null,
                quotationNumber: number,
              },
      );
    }
    if (module)
      clauses.push(
        module === "PO"
          ? { orderId: { not: null } }
          : module === "SH"
            ? { shipmentId: { not: null } }
            : { action: { startsWith: "QUOTATION_" }, orderId: null },
      );
    if (actor) clauses.push({ actor: { username: actor } });
    if (department)
      clauses.push({ actor: { department: { name: department } } });
    if (action)
      clauses.push({ action: { contains: action.replaceAll(" ", "_") } });
    if (from || to)
      clauses.push({
        createdAt: {
          gte: from ? osloStart(from) : undefined,
          lt: to ? osloStart(to, true) : undefined,
        },
      });
    const where = { AND: clauses };
    const [total, data] = await db.$transaction([
      db.auditLog.count({ where }),
      db.auditLog.findMany({
        where,
        select: {
          id: true,
          createdAt: true,
          action: true,
          status: true,
          actor: { select: { username: true } },
          detail: true,
          quotationNumber: true,
          order: { select: { orderNumber: true } },
        },
        orderBy: [{ createdAt: direction }, { id: direction }],
        take: pageSize,
        skip: (page - 1) * pageSize,
      }),
    ]);
    res.json({
      data: data.map(({ detail, quotationNumber, ...e }) => {
        const d = detail as Record<string, unknown> | null;
        const number =
          e.order?.orderNumber ??
          quotationNumber ??
          (typeof d?.number === "string" && /^(QT|SH)\d+$/.test(d.number)
            ? d.number
            : null);
        return {
          ...e,
          number,
          revision:
            typeof d?.revision === "number" && number?.startsWith("QT")
              ? d.revision
              : null,
          status: e.status ?? (typeof d?.status === "string" ? d.status : null),
        };
      }),
      meta: { page, pageSize, total },
    });
  });
  app.use(() => {
    throw new ApiError(404, "NOT_FOUND", "Resource not found.");
  });
  app.use(errors);
  return { app, store };
}

// Oslo changes offsets after midnight. The preceding 22:00 UTC is always on the same offset as local midnight.
function osloStart(day: string, next = false) {
  const candidate = new Date(Date.parse(day) + (next ? 86400000 : 0) - 7200000);
  const hour = new Intl.DateTimeFormat("en-GB", {
    timeZone: "Europe/Oslo",
    hour: "2-digit",
    hourCycle: "h23",
  }).format(candidate);
  return new Date(candidate.getTime() + (hour === "23" ? 3600000 : 0));
}
