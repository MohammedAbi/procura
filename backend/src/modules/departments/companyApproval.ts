import { z } from "zod";
import { Prisma, type CompanyApproval } from "../../generated/prisma/client.js";
import type { Database } from "../../lib/db.js";
import { ApiError } from "../../middleware/errors.js";
import { coverage } from "./approvals.js";

type Tx = Prisma.TransactionClient;
type Slots = Pick<CompanyApproval, "reviewer1" | "reviewer2" | "reviewer3">;
export function assignedNames(row: Slots) {
  return [row.reviewer1, row.reviewer2, row.reviewer3].filter(
    (n): n is string => n !== null,
  );
}
function slots(names: string[]) {
  return {
    reviewer1: names[0] ?? null,
    reviewer2: names[1] ?? null,
    reviewer3: names[2] ?? null,
  };
}
export const legacyReviewers = z
  .string()
  .optional()
  .transform((v) => (v?.trim() ? v.split(",").map((n) => n.trim()) : []))
  .pipe(
    z
      .array(z.string().min(1).max(64))
      .refine(
        (names) =>
          names.length === 0 ||
          (names.length === 3 &&
            new Set(names.map((n) => n.toLowerCase())).size === 3),
      ),
  );

// Version zero is reserved for first startup after migration. A saved department
// configuration must never re-enable old environment entries after restart.
export async function initializeRouting(db: Database, legacy?: string) {
  await db.$transaction(async (tx) => {
    const [row] = await tx.$queryRaw<
      { version: number }[]
    >`SELECT version FROM CompanyApproval WHERE id=1 FOR UPDATE`;
    if (!row) throw new Error("Missing approval configuration.");
    if (row.version !== 0) return;
    const names = legacyReviewers.parse(legacy);
    await tx.companyApproval.update({
      where: { id: 1 },
      data: { ...slots(names), version: 1 },
    });
    await tx.auditLog.create({
      data: {
        action: "COMPANY_APPROVERS_INITIALIZED",
        detail: { current: names, version: 1 },
      },
    });
  });
}
function stale(): never {
  throw new ApiError(
    409,
    "STALE",
    "Approval routing changed. Refresh and try again.",
  );
}

// Hold a shared lock through the protected write. Administrative changes take
// the exclusive lock before checking coverage, including concurrent submissions.
export async function checkRouting(tx: Tx, expected: string[]) {
  const [row] = await tx.$queryRaw<
    Slots[]
  >`SELECT reviewer1,reviewer2,reviewer3 FROM CompanyApproval WHERE id=1 LOCK IN SHARE MODE`;
  if (!row || JSON.stringify(assignedNames(row)) !== JSON.stringify(expected))
    stale();
}
export const routingInput = z.strictObject({
  version: z.int().nonnegative(),
  reviewers: z
    .array(z.int().positive().max(2147483647))
    .max(3)
    .refine(
      (ids) => !ids.length || (ids.length === 3 && new Set(ids).size === 3),
    ),
  currentPassword: z.string().min(1).max(256),
});
export async function saveRouting(
  db: Database,
  admin: { id: number; sessionVersion: number },
  input: z.infer<typeof routingInput>,
) {
  try {
    return await db.$transaction(
      async (tx) => {
        const [old] = await tx.$queryRaw<
          CompanyApproval[]
        >`SELECT * FROM CompanyApproval WHERE id=1 FOR UPDATE`;
        if (!old || old.version !== input.version) stale();
        const allowed = await tx.user.findFirst({
          where: {
            id: admin.id,
            active: true,
            sessionVersion: admin.sessionVersion,
            department: { active: true },
            roles: {
              some: {
                role: {
                  permissions: {
                    some: { permission: { code: "departments.manage" } },
                  },
                },
              },
            },
          },
          select: { id: true },
        });
        if (!allowed)
          throw new ApiError(
            403,
            "FORBIDDEN",
            "Department administration is required.",
          );
        const { users, departments } = await coverage(tx);
        const selected = input.reviewers.map((id) => {
          const user = users.find((u) => u.id === id);
          if (!user)
            throw new ApiError(
              422,
              "APPROVERS",
              "Choose three active users with approval permission.",
            );
          return user.username;
        });
        const previous = assignedNames(old);
        if (JSON.stringify(selected) === JSON.stringify(previous))
          return { version: old.version };
        const pending = await tx.purchaseOrder.findMany({
          where: { status: "PENDING_APPROVAL" },
          select: {
            creatorId: true,
            departmentId: true,
            requestedApproverId: true,
            orderNumber: true,
          },
        });
        for (const order of pending) {
          if (order.requestedApproverId !== null) {
            if (
              !input.reviewers.includes(order.requestedApproverId) ||
              order.creatorId === order.requestedApproverId
            )
              throw new ApiError(
                409,
                "ASSIGNED",
                "Resolve the named approval on " +
                  order.orderNumber +
                  " before changing this assignment.",
              );
          } else if (!selected.length) {
            const dept = departments.find((d) => d.id === order.departmentId);
            if (
              !dept?.eligible.some((name) =>
                users.some(
                  (u) => u.username === name && u.id !== order.creatorId,
                ),
              )
            )
              throw new ApiError(
                409,
                "COVERAGE",
                "Department routing would leave " +
                  order.orderNumber +
                  " without an independent reviewer. Resolve it first.",
              );
          }
        }
        const saved = await tx.companyApproval.update({
          where: { id: 1 },
          data: { ...slots(selected), version: { increment: 1 } },
          select: { version: true },
        });
        await tx.auditLog.create({
          data: {
            action: "COMPANY_APPROVERS_UPDATED",
            actorId: admin.id,
            detail: { previous, current: selected, version: saved.version },
          },
        });
        return saved;
      },
      { isolationLevel: Prisma.TransactionIsolationLevel.Serializable },
    );
  } catch (e) {
    if (e instanceof Prisma.PrismaClientKnownRequestError && e.code === "P2034")
      stale();
    throw e;
  }
}
