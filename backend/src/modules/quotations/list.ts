import { z } from "zod";
import type { Database } from "../../lib/db.js";
import type { Prisma } from "../../generated/prisma/client.js";
import { today } from "./model.js";

const filters = z.strictObject({
  status: z
    .enum([
      "DRAFT",
      "SENT",
      "UNDER_REVIEW",
      "ACCEPTED",
      "REJECTED",
      "EXPIRED",
      "CANCELLED",
    ])
    .default("DRAFT"),
  page: z.coerce.number().int().min(1).max(100000).default(1),
  search: z.string().trim().max(200).default(""),
});
export async function listQuotes(db: Database, actor: number, input: unknown) {
  const { status, page, search } = filters.parse(input);
  const day = new Date(today());
  const pageSize = 25;
  // Expiration is computed at Oslo midnight, without changing stored workflow state.
  const where: Prisma.QuotationWhereInput = {
    current: true,
    status: status === "EXPIRED" ? { in: ["SENT", "UNDER_REVIEW"] } : status,
    validUntil:
      status === "EXPIRED"
        ? { lt: day }
        : status === "SENT" || status === "UNDER_REVIEW"
          ? { gte: day }
          : undefined,
    creatorId: status === "DRAFT" ? actor : undefined,
  };
  if (search) {
    const match = { contains: search.replace(/[\\%_]/g, "\\$&") };
    where.OR = [
      { number: match },
      { customerName: match },
      { reference: match },
      { confirmationReference: match },
      { description: match },
      { contact: match },
      { limsJobs: match },
    ];
  }
  return db.$transaction(async (tx) => {
    const count = await tx.quotation.count({ where });
    const currentPage = Math.min(
      page,
      Math.max(1, Math.ceil(count / pageSize)),
    );
    const rows = await tx.quotation.findMany({
      where,
      orderBy: { number: "asc" },
      take: pageSize,
      skip: (currentPage - 1) * pageSize,
      select: {
        id: true,
        number: true,
        revision: true,
        version: true,
        customerName: true,
        contact: true,
        reference: true,
        description: true,
        department: { select: { name: true } },
        creator: { select: { username: true } },
        issued: true,
        validUntil: true,
        total: true,
        currency: true,
      },
    });
    return {
      rows: rows.map((row) => ({
        ...row,
        current: true,
        status,
        issued: row.issued.toISOString().slice(0, 10),
        validUntil: row.validUntil.toISOString().slice(0, 10),
      })),
      count,
      page: currentPage,
      pageSize,
    };
  });
}
