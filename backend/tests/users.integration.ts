import assert from "node:assert/strict";
import { randomUUID } from "node:crypto";
import request from "supertest";
import type { Express } from "express";
import type { Database } from "../src/lib/db.js";

export async function checkUsers(
  app: Express,
  db: Database,
  origin: string,
  password: string,
) {
  const path = "/api/v1/users";
  async function login(username: string, secret: string, status = 200) {
    const agent = request.agent(app);
    const csrf = await agent.get("/api/v1/auth/csrf").expect(200);
    const result = await agent
      .post("/api/v1/auth/login")
      .set("Origin", origin)
      .set("X-CSRF-Token", csrf.body.data.csrfToken)
      .send({ username, password: secret })
      .expect(status);
    return {
      agent,
      post: (url: string, body: object) =>
        agent
          .post(url)
          .set("Origin", origin)
          .set("X-CSRF-Token", result.body.data.csrfToken)
          .send(body),
    };
  }
  const admin = await login("DEMO10", password);
  const self = await db.user.findUniqueOrThrow({
    where: { username: "DEMO10" },
    select: { id: true, version: true, displayName: true, departmentId: true },
  });
  const { id, ...profile } = self;
  await admin.post(path + "/" + id, { ...profile, active: false }).expect(409);
  const [first, second] = await db.department.findMany({
    where: { active: true },
    take: 2,
  });
  assert(first && second);
  const input = {
    username: "QA_" + randomUUID(),
    displayName: "Test Employee",
    departmentId: first.id,
    password: randomUUID(),
  };
  await admin.post(path, { ...input, password: "short" }).expect(400);
  await admin.post(path, { ...input, roles: ["ADMINISTRATOR"] }).expect(400);
  await admin.post(path, { ...input, departmentId: 2147483647 }).expect(422);
  const account = (await admin.post(path, input).expect(201)).body.data;
  assert(!JSON.stringify(account).includes("password"));
  await admin.post(path, input).expect(409);
  const url = path + "/" + account.id;
  const employee = await login(input.username, input.password);
  await employee.agent.get(path).expect(403);
  await employee.post(path, input).expect(403);
  const edit = {
    displayName: "Transferred Employee",
    departmentId: second.id,
    active: true,
    version: account.version,
  };
  await employee.post(url, edit).expect(403);
  await admin.post(url, edit).expect(200);
  await admin.post(url, edit).expect(409);
  await employee.agent.get("/api/v1/auth/me").expect(401);
  const transferred = await login(input.username, input.password);
  await admin.post(url, { ...edit, active: false, version: 2 }).expect(200);
  await login(input.username, input.password, 401);
  const page = await admin.agent
    .get(path)
    .query({ search: input.username, status: "inactive" })
    .expect(200);
  assert.equal(page.body.meta.total, 1);
  assert.deepEqual(
    page.body.data[0].roles.map((r: { role: { name: string } }) => r.role.name),
    ["EMPLOYEE"],
  );
  await admin.post(url, { ...edit, version: 3 }).expect(200);
  await transferred.agent.get("/api/v1/auth/me").expect(401);
  const restored = await login(input.username, input.password);
  await admin.post(url, { ...edit, active: false, version: 4 }).expect(200);
  await restored.agent.get("/api/v1/auth/me").expect(401);
  const events = await db.auditLog.findMany({
    where: {
      action: { startsWith: "USER_" },
      detail: { path: "$.username", equals: input.username },
    },
    orderBy: { id: "asc" },
  });
  assert.deepEqual(
    events.map((e) => e.action),
    [
      "USER_CREATE",
      "USER_UPDATE",
      "USER_DEACTIVATE",
      "USER_REACTIVATE",
      "USER_DEACTIVATE",
    ],
  );
  assert(!JSON.stringify(events).includes(input.password));
  console.log(
    "User management, permissions, stale changes, sessions and audit passed.",
  );
}
