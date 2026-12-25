import { approvalDepartments } from "../departments/approvals.js";
import { verify } from "@node-rs/argon2";
import type { Database } from "../../lib/db.js";
import { ApiError } from "../../middleware/errors.js";
import { hashPassword } from "./password.js";
import { randomBytes } from "node:crypto";

const fallback = hashPassword(randomBytes(32).toString("hex"));
export async function authenticate(
  db: Database,
  username: string,
  password: string,
) {
  const user = await db.user.findUnique({
    where: { username },
    select: {
      id: true,
      passwordHash: true,
      active: true,
      sessionVersion: true,
      department: { select: { active: true } },
    },
  });
  const matches = await verify(
    user?.passwordHash ?? (await fallback),
    password,
  );
  if (!matches || !user?.active || !user.department.active) {
    await db.auditLog.create({
      data: { actorId: user?.id, action: "LOGIN_FAILED" },
    });
    throw new ApiError(
      401,
      "INVALID_CREDENTIALS",
      "Invalid username or password.",
    );
  }
  return { id: user.id, version: user.sessionVersion };
}
export function unauthorized() {
  return new ApiError(401, "AUTH_REQUIRED", "Sign in to continue.");
}
export async function identity(db: Database, id: number, version: number) {
  const user = await db.user.findUnique({
    where: { id },
    select: {
      id: true,
      username: true,
      displayName: true,
      active: true,
      sessionVersion: true,
      department: { select: { id: true, name: true, active: true } },
      roles: {
        select: {
          role: {
            select: {
              name: true,
              permissions: {
                select: { permission: { select: { code: true } } },
              },
            },
          },
        },
      },
    },
  });
  if (
    !user?.active ||
    !user.department.active ||
    user.sessionVersion !== version
  )
    throw unauthorized();
  return {
    id: user.id,
    username: user.username,
    displayName: user.displayName,
    department: { id: user.department.id, name: user.department.name },
    approvalDepartments: user.roles.some((r) =>
      r.role.permissions.some(
        (p) => p.permission.code === "orders.approve.department",
      ),
    )
      ? await approvalDepartments(db, user)
      : [],
    roles: user.roles.map((r) => r.role.name),
    permissions: [
      ...new Set(
        user.roles.flatMap((r) =>
          r.role.permissions.map((p) => p.permission.code),
        ),
      ),
    ],
  };
}
