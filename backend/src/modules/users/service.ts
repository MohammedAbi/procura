import { canCover } from "../departments/limits.js";
import { checkRouting } from "../departments/companyApproval.js";
import { z } from "zod";
import { Prisma } from "../../generated/prisma/client.js";
import type { Database } from "../../lib/db.js";
import { ApiError } from "../../middleware/errors.js";
import { hashPassword, newPassword } from "../auth/password.js";
import {
  approvalDepartments,
  approvers,
  generalReviewers,
} from "../departments/approvals.js";

const profile = z.strictObject({
  displayName: z
    .string()
    .trim()
    .min(1)
    .max(120)
    .regex(/^[^\p{Cc}]+$/u),
  departmentId: z.int().positive().max(2147483647),
});
export const createAccount = profile.extend({
  username: z
    .string()
    .trim()
    .regex(/^[A-Za-z0-9._-]{1,64}$/),
  password: newPassword,
});
export const updateAccount = profile.extend({
  version: z.int().positive(),
  active: z.boolean(),
});
type Input =
  | z.infer<typeof createAccount>
  | (z.infer<typeof updateAccount> & { id: number });
type Actor = { id: number; generalApprovers: string[] };
const fields = {
  id: true,
  username: true,
  displayName: true,
  departmentId: true,
  active: true,
  version: true,
} as const;
type Account = Prisma.UserGetPayload<{ select: typeof fields }>;
type Tx = Prisma.TransactionClient;
function conflict(message: string): never {
  throw new ApiError(409, "CONFLICT", message);
}

// Only a department's default reviewers depend on their home department.
// Explicit policy assignments remain valid on a transfer.
export async function protectPending(
  tx: Tx,
  account: Account,
  names: string[],
  allScopes: boolean,
  newLimit?: Prisma.Decimal,
) {
  if (
    allScopes &&
    newLimit === undefined &&
    (await tx.purchaseOrder.findFirst({
      where: { status: "PENDING_APPROVAL", requestedApproverId: account.id },
      select: { id: true },
    }))
  )
    conflict(
      "Resolve this user's named approvals before removing approval access.",
    );
  const scopes = names.length
    ? [undefined]
    : allScopes
      ? (
          await approvalDepartments(tx, {
            id: account.id,
            department: { id: account.departmentId },
          })
        ).map((d) => d.id)
      : [account.departmentId];
  for (const departmentId of scopes) {
    if (
      !allScopes &&
      (await tx.approvalPolicy.findFirst({
        where: { departmentId, active: true },
      }))
    )
      continue;
    const reviewers =
      departmentId === undefined
        ? await generalReviewers(tx, names)
        : await approvers(tx, departmentId);
    if (!reviewers.some((r) => r.id === account.id)) continue;
    const remaining = reviewers.filter((r) => r.id !== account.id);
    if (newLimit)
      remaining.push({ id: account.id, approvalLimitNok: newLimit });
    const pending = await tx.purchaseOrder.findMany({
      where: {
        status: "PENDING_APPROVAL",
        departmentId,
        OR: [
          { requestedApproverId: null },
          { requestedApproverId: account.id },
        ],
      },
      select: {
        orderNumber: true,
        creatorId: true,
        requestedApproverId: true,
        nok: true,
      },
    });
    for (const order of pending) {
      if (
        reviewers.some((r) => r.id === account.id && canCover(r, order)) &&
        !remaining.some((r) => canCover(r, order))
      )
        conflict(
          "This change would leave " +
            order.orderNumber +
            " without an independent approver with a sufficient limit. Resolve the order or arrange coverage first.",
        );
    }
  }
}

export async function saveAccount(db: Database, actor: Actor, input: Input) {
  const { displayName, departmentId } = input;
  const passwordHash =
    "password" in input ? await hashPassword(input.password) : undefined;
  try {
    return await db.$transaction(
      async (tx) => {
        const admin = await tx.user.findFirst({
          where: {
            id: actor.id,
            active: true,
            department: { active: true },
            roles: {
              some: {
                role: {
                  permissions: {
                    some: { permission: { code: "users.manage" } },
                  },
                },
              },
            },
          },
          select: { id: true },
        });
        if (!admin)
          throw new ApiError(
            403,
            "FORBIDDEN",
            "User management access is required.",
          );
        if (
          !(await tx.department.findFirst({
            where: { id: departmentId, active: true },
            select: { id: true },
          }))
        )
          throw new ApiError(422, "DEPARTMENT", "Select an active department.");
        let previous: Account | null = null;
        let saved: Account;
        let action = "USER_CREATE";
        if ("id" in input) {
          const { id, active, version } = input;
          previous = await tx.user.findUnique({
            where: { id },
            select: fields,
          });
          if (!previous || previous.version !== version)
            conflict("User changed. Refresh and reopen the account.");
          const moving = departmentId !== previous.departmentId;
          if (actor.id === id && (!active || moving))
            conflict(
              "You cannot deactivate yourself or change your own department.",
            );
          if (previous.active && (!active || moving)) {
            await checkRouting(tx, actor.generalApprovers);
            if (!active || !actor.generalApprovers.length)
              await protectPending(
                tx,
                previous,
                actor.generalApprovers,
                !active,
              );
          }
          action =
            active === previous.active
              ? "USER_UPDATE"
              : active
                ? "USER_REACTIVATE"
                : "USER_DEACTIVATE";
          saved = await tx.user.update({
            where: { id, version },
            select: fields,
            data: {
              displayName,
              departmentId,
              active,
              version: { increment: 1 },
              ...(moving || active !== previous.active
                ? { recoveryDigest: null, recoveryExpires: null }
                : {}),
              sessionVersion:
                moving || active !== previous.active
                  ? { increment: 1 }
                  : undefined,
            },
          });
        } else {
          saved = await tx.user.create({
            select: fields,
            data: {
              username: input.username,
              displayName,
              departmentId,
              passwordHash: passwordHash!,
              roles: { create: { role: { connect: { name: "EMPLOYEE" } } } },
            },
          });
        }
        await tx.auditLog.create({
          data: {
            actorId: actor.id,
            action,
            detail: { username: saved.username, previous, current: saved },
          },
        });
        return saved;
      },
      { isolationLevel: Prisma.TransactionIsolationLevel.Serializable },
    );
  } catch (e) {
    if (e instanceof Prisma.PrismaClientKnownRequestError) {
      if (e.code === "P2002") conflict("Username already exists.");
      if (["P2034", "P2025"].includes(e.code))
        conflict("Account changed. Refresh and retry.");
    }
    throw e;
  }
}
