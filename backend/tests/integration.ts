import { initializeRouting } from "../src/modules/departments/companyApproval.js";
import { checkUsers } from "./users.integration.js";
import { checkShipments } from "./shipments.integration.js";
import { checkQuotations } from "./quotations.integration.js";
import sharp from "sharp";
import {
  checkCustomers,
  checkOrders,
  checkGeneralApprovals,
  checkLinkedWorkflows,
  checkRates,
} from "./orders.integration.js";
import assert from "node:assert/strict";
import request from "supertest";
import { readConfig } from "../src/config/env.js";
import { database } from "../src/lib/db.js";
import { createApp } from "../src/app.js";

const config = readConfig(process.env);
const url = new URL(config.DATABASE_URL);
if (
  config.NODE_ENV !== "test" ||
  url.pathname !== "/procura_test" ||
  !["localhost", "127.0.0.1"].includes(url.hostname) ||
  !process.env.SEED_PASSWORD
)
  throw new Error("A separate local procura_test database is required.");
const db = database(config.DATABASE_URL);
const { app, store } = createApp(config, db);
const origin = config.FRONTEND_ORIGIN;
const password = process.env.SEED_PASSWORD;
async function check() {
  await request(app).get("/api/v1/ready").expect(200);
  await request(app).get("/api/v1/users").expect(401);
  await request(app).get("/api/v1/auth/me").expect(401);
  await request(app).get("/api/v1/unknown").expect(404);
  await request(app)
    .post("/api/v1/auth/login")
    .set("Origin", "https://example.invalid")
    .expect(403);
  const agent = request.agent(app);
  const csrf = await agent
    .get("/api/v1/auth/csrf")
    .set("Origin", origin)
    .expect("Access-Control-Allow-Origin", origin)
    .expect(200);
  const token = csrf.body.data.csrfToken;
  const login = (username: string) =>
    agent
      .post("/api/v1/auth/login")
      .set("Origin", origin)
      .set("X-CSRF-Token", token)
      .send({ username, password });
  await agent
    .post("/api/v1/auth/login")
    .set("Origin", origin)
    .send({})
    .expect(403);
  await agent
    .post("/api/v1/auth/login")
    .set("Origin", origin)
    .set("X-CSRF-Token", token)
    .send({ payload: "a".repeat(20000) })
    .expect(413);
  await agent
    .post("/api/v1/auth/login")
    .set("Origin", origin)
    .set("X-CSRF-Token", token)
    .send({ username: "DEMO01", password, role: "ADMINISTRATOR" })
    .expect(400);
  await agent
    .post("/api/v1/auth/login")
    .set("Origin", origin)
    .set("X-CSRF-Token", token)
    .send({ username: "DEMO01", password: "incorrect" })
    .expect(401);
  const logged = await login("DEMO01").expect(200);
  const cookie = logged.headers["set-cookie"]?.[0];
  assert(cookie);
  assert(cookie.includes("HttpOnly") && cookie.includes("SameSite=Lax"));
  assert(
    cookie !== csrf.headers["set-cookie"]?.[0] &&
      token !== logged.body.data.csrfToken,
  );
  const me = await agent.get("/api/v1/auth/me").expect(200);
  assert.equal(me.body.data.username, "DEMO01");
  assert(!JSON.stringify(me.body).includes("password"));
  await agent.get("/api/v1/users").expect(403);
  await agent.get("/api/v1/audit-log").expect(403);
  await request(app).get("/api/v1/settings/company").expect(401);
  await agent.get("/api/v1/settings/company").expect(200);
  await agent
    .post("/api/v1/settings/documents")
    .set("Origin", origin)
    .set("X-CSRF-Token", logged.body.data.csrfToken)
    .send({})
    .expect(403);

  await agent
    .post("/api/v1/auth/logout")
    .set("Origin", origin)
    .set("X-CSRF-Token", token)
    .send({})
    .expect(403);
  await agent
    .post("/api/v1/auth/logout")
    .set("Origin", origin)
    .set("X-CSRF-Token", logged.body.data.csrfToken)
    .send({})
    .expect(204);
  await request(app)
    .get("/api/v1/auth/me")
    .set("Cookie", cookie.split(";")[0]!)
    .expect(401);
  const admin = request.agent(app);
  const session = await admin.get("/api/v1/auth/csrf").expect(200);
  const result = await admin
    .post("/api/v1/auth/login")
    .set("Origin", origin)
    .set("X-CSRF-Token", session.body.data.csrfToken)
    .send({ username: "DEMO10", password })
    .expect(200);
  const settings = "/api/v1/settings/";
  const post = (key: string, version: number, value: object) =>
    admin
      .post(settings + key)
      .set("Origin", origin)
      .set("X-CSRF-Token", result.body.data.csrfToken)
      .send({ version, value });
  const profile = (await admin.get(settings + "company").expect(200)).body.data;
  const templates = (await admin.get(settings + "documents").expect(200)).body
    .data;
  await post("company", profile.version, {
    ...profile.value,
    name: " ",
  }).expect(400);
  await post("company", profile.version, {
    ...profile.value,
    locations: [{ label: "Main laboratory", address: "Test" }],
  }).expect(400);
  await post("company", profile.version, {
    ...profile.value,
    logo: "data:image/png;base64,ZmFrZQ==",
  }).expect(422);
  await post("documents", templates.version, {
    ...templates.value,
    en: { ...templates.value.en, subject: "Subject\nBcc: test" },
  }).expect(400);
  await post("documents", templates.version, {
    ...templates.value,
    language: "de",
  }).expect(400);
  const logo = await sharp({
    create: { width: 1280, height: 480, channels: 3, background: "white" },
  })
    .jpeg()
    .toBuffer();
  const saved = (
    await post("company", profile.version, {
      ...profile.value,
      name: "Temporary company",
      logo: "data:image/jpeg;base64," + logo.toString("base64"),
    }).expect(200)
  ).body.data;
  try {
    assert.equal(saved.updatedBy.username, "DEMO10");
    assert.match(saved.value.logo, /^data:image\/png;base64,/);
    const image = await sharp(
      Buffer.from(saved.value.logo.split(",")[1], "base64"),
    ).metadata();
    assert.equal(image.width, 640);
    assert.equal(image.height, 240);
    await post("company", profile.version, profile.value).expect(409);
    const docs = (
      await post("documents", templates.version, {
        ...templates.value,
        language: "en",
        en: { ...templates.value.en, message: "Test message" },
      }).expect(200)
    ).body.data;
    try {
      assert.equal(
        (await admin.get(settings + "documents")).body.data.value.en.message,
        "Test message",
      );
      const audit = await db.auditLog.findFirstOrThrow({
        where: { action: "DOCUMENT_SETTINGS_UPDATED" },
        orderBy: { id: "desc" },
      });
      assert.deepEqual(audit.detail, { version: docs.version });
    } finally {
      await post("documents", docs.version, templates.value).expect(200);
    }
  } finally {
    await post("company", saved.version, profile.value).expect(200);
  }
  await admin.get("/api/v1/users?pageSize=500").expect(400);
  const users = await admin.get("/api/v1/users?pageSize=2").expect(200);
  assert.equal(users.body.data.length, 2);
  assert.ok(users.body.data[0].roles[0].role.permissions.length);
  const events = await admin.get("/api/v1/audit-log?pageSize=1").expect(200);
  assert.ok(events.body.meta.total > 0);
  assert.equal("detail" in events.body.data[0], false);
  for (const direction of ["asc", "desc"]) {
    const path = "/api/v1/audit-log?pageSize=1&direction=" + direction;
    const first = (await admin.get(path).expect(200)).body.data[0];
    const second = (await admin.get(path + "&page=2").expect(200)).body.data[0];
    const delta =
      Date.parse(first.createdAt) - Date.parse(second.createdAt) ||
      first.id - second.id;
    assert(direction === "asc" ? delta < 0 : delta > 0);
  }
  await admin.get("/api/v1/audit-log?direction=invalid").expect(400);
  await admin.get("/api/v1/audit-log?pageSize=101").expect(400);

  assert(!JSON.stringify(users.body).includes("password"));
  await admin
    .post("/api/v1/auth/logout")
    .set("Origin", origin)
    .set("X-CSRF-Token", result.body.data.csrfToken)
    .send({})
    .expect(204);
  console.log(
    "MySQL integration passed: readiness, validation, origin, CSRF, authentication, authorization, pagination, logout and session invalidation.",
  );
}
try {
  await check();
  await checkUsers(app, db, origin, password);
  // Each suite has its own application and request quota.
  const shipmentDb = database(config.DATABASE_URL);
  const shipments = createApp(config, shipmentDb);
  try {
    await checkShipments(shipments.app, shipmentDb, origin, password);
  } finally {
    await shipments.store.shutdown();
  }
  const quoteDb = database(config.DATABASE_URL);
  const quotes = createApp(config, quoteDb);
  try {
    await checkQuotations(quotes.app, quoteDb, origin, password);
  } finally {
    await quotes.store.shutdown();
  }
  const customerDb = database(config.DATABASE_URL);
  const customers = createApp(config, customerDb);
  try {
    await checkCustomers(customers.app, customerDb, origin, password);
  } finally {
    await customers.store.shutdown();
  }
  const orderDb = database(config.DATABASE_URL);
  const orders = createApp(config, orderDb);
  try {
    const data = await checkOrders(orders.app, orderDb, origin, password);
    const linkedDb = database(config.DATABASE_URL);
    const linked = createApp(config, linkedDb);
    try {
      await checkLinkedWorkflows(linked.app, linkedDb, origin, password, data);
    } finally {
      await linked.store.shutdown();
    }
    const pooled = createApp(config, database(config.DATABASE_URL));
    const original = await orderDb.companyApproval.findUniqueOrThrow({
      where: { id: 1 },
    });
    try {
      await orderDb.companyApproval.update({
        where: { id: 1 },
        data: { version: 0 },
      });
      await initializeRouting(orderDb, "DEMO02,DEMO04,DEMO03");
      await initializeRouting(orderDb, "ignored after import");
      await checkGeneralApprovals(pooled.app, orderDb, origin, password, data);
    } finally {
      await orderDb.companyApproval.update({
        where: { id: 1 },
        data: original,
      });
      await pooled.store.shutdown();
    }
    const rateDb = database(config.DATABASE_URL);
    const rates = createApp(config, rateDb);
    try {
      await checkRates(rates.app, rateDb, origin, password, data);
    } finally {
      await rates.store.shutdown();
    }
  } finally {
    await orders.store.shutdown();
  }
} catch (e) {
  console.error(
    "Integration failure:",
    e instanceof Error ? e.message.split("\n")[0] : "Unknown error",
  );
  process.exitCode = 1;
} finally {
  await store.shutdown();
}
