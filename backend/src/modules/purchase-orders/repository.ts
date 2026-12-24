import { Prisma } from "../../generated/prisma/client.js";
import type { Database } from "../../lib/db.js";
import {
  access,
  audit,
  conflict,
  include,
  load,
  missing,
  type Actor,
  type Order,
  type Tx,
} from "./model.js";
import type { filters } from "./schemas.js";
import type { z } from "zod";

export async function transaction<T>(
  db: Database,
  work: (tx: Tx) => Promise<T>,
) {
  try {
    return await db.$transaction(work, { timeout: 20000, maxWait: 10000 });
  } catch (e) {
    if (
      e instanceof Prisma.PrismaClientKnownRequestError &&
      ["P2002", "P2034"].includes(e.code)
    )
      conflict();
    throw e;
  }
}
export async function mutate(
  db: Database,
  actor: Actor,
  id: number,
  version: number,
  action: string,
  work: (tx: Tx, o: Order) => Promise<Prisma.InputJsonObject>,
) {
  return transaction(db, async (tx) => {
    const order = await load(tx, actor, id);
    if (order.version !== version) conflict();
    // Claim this version before any child writes. A failed action rolls the claim back.
    const claimed = await tx.purchaseOrder.updateMany({
      where: { id, version },
      data: { version: { increment: 1 }, updatedById: actor.id },
    });
    if (!claimed.count) conflict();
    const previous = {
      status: order.status,
      version: order.version,
      total: order.total.toFixed(2),
      currency: order.currency,
    };
    const detail = await work(tx, order);
    const result = await tx.purchaseOrder.findUniqueOrThrow({
      where: { id },
      include,
    });
    await audit(tx, actor, result, action, {
      ...detail,
      previousStatus: previous.status,
      previous,
      newValues: {
        status: result.status,
        version: result.version,
        total: result.total.toFixed(2),
        currency: result.currency,
      },
    });
    return result;
  });
}
export async function detail(db: Database, actor: Actor, id: number) {
  return (
    (await db.purchaseOrder.findFirst({
      where: { ...access(actor), id },
      include: { ...include, history: { orderBy: { id: "asc" } } },
    })) ?? missing()
  );
}
export async function list(
  db: Database,
  actor: Actor,
  f: z.infer<typeof filters>,
) {
  const { page, pageSize, sort, direction } = f;
  const where: Prisma.PurchaseOrderWhereInput = {
    AND: [access(actor)],
    status: f.status,
    creatorId: f.mine === "true" ? actor.id : undefined,
    departmentId: f.departmentId,
    orderNumber: { contains: f.orderNumber },
    category: { contains: f.category },
    createdAt: {
      gte: f.createdAfter ? new Date(f.createdAfter) : undefined,
      lt: f.createdBefore
        ? new Date(Date.parse(f.createdBefore) + 86400000)
        : undefined,
    },
    supplier: f.supplier ? { name: { contains: f.supplier } } : undefined,
    creator: f.createdBy ? { username: { contains: f.createdBy } } : undefined,
    jobs: f.job ? { some: { job: { contains: f.job } } } : undefined,
    OR: f.description
      ? [
          { description: { contains: f.description } },
          { lines: { some: { description: { contains: f.description } } } },
        ]
      : undefined,
  };
  const orderBy: Prisma.PurchaseOrderOrderByWithRelationInput =
    sort === "supplier" || sort === "department"
      ? { [sort]: { name: direction } }
      : sort === "creator"
        ? { creator: { username: direction } }
        : { [sort === "orderNumber" ? "sequence" : sort]: direction };
  const [total, data] = await db.$transaction([
    db.purchaseOrder.count({ where }),
    db.purchaseOrder.findMany({
      where,
      orderBy: [orderBy, { id: "asc" }],
      skip: (page - 1) * pageSize,
      take: pageSize,
      include: {
        supplier: true,
        department: true,
        creator: { select: { username: true } },
        jobs: true,
      },
    }),
  ]);
  return { data, meta: { page, pageSize, total } };
}
