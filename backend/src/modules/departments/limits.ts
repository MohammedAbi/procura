import { Prisma } from "../../generated/prisma/client.js";
import { z } from "zod";

export const approvalLimit = z
  .string()
  .trim()
  .regex(/^\d{1,12}([.,]\d{1,2})?$/)
  .transform((value) => new Prisma.Decimal(value.replace(",", ".")))
  .refine((value) => value.gt(0))
  .nullable();

type Reviewer = { id: number; approvalLimitNok: Prisma.Decimal | null };
type Request = {
  creatorId: number;
  requestedApproverId: number | null;
  nok: Prisma.Decimal | null;
};
export function canCover(user: Reviewer, order: Request) {
  return (
    user.id !== order.creatorId &&
    (order.requestedApproverId === null ||
      order.requestedApproverId === user.id) &&
    order.nok !== null &&
    (user.approvalLimitNok === null || order.nok.lte(user.approvalLimitNok))
  );
}

// A current locking read avoids using an earlier order transaction snapshot
// when an administrator has just changed a reviewer's authority.
export async function currentAuthority(
  tx: Prisma.TransactionClient,
  ids: number[],
) {
  if (!ids.length) return [];
  return tx.$queryRaw<Reviewer[]>`
 SELECT u.id,u.approvalLimitNok FROM User u
 JOIN Department d ON d.id=u.departmentId AND d.active=1
 JOIN UserRole ur ON ur.userId=u.id
 JOIN RolePermission rp ON rp.roleId=ur.roleId
 JOIN Permission p ON p.id=rp.permissionId AND p.code='orders.approve.department'
 WHERE u.active=1 AND u.id IN (${Prisma.join(ids)}) LOCK IN SHARE MODE`;
}
