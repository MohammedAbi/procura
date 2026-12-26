import { canCover } from "./limits.js";
import { z } from "zod";
import type { Prisma } from "../../generated/prisma/client.js";
import { ApiError } from "../../middleware/errors.js";

type Tx = Prisma.TransactionClient;
const today = () =>
  new Date(
    new Intl.DateTimeFormat("sv-SE", { timeZone: "Europe/Oslo" }).format(
      new Date(),
    ),
  );
const eligible = {
  active: true,
  department: { active: true },
  roles: {
    some: {
      role: {
        permissions: {
          some: { permission: { code: "orders.approve.department" } },
        },
      },
    },
  },
};
const id = z.int().positive();
export const policy = z.strictObject({
  version: z.int().nonnegative(),
  primaryId: id,
  alternateId: id.nullable(),
  delegateId: id.nullable(),
  until: z.iso.date().nullable(),
  active: z.boolean(),
});
type Policy = z.infer<typeof policy>;
function members(
  rule:
    | Policy
    | null
    | {
        primaryId: number;
        alternateId: number | null;
        delegateId: number | null;
        until: Date | null;
        active: boolean;
      },
) {
  if (!rule?.active) return null;
  return [
    rule.primaryId,
    rule.alternateId,
    rule.until && new Date(rule.until) >= today() ? rule.delegateId : null,
  ].filter((n): n is number => n !== null);
}
export async function approvalDepartments(
  tx: Tx,
  user: { id: number; department: { id: number } },
) {
  // An inactive or absent policy preserves the user's own department scope.
  return tx.department.findMany({
    where: {
      active: true,
      OR: [
        {
          id: user.department.id,
          OR: [{ approval: null }, { approval: { active: false } }],
        },
        {
          approval: {
            active: true,
            OR: [
              { primaryId: user.id },
              { alternateId: user.id },
              { delegateId: user.id, until: { gte: today() } },
            ],
          },
        },
      ],
    },
    select: { id: true, name: true },
  });
}
export async function generalReviewers(tx: Tx, names: string[]) {
  if (!names.length) return [];
  const users = await tx.user.findMany({
    where: { ...eligible, username: { in: names } },
    select: {
      id: true,
      username: true,
      displayName: true,
      approvalLimitNok: true,
    },
  });
  return users
    .filter((user) => names.includes(user.username))
    .sort((a, b) => names.indexOf(a.username) - names.indexOf(b.username));
}
export async function approvers(tx: Tx, departmentId: number) {
  const rule = await tx.approvalPolicy.findUnique({ where: { departmentId } });
  const ids = members(rule);
  return tx.user.findMany({
    where: { ...eligible, ...(ids ? { id: { in: ids } } : { departmentId }) },
    select: { id: true, approvalLimitNok: true },
  });
}
export async function coverage(tx: Tx) {
  const users = await tx.user.findMany({
    where: eligible,
    select: {
      id: true,
      username: true,
      displayName: true,
      departmentId: true,
      approvalLimitNok: true,
    },
    orderBy: { username: "asc" },
  });
  const departments = await tx.department.findMany({
    where: { active: true },
    select: { id: true, name: true, approval: true },
    orderBy: { name: "asc" },
  });
  return {
    users,
    departments: departments.map((d) => ({
      ...d,
      eligible: users
        .filter(
          (u) => members(d.approval)?.includes(u.id) ?? u.departmentId === d.id,
        )
        .map((u) => u.username),
    })),
  };
}
export async function assign(
  tx: Tx,
  departmentId: number,
  actorId: number,
  input: Policy,
) {
  const { version, until, ...fields } = input;
  const ids = [fields.primaryId, fields.alternateId, fields.delegateId].filter(
    (v): v is number => v !== null,
  );
  if (
    !!until !== !!fields.delegateId ||
    (fields.active && until && new Date(until) < today())
  )
    throw new ApiError(
      422,
      "DATE",
      "Choose a delegate and an end date of today or later together.",
    );
  await tx.$queryRaw`SELECT id FROM Department WHERE id=${departmentId} FOR UPDATE`;
  if (
    !(await tx.department.count({
      where: { id: departmentId, active: true },
    })) ||
    (await tx.user.count({ where: { ...eligible, id: { in: ids } } })) !==
      ids.length
  )
    throw new ApiError(
      422,
      "APPROVERS",
      "Select distinct active approvers for an active department.",
    );
  const old = await tx.approvalPolicy.findUnique({ where: { departmentId } });
  if ((old?.version ?? 0) !== version)
    throw new ApiError(
      409,
      "STALE",
      "Approval assignments changed. Refresh and try again.",
    );
  const data = { ...fields, until: until ? new Date(until) : null };
  const saved = await tx.approvalPolicy.upsert({
    where: { departmentId },
    create: { departmentId, ...data },
    update: { ...data, version: { increment: 1 } },
  });
  const pending = await tx.purchaseOrder.findMany({
    where: { departmentId, status: "PENDING_APPROVAL" },
    select: { creatorId: true, requestedApproverId: true, nok: true },
  });
  const reviewers = await approvers(tx, departmentId);
  if (pending.some((o) => !reviewers.some((u) => canCover(u, o))))
    throw new ApiError(
      422,
      "COVERAGE",
      "A pending order would have no independent approver with a sufficient limit. Add an eligible alternate.",
    );
  await tx.auditLog.create({
    data: {
      actorId,
      action: "DEPARTMENT_APPROVERS_UPDATED",
      detail: {
        departmentId,
        previous: old
          ? { ...old, until: old.until?.toISOString() ?? null }
          : null,
        ...input,
        version: saved.version,
      },
    },
  });
  return saved;
}
