import {
  Prisma,
  type Department,
  type CostCentre,
} from "../../generated/prisma/client.js";
import type { Database } from "../../lib/db.js";
import { ApiError } from "../../middleware/errors.js";
import type { Change } from "./schemas.js";

function conflict(message: string): never {
  throw new ApiError(409, "CONFLICT", message);
}
export function list(db: Database) {
  return db.department.findMany({
    orderBy: { name: "asc" },
    include: {
      _count: { select: { users: { where: { active: true } } } },
      costCentres: { orderBy: { code: "asc" } },
    },
  });
}
export async function save(db: Database, actorId: number, change: Change) {
  try {
    return await db.$transaction(
      async (tx) => {
        const centre =
          change.kind === "centre" ||
          change.kind === "editCentre" ||
          change.kind === "centreStatus";
        const action = centre ? "COST_CENTRE" : "DEPARTMENT";
        const event = !("id" in change)
          ? "CREATE"
          : "active" in change.data
            ? change.data.active
              ? "REACTIVATE"
              : "DEACTIVATE"
            : "EDIT";
        const record = await apply(tx, change);
        await tx.auditLog.create({
          data: {
            actorId,
            action: action + "_" + event,
            detail: {
              id: record.id,
              version: record.version,
              name: record.name,
              ...("code" in record
                ? { code: record.code, departmentId: record.departmentId }
                : {}),
            },
          },
        });
        return record;
      },
      { isolationLevel: Prisma.TransactionIsolationLevel.Serializable },
    );
  } catch (e) {
    if (e instanceof Prisma.PrismaClientKnownRequestError) {
      if (e.code === "P2002")
        conflict(
          "Department name or cost centre code already exists in this register.",
        );
      if (["P2025", "P2034"].includes(e.code))
        conflict("Record changed. Refresh and retry.");
    }
    throw e;
  }
}
async function requireDepartment(tx: Prisma.TransactionClient, id: number) {
  if (!(await tx.department.findFirst({ where: { id, active: true } })))
    throw new ApiError(
      422,
      "INVALID_DEPARTMENT",
      "Select an active department.",
    );
}
async function apply(
  tx: Prisma.TransactionClient,
  change: Change,
): Promise<Department | CostCentre> {
  if (change.kind === "department")
    return tx.department.create({ data: change.data });
  if (change.kind === "centre") {
    await requireDepartment(tx, change.data.departmentId);
    return tx.costCentre.create({ data: change.data });
  }
  const { id } = change;
  const where = { id, version: change.data.version };
  const version = { increment: 1 };

  if (change.kind === "editDepartment" || change.kind === "departmentStatus") {
    if (change.kind === "departmentStatus" && !change.data.active) {
      if (await tx.user.count({ where: { departmentId: id, active: true } }))
        conflict("Reassign active users before deactivating this department.");
      if (
        await tx.costCentre.count({ where: { departmentId: id, active: true } })
      )
        conflict("Deactivate or move active cost centres first.");
    }
    const result = await tx.department.updateMany({
      where,
      data: { ...change.data, version },
    });
    if (!result.count) conflict("Department changed. Refresh and reopen it.");
    return tx.department.findUniqueOrThrow({ where: { id } });
  }
  const existing = await tx.costCentre.findUnique({ where: { id } });
  if (!existing || existing.version !== where.version)
    conflict("Cost centre changed. Refresh and reopen it.");
  if (change.kind === "editCentre") {
    const { departmentId, code } = change.data;
    await requireDepartment(tx, departmentId);
    if (
      (existing.code !== code || existing.departmentId !== departmentId) &&
      (await tx.purchaseOrder.count({ where: { costCentreId: id } }))
    )
      conflict(
        "This centre is used by orders. Keep the code and department or create a new centre.",
      );
  } else if (change.data.active)
    await requireDepartment(tx, existing.departmentId);
  return tx.costCentre.update({ where, data: { ...change.data, version } });
}
