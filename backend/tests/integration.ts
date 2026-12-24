import { checkOrders } from "./orders.integration.js";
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
  await admin.get("/api/v1/users?pageSize=500").expect(400);
  const users = await admin.get("/api/v1/users?pageSize=2").expect(200);
  assert.equal(users.body.data.length, 2);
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
  await checkOrders(app, db, origin, password);
} catch (e) {
  console.error(
    "Integration failure:",
    e instanceof Error ? e.message.split("\n")[0] : "Unknown error",
  );
  process.exitCode = 1;
} finally {
  await store.shutdown();
}
