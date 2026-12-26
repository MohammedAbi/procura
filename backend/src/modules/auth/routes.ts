import { passwordRoutes } from "./recovery.js";
import { Router } from "express";
import { rateLimit } from "express-rate-limit";
import { z } from "zod";
import type { Database } from "../../lib/db.js";
import { requireAccount, token } from "../../middleware/session.js";
import { authenticate, identity } from "./service.js";

const credentials = z.strictObject({
  username: z
    .string()
    .trim()
    .regex(/^[A-Za-z0-9._-]{1,64}$/),
  password: z.string().min(1).max(256),
});
const noFields = z.strictObject({});
function sessionOperation(start: (done: (err?: unknown) => void) => void) {
  return new Promise<void>((resolve, reject) =>
    start((err) => (err ? reject(err) : resolve())),
  );
}
export function authRoutes(db: Database, cookie: string, secure: boolean) {
  const router = Router();
  router.use((req, _res, next) => {
    noFields.parse(req.query);
    next();
  });
  router.use(passwordRoutes(db));
  router.get("/csrf", (req, res) => {
    req.session.csrf ??= token();
    res.json({ data: { csrfToken: req.session.csrf } });
  });
  router.post(
    "/login",
    rateLimit({
      windowMs: 15 * 60 * 1000,
      limit: 10,
      skipSuccessfulRequests: true,
      standardHeaders: true,
      legacyHeaders: false,
      message: {
        error: { code: "LOGIN_LIMIT", message: "Please try again later." },
      },
    }),
    async (req, res) => {
      const input = credentials.parse(req.body);
      const account = await authenticate(db, input.username, input.password);
      const user = await identity(
        db,
        account.id,
        account.version,
        req.app.locals.generalApprovers,
      );
      await sessionOperation((done) => req.session.regenerate(done));
      await db.auditLog.create({
        data: { actorId: account.id, action: "LOGIN" },
      });
      req.session.account = { ...account, issued: Date.now() };
      req.session.csrf = token();
      await sessionOperation((done) => req.session.save(done));
      res.json({ data: { user, csrfToken: req.session.csrf } });
    },
  );
  router.get("/me", requireAccount(db), (_req, res) =>
    res.json({ data: res.locals.user }),
  );
  router.post("/logout", async (req, res) => {
    noFields.parse(req.body ?? {});
    const actorId = req.session.account?.id;
    await sessionOperation((done) => req.session.destroy(done));
    res.clearCookie(cookie, {
      path: "/",
      httpOnly: true,
      sameSite: "lax",
      secure,
    });
    if (actorId)
      await db.auditLog.create({ data: { actorId, action: "LOGOUT" } });
    res.status(204).end();
  });
  return router;
}
