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
  const change = "/api/v1/auth/change-password",
    reset = "/api/v1/auth/reset-password",
    recover = "/api/v1/auth/recover";
  const next = randomUUID(),
    final = randomUUID();
  const update = { currentPassword: input.password, password: next };
  const issue = { id: account.id, version: 4, currentPassword: password };
  await restored
    .post(reset, { ...issue, currentPassword: input.password })
    .expect(403);
  await restored
    .post(change, { ...update, currentPassword: "wrong" })
    .expect(422);
  await restored.post(change, { ...update, password: "weak" }).expect(400);
  await restored.post(change, update).expect(204);
  await restored.agent.get("/api/v1/auth/me").expect(401);
  await login(input.username, input.password, 401);
  const changed = await login(input.username, next);
  await admin.post(reset, { ...issue, id: self.id }).expect(403);
  await admin.post(reset, { ...issue, currentPassword: "wrong" }).expect(422);
  const expired = (await admin.post(reset, issue).expect(200)).body.data.code;
  await changed.agent.get("/api/v1/auth/me").expect(401);
  await login(input.username, next, 401);
  await db.user.update({
    where: { id: account.id },
    data: { recoveryExpires: new Date(0) },
  });
  await admin.post(recover, { code: expired, password: final }).expect(422);
  async function issueCode(version: number): Promise<string> {
    return (await admin.post(reset, { ...issue, version }).expect(200)).body
      .data.code;
  }
  const replaced = await issueCode(5);
  const code = await issueCode(6);
  await admin.post(recover, { code: replaced, password: final }).expect(422);
  const attempt = () => admin.post(recover, { code, password: final });
  const responses = await Promise.all([attempt(), attempt()]);
  assert.deepEqual(responses.map((r) => r.status).sort(), [204, 422]);
  await attempt().expect(422);
  await login(input.username, final);
  const revoked = await issueCode(7);
  await admin.post(url, { ...edit, active: false, version: 8 }).expect(200);
  await admin.post(recover, { code: revoked, password: final }).expect(422);
  await admin.post(reset, { ...issue, version: 9 }).expect(409);
  await login(input.username, final, 401);
  const qa = { ...input, username: "QA_" + randomUUID() };
  const target = (await admin.post(path, qa).expect(201)).body.data;
  const access = path + "/" + target.id + "/access";
  const original = await login(qa.username, qa.password);
  const requestAccess = {
    version: 1,
    roles: ["EMPLOYEE", "LOGISTICS"],
    grants: ["customers.manage"],
    currentPassword: password,
  };
  await original.agent.get(path + "/roles?userId=" + target.id).expect(403);
  await original.agent.get("/api/v1/customers").expect(403);
  await original
    .post(access, { ...requestAccess, currentPassword: qa.password })
    .expect(403);
  await admin.agent.get(path + "/roles?userId=" + target.id).expect(200);
  await admin.post(path + "/" + id + "/access", requestAccess).expect(403);
  await admin.post(access, { ...requestAccess, roles: ["SALES"] }).expect(400);
  await admin
    .post(access, { ...requestAccess, grants: ["users.manage"] })
    .expect(400);
  await admin
    .post(access, { ...requestAccess, grants: ["shipments.manage"] })
    .expect(422);
  await admin
    .post(access, { ...requestAccess, currentPassword: "wrong" })
    .expect(422);
  await admin.post(access, requestAccess).expect(204);
  await admin.post(access, requestAccess).expect(409);
  await original.agent.get("/api/v1/auth/me").expect(401);
  const granted = await login(qa.username, qa.password);
  const effective = (await granted.agent.get("/api/v1/auth/me").expect(200))
    .body.data.permissions;
  assert(
    effective.includes("shipments.manage") &&
      effective.includes("customers.manage") &&
      !effective.includes("roles.manage"),
  );
  await granted.agent.get("/api/v1/customers").expect(200);
  await granted.agent.get("/api/v1/quotations").expect(403);
  await admin
    .post(access, {
      ...requestAccess,
      version: 2,
      roles: ["EMPLOYEE"],
      grants: [],
    })
    .expect(204);
  await granted.agent.get("/api/v1/auth/me").expect(401);
  const removed = await login(qa.username, qa.password);
  await removed.agent.get("/api/v1/customers").expect(403);
  const history = await db.auditLog.findMany({
    where: {
      action: "USER_ACCESS_CHANGED",
      detail: { path: "$.username", equals: qa.username },
    },
  });
  assert.equal(history.length, 2);
  assert(!JSON.stringify(history).includes(password));
  await admin
    .post(path + "/" + target.id, { ...edit, active: false, version: 3 })
    .expect(200);
  console.log(
    "Role assignment, grants, revocation, authorization and audit passed.",
  );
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
      "USER_PASSWORD_CHANGED",
      "USER_PASSWORD_RESET",
      "USER_PASSWORD_RESET",
      "USER_PASSWORD_RESET",
      "USER_PASSWORD_RECOVERED",
      "USER_PASSWORD_RESET",
      "USER_DEACTIVATE",
    ],
  );
  for (const secret of [
    input.password,
    next,
    final,
    code,
    replaced,
    revoked,
    expired,
  ])
    assert(!JSON.stringify(events).includes(secret));
  console.log(
    "User management, permissions, stale changes, sessions and audit passed.",
  );
}
