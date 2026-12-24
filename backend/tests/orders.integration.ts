import assert from "node:assert/strict";
import { randomUUID } from "node:crypto";
import request from "supertest";
import type { Express } from "express";
import type { Database } from "../src/lib/db.js";
import { numberFor, type Order } from "../src/modules/purchase-orders/model.js";

const base = "/api/v1/purchase-orders";
export async function checkOrders(
  app: Express,
  db: Database,
  origin: string,
  password: string,
) {
  async function client(username: string) {
    const agent = request.agent(app);
    const csrf = await agent.get("/api/v1/auth/csrf").expect(200);
    const login = await agent
      .post("/api/v1/auth/login")
      .set("Origin", origin)
      .set("X-CSRF-Token", csrf.body.data.csrfToken)
      .send({ username, password })
      .expect(200);
    const send = async (
      path: string,
      body: object,
      expected = 200,
      method: "post" | "patch" | "delete" = "post",
    ): Promise<Order> => {
      const r = await agent[method](path)
        .set("Origin", origin)
        .set("X-CSRF-Token", login.body.data.csrfToken)
        .send(body);
      assert.equal(
        r.status,
        expected,
        method +
          " " +
          path +
          " got " +
          r.status +
          " " +
          (r.body.error?.code ?? "") +
          " expected " +
          expected,
      );
      return r.body.data;
    };
    return {
      agent,
      send,
      user: login.body.data.user,
      token: login.body.data.csrfToken,
    };
  }
  const employee = await client("DEMO01"),
    reviewer = await client("DEMO02"),
    other = await client("DEMO04"),
    logistics = await client("DEMO08"),
    manager = await client("DEMO03");
  const date = new Date().toISOString().slice(0, 10);
  await request(app).get(base).expect(401);
  const lookups = await employee.agent.get(base + "/lookups").expect(200);
  const supplierId = lookups.body.data.suppliers[0].id;
  const departmentId = employee.user.department.id;
  const start = (
    await db.documentSequence.findUniqueOrThrow({
      where: { documentType: "PO" },
    })
  ).value;
  const data = {
    requestId: randomUUID(),
    supplierId,
    departmentId,
    category: "Calibration",
    description: "Workbench demo",
    jobs: ["2026-07956"],
    currency: "GBP",
    lines: [
      {
        unit: "service",
        description: "Precision check",
        price: "12.55",
        quantity: 3,
        discount: 10,
      },
      { unit: "pcs", description: "Test kit", quantity: 2, price: 5 },
    ],
  };
  await employee.send(base, { ...data, orderNumber: "PO10000" }, 400);
  const first = await employee.send(base, data, 201);
  assert.equal(first.orderNumber, numberFor(start + 1));
  assert.equal(String(first.total), "43.89");
  assert.equal(String(first.nok), "596.9");
  await employee.send(base, data, 409);
  assert.equal(
    (
      await db.documentSequence.findUniqueOrThrow({
        where: { documentType: "PO" },
      })
    ).value,
    start + 1,
  );
  const path = base + "/" + first.id;
  await employee.send(path, { version: 1, status: "RECEIVED" }, 400, "patch");
  await employee.send(
    path,
    { version: 1, orderNumber: "PO00004" },
    400,
    "patch",
  );
  await other.agent.get(path).expect(404);
  const saved = await employee.send(
    path,
    { version: 1, description: "Checked demo" },
    200,
    "patch",
  );
  assert.equal(saved.orderNumber, first.orderNumber);
  await employee.send(path, { version: 1, category: "Stale" }, 409, "patch");
  const copy = await employee.send(
    path + "/copy",
    { version: 2, reviewed: true, requestId: randomUUID() },
    201,
  );
  assert.equal(copy.orderNumber, numberFor(start + 2));
  assert.equal(copy.jobs.length, 0);
  const copies = await Promise.all(
    [1, 2, 3, 4].map(() =>
      employee.send(base, { requestId: randomUUID() }, 201),
    ),
  );
  assert.deepEqual(
    copies.map((o) => o.sequence).sort((a, b) => a - b),
    [3, 4, 5, 6].map((v) => v + start),
  );
  const draft = base + "/" + copies[0]!.id;
  await employee.send(draft + "/submit", { version: 1 }, 422);
  const added = await employee.send(
    draft + "/lines",
    { version: 1, price: 2, quantity: 5 },
    201,
  );
  const linePath = draft + "/lines/" + added.lines[0]!.id;
  const edit = await employee.send(
    linePath,
    { version: 2, discount: 50 },
    200,
    "patch",
  );
  assert.equal(String(edit.total), "5");
  const removed = await employee.send(linePath, { version: 3 }, 200, "delete");
  assert.equal(removed.lines.length, 0);
  const cancelled = await employee.send(
    draft + "/cancel",
    { version: 4, reason: "Demo" },
    200,
  );
  assert.equal(cancelled.orderNumber, added.orderNumber);
  const restored = await employee.send(draft + "/reactivate", { version: 5 });
  assert.equal(restored.orderNumber, added.orderNumber);
  const list = await employee.agent
    .get(
      base + "?description=Precision&sort=orderNumber&status=DRAFT&pageSize=2",
    )
    .expect(200);
  assert.equal(list.body.data.length, 2);
  await employee.send(path + "/submit", { version: 2 });
  await employee.send(path + "/approve", { version: 3 }, 403);
  await other.send(path + "/approve", { version: 3 }, 404);
  await employee.send(
    path,
    { version: 3, description: "Locked" },
    422,
    "patch",
  );
  await reviewer.send(path + "/return", {
    version: 3,
    reason: "Missing information",
  });
  await employee.send(path + "/submit", { version: 4 });
  const approved = await reviewer.send(path + "/approve", { version: 5 });
  assert.equal(approved.status, "APPROVED");
  const lineId = approved.lines[0]!.id;
  const receive = path + "/receipts";
  await logistics.send(
    receive,
    {
      version: 6,
      date,
      items: [
        { lineId, quantity: 1 },
        { lineId: approved.lines[1]!.id, quantity: 9 },
      ],
    },
    422,
  );
  const partial = await logistics.send(receive, {
    version: 6,
    date,
    items: [{ lineId, quantity: 1.5 }],
  });
  assert.equal(partial.status, "APPROVED");
  assert.equal(String(partial.lines[0]!.received), "1.5");
  await manager.send(
    path + "/cancel",
    { version: 7, reason: "Has active receipts" },
    422,
  );
  const full = await logistics.send(path + "/receive-all", {
    version: 7,
    date,
  });
  assert.equal(full.status, "RECEIVED");
  const receipts = await logistics.agent.get(receive).expect(200);
  assert.equal(receipts.body.data.length, 3);
  const receiptId = receipts.body.data[0].id;
  const reversal = "/api/v1/receipts/" + receiptId + "/reverse";
  await logistics.send(
    reversal,
    { version: 8, quantity: 1, reason: "Unauthorized" },
    403,
  );
  await manager.send(
    receive + "/reverse",
    {
      version: 8,
      reason: "Invalid batch",
      items: [
        { receiptId, quantity: 1 },
        { receiptId: receipts.body.data[1].id, quantity: 99 },
      ],
    },
    422,
  );
  const reopened = await manager.send(reversal, {
    version: 8,
    quantity: 1,
    reason: "Inspection",
  });
  assert.equal(reopened.status, "APPROVED");
  assert.equal(String(reopened.lines[0]!.received), "2");
  await manager.send(
    reversal,
    { version: 9, quantity: 1, reason: "Too much" },
    422,
  );
  const history = await employee.agent.get(path).expect(200);
  assert.equal(history.body.data.history.at(-1).action, "REVERSE");
  assert.equal(history.body.data.lines[0].receipts[0].reversals.length, 1);
  const duplicatePath = base + "/" + copy.id;
  const updates = await Promise.all(
    ["One", "Two"].map((description) =>
      employee.agent
        .patch(duplicatePath)
        .set("Origin", origin)
        .set("X-CSRF-Token", employee.token)
        .send({ version: 1, description }),
    ),
  );
  assert.deepEqual(updates.map((r) => r.status).sort(), [200, 409]);
  await employee.send(duplicatePath + "/submit", { version: 2 });
  const reviewed = await reviewer.send(duplicatePath + "/approve", {
    version: 3,
  });
  const lineIds = reviewed.lines.map((l) => l.id);
  await logistics.send(duplicatePath + "/lines/comment", {
    version: 4,
    lineIds,
    message: "Inspected",
  });
  await manager.send(
    duplicatePath + "/lines/cancel",
    { version: 5, lineIds, message: "All lines" },
    422,
  );
  const reduced = await manager.send(duplicatePath + "/lines/cancel", {
    version: 5,
    lineIds: [lineIds[1]],
    message: "Duplicate",
  });
  assert.equal(String(reduced.total), "33.89");
  const delivered = await logistics.send(duplicatePath + "/receive-all", {
    version: 6,
    date,
  });
  assert.equal(delivered.status, "RECEIVED");
  assert.equal(String(delivered.lines[1]!.received), "0");
  assert.equal(delivered.lines[0]!.comment, "Inspected");
  const available = await employee.agent
    .get(base + "?status=APPROVED&orderNumber=" + first.orderNumber)
    .expect(200);
  assert.equal(available.body.meta.total, 1);
  for (const c of [employee, reviewer, other, logistics, manager])
    await c.send("/api/v1/auth/logout", {}, 204);
  console.log(
    "Purchase orders passed including numbering, duplicate rollback, concurrent creation, permissions, workflow, pricing, receiving, reversals and audit history.",
  );
}
