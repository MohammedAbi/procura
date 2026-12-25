import { Prisma, type Customer } from "../../generated/prisma/client.js";
import type { Database } from "../../lib/db.js";
import { ApiError } from "../../middleware/errors.js";
import { taxDetails } from "../suppliers/service.js";
import { fields, status } from "../suppliers/schemas.js";
import { z } from "zod";

export const customerFields = fields
  .omit({ deliveryDays: true })
  .required()
  .extend({
    invoiceAddress: z.string().trim().max(500),
    limsReference: z
      .string()
      .trim()
      .max(100)
      .transform((v) => v || null),
  });
export const changes = z.union([
  status,
  customerFields.extend({ version: z.int().positive() }),
]);
const user = { select: { username: true } } as const;
export const editors = { createdBy: user, updatedBy: user };
export const customerNumber = (id: number) => "C" + (1000 + id);
export function present(c: Customer) {
  return {
    ...c,
    number: customerNumber(c.id),
    organization: c.organization ?? "",
    limsReference: c.limsReference ?? "",
  };
}
type Change =
  | { id?: undefined; data: z.output<typeof customerFields> }
  | { id: number; data: z.output<typeof changes> };
export async function save(db: Database, actorId: number, change: Change) {
  try {
    return await db.$transaction(async (tx) => {
      let action = "CUSTOMER_CREATE";
      let row: Prisma.CustomerGetPayload<{ include: typeof editors }>;
      if (change.id === undefined) {
        row = await tx.customer.create({
          data: {
            ...taxDetails(change.data),
            createdById: actorId,
            updatedById: actorId,
          },
          include: editors,
        });
      } else {
        const { version, ...data } = change.data;
        const statusChange = "active" in data;
        action = statusChange
          ? data.active
            ? "CUSTOMER_REACTIVATE"
            : "CUSTOMER_DEACTIVATE"
          : "CUSTOMER_EDIT";
        const result = await tx.customer.updateMany({
          where: { id: change.id, version },
          data: {
            ...(statusChange ? data : taxDetails(data)),
            updatedById: actorId,
            version: { increment: 1 },
          },
        });
        if (!result.count)
          throw new ApiError(
            409,
            "CONFLICT",
            "Customer changed or missing. Refresh and reopen the record.",
          );
        row = await tx.customer.findUniqueOrThrow({
          where: { id: change.id },
          include: editors,
        });
      }
      await tx.auditLog.create({
        data: {
          actorId,
          action,
          detail: { customerId: row.id, version: row.version },
        },
      });
      return present(row);
    });
  } catch (e) {
    if (e instanceof Prisma.PrismaClientKnownRequestError && e.code === "P2002")
      throw new ApiError(
        409,
        "DUPLICATE",
        "Company name, organization number or LIMS reference already registered.",
      );
    throw e;
  }
}
