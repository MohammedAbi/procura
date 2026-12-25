import { Prisma, type SupplierPrice } from "../../generated/prisma/client.js";
import type { Database } from "../../lib/db.js";
import { ApiError } from "../../middleware/errors.js";
import type { z } from "zod";
import type { create, revise, status, filters } from "./schemas.js";

export function today() {
  return new Intl.DateTimeFormat("sv-SE", { timeZone: "Europe/Oslo" }).format(
    new Date(),
  );
}
function day(d: Date) {
  return d.toISOString().slice(0, 10);
}
export function period(
  p: Pick<SupplierPrice, "validFrom" | "validUntil">,
  date: string,
) {
  if (day(p.validFrom) > date) return "Scheduled";
  if (p.validUntil && day(p.validUntil) < date) return "Expired";
  return "Current";
}
export async function list(db: Database, query: z.infer<typeof filters>) {
  const date = today();
  const rows = await db.supplierPrice.findMany({
    where: {
      supplierId: query.supplierId,
      currency: query.currency,
      ...(query.current
        ? {
            active: true,
            validFrom: { lte: new Date(date) },
            OR: [{ validUntil: null }, { validUntil: { gte: new Date(date) } }],
          }
        : {}),
    },
    include: {
      supplier: { select: { name: true, active: true } },
      product: {
        select: {
          name: true,
          code: true,
          active: true,
          unit: true,
          suppliers: { select: { supplierId: true, supplierCode: true } },
        },
      },
      replacement: { select: { id: true } },
    },
    orderBy: [{ validFrom: "desc" }, { id: "desc" }],
  });
  return rows
    .map(({ replacement, product, supplier, ...p }) => {
      const link = product.suppliers.find((s) => s.supplierId === p.supplierId);
      const available = !!(
        supplier.active &&
        product.active &&
        link &&
        link.supplierCode === p.supplierCode &&
        product.unit === p.unit
      );
      const state = replacement
        ? "Replaced"
        : !p.active
          ? "Inactive"
          : !available
            ? "Unavailable"
            : period(p, date);
      return {
        ...p,
        validFrom: day(p.validFrom),
        validUntil: p.validUntil ? day(p.validUntil) : null,
        supplier: supplier.name,
        product: product.name,
        code: product.code,
        state,
      };
    })
    .filter((p) => !query.current || p.state === "Current");
}
type Change =
  | { id?: undefined; data: z.infer<typeof create> }
  | { id: number; data: z.infer<typeof revise> | z.infer<typeof status> };
function conflict(message: string): never {
  throw new ApiError(409, "CONFLICT", message);
}
function invalid(message: string): never {
  throw new ApiError(422, "INVALID_PRICE", message);
}
export async function save(db: Database, actorId: number, change: Change) {
  try {
    return await db.$transaction(
      async (tx) => {
        const old = change.id
          ? await tx.supplierPrice.findUnique({
              where: { id: change.id },
              include: { replacement: { select: { id: true } } },
            })
          : null;
        if (
          change.id &&
          (!old || old.replacement || old.version !== change.data.version)
        )
          conflict("Price changed. Refresh and reopen the record.");
        const input = change.data;
        const supplierId =
          "supplierId" in input ? input.supplierId : old!.supplierId;
        const productId =
          "productId" in input ? input.productId : old!.productId;
        const active = "active" in input ? input.active : true;
        const terms =
          "price" in input
            ? {
                price: input.price,
                discount: input.discount,
                currency: input.currency,
                validFrom: new Date(input.validFrom),
                validUntil: input.validUntil
                  ? new Date(input.validUntil)
                  : null,
              }
            : old!;
        if (terms.validUntil && terms.validUntil < terms.validFrom)
          invalid("Valid until must be on or after valid from.");
        const link = await tx.supplierProduct.findUnique({
          where: { supplierId_productId: { supplierId, productId } },
          include: {
            supplier: { select: { active: true } },
            product: { select: { active: true, unit: true } },
          },
        });
        if (active) {
          if (!link?.supplier.active || !link.product.active)
            invalid("Choose an active product linked to an active supplier.");
          if (
            "active" in input &&
            (link.product.unit !== old!.unit ||
              link.supplierCode !== old!.supplierCode)
          )
            invalid("The unit or supplier code changed. Create a new price.");
          const overlap = await tx.supplierPrice.findFirst({
            where: {
              supplierId,
              productId,
              currency: terms.currency,
              active: true,
              id: old ? { not: old.id } : undefined,
              validFrom: terms.validUntil
                ? { lte: terms.validUntil }
                : undefined,
              OR: [
                { validUntil: null },
                { validUntil: { gte: terms.validFrom } },
              ],
            },
          });
          if (overlap)
            conflict(
              "An active price already covers part of this period. Adjust the dates or deactivate the conflicting price.",
            );
        }
        let saved: SupplierPrice;
        if ("active" in input) {
          saved = await tx.supplierPrice.update({
            where: { id: old!.id, version: input.version },
            data: { active, version: { increment: 1 } },
          });
        } else {
          if (old)
            await tx.supplierPrice.update({
              where: { id: old.id, version: old.version },
              data: { active: false, version: { increment: 1 } },
            });
          saved = await tx.supplierPrice.create({
            data: {
              supplierId,
              productId,
              supplierCode: link!.supplierCode,
              unit: link!.product.unit,
              price: terms.price,
              discount: terms.discount,
              currency: terms.currency,
              validFrom: terms.validFrom,
              validUntil: terms.validUntil,
              replacesId: old?.id,
            },
          });
        }
        const action =
          "active" in input
            ? active
              ? "PRICE_REACTIVATE"
              : "PRICE_DEACTIVATE"
            : old
              ? "PRICE_REVISE"
              : "PRICE_CREATE";
        await tx.auditLog.create({
          data: {
            actorId,
            action,
            detail: {
              priceId: saved.id,
              supplierId,
              productId,
              version: saved.version,
              replacesId: saved.replacesId,
            },
          },
        });
        return saved;
      },
      { isolationLevel: Prisma.TransactionIsolationLevel.Serializable },
    );
  } catch (e) {
    if (
      e instanceof Prisma.PrismaClientKnownRequestError &&
      ["P2002", "P2034", "P2025"].includes(e.code)
    )
      conflict("Concurrent price change. Refresh and retry.");
    throw e;
  }
}
