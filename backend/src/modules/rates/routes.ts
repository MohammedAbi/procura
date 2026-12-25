import { Router, json } from "express";
import { z } from "zod";
import { CurrencyCode, Prisma } from "../../generated/prisma/client.js";
import type { Database } from "../../lib/db.js";
import { requireAccount } from "../../middleware/session.js";
import { ApiError } from "../../middleware/errors.js";
import { osloMonth } from "./service.js";
const month = z.string().regex(/^[1-9]\d{3}-(0[1-9]|1[0-2])$/);
const changes = z.strictObject({
  month,
  rates: z
    .array(
      z.strictObject({
        currency: z.enum(CurrencyCode).exclude(["NOK"]),
        version: z.int().nonnegative(),
        rate: z
          .string()
          .regex(/^\d{1,6}(\.\d{1,6})?$/)
          .refine((v) => Number(v) > 0),
      }),
    )
    .min(1)
    .max(5)
    .refine(
      (rows) => new Set(rows.map((r) => r.currency)).size === rows.length,
    ),
});
export function rateRoutes(db: Database) {
  const router = Router();
  router.get("/", requireAccount(db), async (req, res) => {
    const current = osloMonth();
    const selected =
      z.strictObject({ month: month.optional() }).parse(req.query).month ??
      current;
    const rows = await db.exchangeRate.findMany({
      where: { day: new Date(selected + "-01"), currency: { not: "NOK" } },
      select: {
        currency: true,
        version: true,
        rate: true,
        updatedAt: true,
        updatedBy: { select: { username: true } },
      },
    });
    res.json({
      data: {
        current,
        month: selected,
        rates: [{ currency: "NOK", rate: "1", version: 0 }, ...rows],
      },
    });
  });
  router.post(
    "/",
    requireAccount(db, "rates.manage"),
    json({ limit: "8kb" }),
    async (req, res) => {
      const data = changes.parse(req.body);
      const day = new Date(data.month + "-01");
      const actorId = res.locals.user.id;
      const conflict = new ApiError(
        409,
        "RATE_CONFLICT",
        "Rates changed. Refresh the month and try again.",
      );
      try {
        await db.$transaction(async (tx) => {
          const current = osloMonth();
          for (const row of [...data.rates].sort((a, b) =>
            a.currency.localeCompare(b.currency),
          )) {
            if (data.month < current)
              throw new ApiError(
                422,
                "RATE_LOCKED",
                "Past months are read-only.",
              );
            const key = { currency: row.currency, day };
            const old = await tx.exchangeRate.findUnique({
              where: { currency_day: key },
            });
            if ((old?.version ?? 0) !== row.version) throw conflict;
            const values = {
              rate: row.rate,
              updatedAt: new Date(),
              updatedById: actorId,
            };
            if (!old)
              await tx.exchangeRate.create({ data: { ...key, ...values } });
            else if (
              !(
                await tx.exchangeRate.updateMany({
                  where: { ...key, version: row.version },
                  data: { ...values, version: { increment: 1 } },
                })
              ).count
            )
              throw conflict;
            await tx.auditLog.create({
              data: {
                actorId,
                action: old ? "RATE_UPDATED" : "RATE_CREATED",
                detail: {
                  month: data.month,
                  currency: row.currency,
                  previous: old?.rate.toString() ?? null,
                  rate: row.rate,
                },
              },
            });
          }
        });
      } catch (e) {
        if (
          e instanceof Prisma.PrismaClientKnownRequestError &&
          ["P2002", "P2034"].includes(e.code)
        )
          throw conflict;
        throw e;
      }
      res.json({ data: { month: data.month } });
    },
  );
  return router;
}
