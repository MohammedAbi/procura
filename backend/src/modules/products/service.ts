import { Prisma } from "../../generated/prisma/client.js";
import type { Database } from "../../lib/db.js";
import { ApiError } from "../../middleware/errors.js";
import type { z } from "zod";
import type { edit, product, status } from "./schemas.js";

const include = {
  suppliers: {
    orderBy: { supplierId: "asc" },
    include: { supplier: { select: { name: true, active: true } } },
  },
} as const;
type Change =
  | { id?: undefined; data: z.infer<typeof product> }
  | { id: number; data: z.infer<typeof edit> | z.infer<typeof status> };
export function list(db: Database, active?: boolean) {
  return db.product.findMany({
    where: { active },
    include,
    orderBy: { code: "asc" },
  });
}
function conflict(message: string): never {
  throw new ApiError(409, "CONFLICT", message);
}
function values({
  code,
  name,
  description,
  type,
  category,
  unit,
  method,
}: z.infer<typeof product>) {
  return { code, name, description, type, category, unit, method };
}
export async function save(db: Database, actorId: number, change: Change) {
  try {
    return await db.$transaction(async (tx) => {
      let id: number;
      let action = "PRODUCT_CREATE";
      if (change.id !== undefined) {
        id = change.id;
        const { version, ...data } = change.data;
        const update =
          "active" in data ? { active: data.active } : values(data);
        const result = await tx.product.updateMany({
          where: { id: change.id, version },
          data: { ...update, version: { increment: 1 } },
        });
        if (!result.count)
          conflict("Product changed or missing. Refresh and reopen it.");
        action =
          "active" in data
            ? data.active
              ? "PRODUCT_REACTIVATE"
              : "PRODUCT_DEACTIVATE"
            : "PRODUCT_EDIT";
      } else {
        const created = await tx.product.create({ data: values(change.data) });
        id = created.id;
      }

      if ("suppliers" in change.data) {
        const links = change.data.suppliers;
        const ids = links.map((l) => l.supplierId);
        if (new Set(ids).size !== ids.length)
          throw new ApiError(
            422,
            "DUPLICATE_LINK",
            "Select each supplier only once.",
          );
        if (ids.length) {
          const count = await tx.supplier.count({
            where: {
              id: { in: ids },
              OR: [{ active: true }, { products: { some: { productId: id } } }],
            },
          });
          if (count !== ids.length)
            throw new ApiError(
              422,
              "INVALID_SUPPLIER",
              "New links require an active supplier.",
            );
        }
        await tx.supplierProduct.deleteMany({ where: { productId: id } });
        if (links.length)
          await tx.supplierProduct.createMany({
            data: links.map((link) => ({
              productId: id,
              supplierId: link.supplierId,
              supplierCode: link.supplierCode || null,
            })),
          });
      }
      const saved = await tx.product.findUniqueOrThrow({
        where: { id },
        include,
      });
      await tx.auditLog.create({
        data: {
          action,
          actorId,
          detail: {
            productId: id,
            code: saved.code,
            version: saved.version,
            supplierIds: saved.suppliers.map((s) => s.supplierId),
          },
        },
      });
      return saved;
    });
  } catch (e) {
    if (e instanceof Prisma.PrismaClientKnownRequestError && e.code === "P2002")
      conflict("Product code or supplier product code already exists.");
    throw e;
  }
}
