import { legacyReviewers } from "../src/modules/departments/companyApproval.js";
import { expect, it } from "vitest";
import { readConfig } from "../src/config/env.js";
import { hashPassword } from "../src/modules/auth/password.js";
import { verify } from "@node-rs/argon2";
import { randomBytes } from "node:crypto";
const valid = {
  NODE_ENV: "test",
  DATABASE_URL: "mysql://example:placeholder@localhost/procura_test",
  FRONTEND_ORIGIN: "http://localhost:5173",
  SESSION_SECRET: randomBytes(32).toString("hex"),
};
it("uses the default port", () => {
  expect(readConfig(valid).PORT).toBe(3001);
});
it.each([
  { SESSION_SECRET: "short" },
  { DATABASE_URL: "invalid" },
  { NODE_ENV: "production" },
  { FRONTEND_ORIGIN: "https://example.org/path" },
  { PORT: "99999" },
])("rejects unsafe or invalid settings", (change) => {
  expect(() => readConfig({ ...valid, ...change })).toThrow(
    "Invalid server configuration",
  );
});
it("salts each Argon2id hash independently", async () => {
  const password = randomBytes(32).toString("hex");
  const first = await hashPassword(password);
  expect(first).toMatch(/^\$argon2id\$/);
  expect(first).not.toBe(await hashPassword(password));
  expect(await verify(first, password)).toBe(true);
  expect(await verify(first, "wrong")).toBe(false);
});

it("accepts only an empty legacy setting or three distinct names", () => {
  expect(legacyReviewers.parse(undefined)).toEqual([]);
  expect(legacyReviewers.parse("one, two ,three")).toEqual([
    "one",
    "two",
    "three",
  ]);
});
it.each(["one,two", "one,two,ONE", "one,,three"])(
  "rejects invalid legacy reviewer list %s",
  (v) => {
    expect(legacyReviewers.safeParse(v).success).toBe(false);
  },
);
