import { Prisma, type Supplier } from "../../generated/prisma/client.js";
import type { Database } from "../../lib/db.js";
import { ApiError } from "../../middleware/errors.js";
import type { z } from "zod";
import type { fields, edit, status, decision } from "./schemas.js";

export const editor = {
  decisionBy: { select: { username: true } },
  updatedBy: { select: { username: true } },
} as const;
export function supplierLookup<
  T extends Pick<Supplier, "id" | "organization" | "contacts" | "addresses">,
>(s: T) {
  return {
    ...s,
    number: "S" + (1000 + s.id),
    organization: s.organization ?? "",
    contacts: s.contacts ?? [],
    addresses: s.addresses ?? [],
  };
}

export function present(s: Supplier) {
  return { ...supplierLookup(s), comments: s.comments ?? "" };
}

export function taxDetails<
  T extends Pick<
    z.infer<typeof fields>,
    "organization" | "vatRegistered" | "vatNumber" | "country"
  >,
>(data: T) {
  if (data.vatRegistered !== "YES") return { ...data, vatNumber: "" };
  if (!data.country)
    throw new ApiError(422, "VAT", "Enter the country for VAT registration.");
  if (/^(NO|NOR|Norway|Norge|Noreg)$/i.test(data.country)) {
    const organization = data.organization?.replace(/\s/g, "");
    if (!organization || !/^\d{9}$/.test(organization))
      throw new ApiError(
        422,
        "VAT",
        "Enter a nine-digit Norwegian organization number.",
      );
    return { ...data, organization, vatNumber: "NO" + organization + "MVA" };
  }
  if (!data.vatNumber)
    throw new ApiError(422, "VAT", "Enter the international VAT number.");
  return data;
}
type Change =
  | { id?: undefined; data: z.infer<typeof fields> }
  | {
      id: number;
      data:
        | z.infer<typeof edit>
        | z.infer<typeof status>
        | z.infer<typeof decision>;
    };
export async function save(db: Database, actorId: number, change: Change) {
  try {
    return await db.$transaction(async (tx) => {
      let supplier: Prisma.SupplierGetPayload<{ include: typeof editor }>;
      const metadata = { updatedAt: new Date(), updatedById: actorId };
      let action = "SUPPLIER_CREATE";
      if (change.id === undefined) {
        supplier = await tx.supplier.create({
          data: { ...taxDetails(change.data), ...metadata },
          include: editor,
        });
      } else {
        const { id } = change;
        const { version, ...data } = change.data;
        let updates: Prisma.SupplierUncheckedUpdateManyInput;
        if ("approvalStatus" in data) {
          if (
            ["SUSPENDED", "REJECTED"].includes(data.approvalStatus) &&
            !data.decisionComment
          )
            throw new ApiError(
              422,
              "REASON",
              "Enter a reason for suspension or rejection.",
            );
          updates = {
            ...data,
            decisionById: actorId,
            decisionAt: metadata.updatedAt,
          };
          action = "SUPPLIER_" + data.approvalStatus;
        } else if ("active" in data) {
          updates = data;
          action = data.active ? "SUPPLIER_REACTIVATE" : "SUPPLIER_DEACTIVATE";
        } else {
          updates = taxDetails(data);
          action = "SUPPLIER_EDIT";
        }
        const result = await tx.supplier.updateMany({
          where: { id, version },
          data: { ...updates, ...metadata, version: { increment: 1 } },
        });
        if (!result.count)
          throw new ApiError(
            409,
            "CONFLICT",
            "Supplier changed or missing. Refresh and reopen the record.",
          );
        supplier = await tx.supplier.findUniqueOrThrow({
          where: { id },
          include: editor,
        });
      }
      await tx.auditLog.create({
        data: {
          actorId,
          action,
          detail: {
            ...("approvalStatus" in change.data
              ? {
                  approvalStatus: supplier.approvalStatus,
                  comment: supplier.decisionComment,
                }
              : {}),
            supplierId: supplier.id,
            version: supplier.version,
          },
        },
      });
      return present(supplier);
    });
  } catch (e) {
    if (e instanceof Prisma.PrismaClientKnownRequestError && e.code === "P2002")
      throw new ApiError(
        409,
        "DUPLICATE",
        "Company name or organization number already registered.",
      );
    throw e;
  }
}
