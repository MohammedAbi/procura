import { assignedNames } from "../departments/companyApproval.js";
import type { RoleName } from "../../generated/prisma/client.js";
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
  // Resolve live account state and permissions together on each authenticated request.
  const rows = await db.$queryRaw<
    {
      approvalLimitNok: string | null;
      reviewer1: string | null;
      reviewer2: string | null;
      reviewer3: string | null;
      username: string;
      displayName: string;
      departmentId: number;
      departmentName: string;
      roleName: RoleName | null;
      permissionCode: string | null;
    }[]
  >`
    SELECT CAST(u.approvalLimitNok AS CHAR) AS approvalLimitNok,ca.reviewer1,ca.reviewer2,ca.reviewer3,u.username, u.displayName, u.departmentId, d.name AS departmentName,
           r.name AS roleName, p.code AS permissionCode
    FROM User u JOIN CompanyApproval ca ON ca.id=1
    JOIN Department d ON d.id=u.departmentId AND d.active=1
    LEFT JOIN (
      SELECT ur.userId, ur.roleId, rp.permissionId FROM UserRole ur
      LEFT JOIN RolePermission rp ON rp.roleId=ur.roleId WHERE ur.userId=${id}
      UNION ALL
      SELECT userId, NULL, permissionId FROM UserPermission WHERE userId=${id}
    ) rightsList ON rightsList.userId=u.id
    LEFT JOIN Role r ON r.id=rightsList.roleId
    LEFT JOIN Permission p ON p.id=rightsList.permissionId
    WHERE u.id=${id} AND u.active=1 AND u.sessionVersion=${version}
    ORDER BY r.id, p.id
  `;
  const first = rows[0];
  if (!first) throw unauthorized();
  const department = { id: first.departmentId, name: first.departmentName };
  const roles = new Set<RoleName>(),
    permissions = new Set<string>();
  for (const row of rows) {
    if (row.roleName) roles.add(row.roleName);
    if (row.permissionCode) permissions.add(row.permissionCode);
  }
  return {
    id,
    username: first.username,
    displayName: first.displayName,
    department,
    approvalLimitNok: first.approvalLimitNok,
    generalApprovers: assignedNames(first),
    approvalDepartments: permissions.has("orders.approve.department")
      ? await approvalDepartments(db, { id, department })
      : [],
    roles: [...roles],
    permissions: [...permissions],
  };
}
