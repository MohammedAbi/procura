import { readDetails } from "./schemas.js";
import { refreshDrafts } from "../rates/service.js";
import { Prisma } from "../../generated/prisma/client.js";
import type { Database } from "../../lib/db.js";
import {
  access,
  readAccess,
  pdfMetadata,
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
      requestedApproverId: order.requestedApproverId,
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
        requestedApproverId: result.requestedApproverId,
        status: result.status,
        version: result.version,
        total: result.total.toFixed(2),
        currency: result.currency,
      },
    });
    await refreshDrafts(tx, [result]);
    return result;
  });
}
export async function detail(db: Database, actor: Actor, id: number) {
  const record =
    (await db.purchaseOrder.findFirst({
      where: { ...readAccess(actor), id },
      include: {
        ...include,
        supportingFiles: {
          where: { deletedAt: null },
          select: {
            id: true,
            name: true,
            size: true,
            category: true,
            createdAt: true,
            uploadedBy: { select: { username: true } },
          },
          orderBy: { createdAt: "desc" },
        },
        ...(actor.permissions.includes("shipments.manage")
          ? {
              shipments: {
                where: {
                  OR: [
                    { creatorId: actor.id },
                    { status: { not: "DRAFT" as const } },
                  ],
                },
                select: { number: true, status: true, purpose: true },
                orderBy: { id: "asc" as const },
              },
            }
          : {}),
        pdfs: {
          orderBy: { revision: "desc" },
          select: {
            ...pdfMetadata,
            emailPreviews: {
              orderBy: { createdAt: "desc" },
              select: {
                recipient: true,
                subject: true,
                body: true,
                createdAt: true,
                actor: { select: { username: true } },
              },
            },
          },
        },
        history: {
          include: { actor: { select: { username: true } } },
          orderBy: { id: "asc" },
        },
      },
    })) ?? missing();
  await refreshDrafts(db, [record]);
  const readOnly =
    actor.permissions.includes("orders.read.all") &&
    !(await db.purchaseOrder.findFirst({
      where: { id, ...access(actor) },
      select: { id: true },
    }));
  return { ...record, readOnly };
}
export async function list(
  db: Database,
  actor: Actor,
  f: z.infer<typeof filters>,
) {
  const { page, pageSize, sort, direction } = f;
  const where: Prisma.PurchaseOrderWhereInput = {
    AND: [readAccess(actor)],
    status: f.status,
    creatorId: f.mine === "true" ? actor.id : undefined,
    departmentId: f.departmentId,
    department: f.department ? { name: { contains: f.department } } : undefined,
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
  let current = page;
  if (f.focusId && sort === "orderNumber") {
    const target = await db.purchaseOrder.findFirst({
      where: { ...where, id: f.focusId },
      select: { sequence: true },
    });
    if (target) {
      const before = await db.purchaseOrder.count({
        where: {
          ...where,
          sequence: { [direction === "asc" ? "lt" : "gt"]: target.sequence },
        },
      });
      current = Math.floor(before / pageSize) + 1;
    }
  }
  const [total, data] = await db.$transaction([
    db.purchaseOrder.count({ where }),
    db.purchaseOrder.findMany({
      where,
      orderBy: [orderBy, { id: "asc" }],
      skip: (current - 1) * pageSize,
      take: pageSize,
      select: {
        id: true,
        version: true,
        orderNumber: true,
        status: true,
        createdAt: true,
        updatedAt: true,
        category: true,
        description: true,
        delivery: true,
        currency: true,
        total: true,
        details: true,
        supplier: { select: { name: true } },
        department: { select: { name: true } },
        creator: { select: { username: true } },
        _count: { select: { lines: { where: { comment: { not: "" } } } } },
      },
    }),
  ]);
  const rows = data.map(({ details, ...row }) => {
    const { supplierRef, rechargeable, beforeApproval, investment, recurring } =
      readDetails(details);
    return {
      ...row,
      details: {
        supplierRef,
        rechargeable,
        beforeApproval,
        investment,
        recurring,
      },
    };
  });
  return { data: rows, meta: { page: current, pageSize, total } };
}
