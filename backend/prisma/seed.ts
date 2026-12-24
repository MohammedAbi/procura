import { readConfig } from "../src/config/env.js";
import { database } from "../src/lib/db.js";
import type { RoleName } from "../src/generated/prisma/client.js";
import { hashPassword } from "../src/modules/auth/password.js";

const permissions: Record<RoleName, string[]> = {
  EMPLOYEE: ["orders.create", "orders.read.own", "orders.submit.own"],
  APPROVER: ["orders.review.department", "orders.approve.department"],
  PURCHASING_MANAGER: ["orders.manage", "receipts.reverse", "suppliers.manage"],
  LOGISTICS: ["receipts.create", "shipments.manage"],
  SALES: ["quotations.manage", "customers.manage"],
  ADMINISTRATOR: ["users.read", "roles.read", "audit.read"],
};
const suppliers = [
  "Nordvik Analytical",
  "Fjordlab Instruments",
  "Arctic Metrology",
  "Vestfjord Supply",
  "Polar Service",
  "Skagerak Scientific",
  "Bergdal Analysis",
  "Havstrand Equipment",
  "Nordlys Calibration",
  "Sandvik Labware",
  "Fjellheim Technical",
  "Sundby Chemicals",
  "Boreal Testing",
  "Solstrand Instruments",
  "Vikdal Precision",
];
const departments = [
  "Petroleum",
  "Troubleshooting",
  "Environmental",
  "Administration",
  "Logistics",
  "Instrumentation",
];
const people: [string, RoleName, number][] = [
  ["Liv Dale", "EMPLOYEE", 0],
  ["Erik Hansen", "APPROVER", 0],
  ["Nora Strand", "PURCHASING_MANAGER", 3],
  ["Jon Moe", "APPROVER", 1],
  ["Ida Berg", "EMPLOYEE", 1],
  ["Eva Vik", "EMPLOYEE", 2],
  ["Arne Sund", "SALES", 3],
  ["Marit Holm", "LOGISTICS", 4],
  ["Ola Lund", "EMPLOYEE", 5],
  ["Sara Bakke", "ADMINISTRATOR", 3],
];

async function seed() {
  const config = readConfig(process.env);
  const url = new URL(config.DATABASE_URL);
  const password = process.env.SEED_PASSWORD;
  if (
    config.NODE_ENV === "production" ||
    url.pathname !== "/procura_" + config.NODE_ENV ||
    !["localhost", "127.0.0.1"].includes(url.hostname) ||
    !password ||
    password.length < 16
  )
    throw new Error("Local seed settings required");
  const db = database(config.DATABASE_URL);
  try {
    const users: {
      username: string;
      displayName: string;
      passwordHash: string;
      department: string;
      role: RoleName;
    }[] = [];
    for (const [i, [name, role, dept]] of people.entries()) {
      const username = "DEMO" + String(i + 1).padStart(2, "0");
      users.push({
        username,
        displayName: name,
        passwordHash: await hashPassword(password),
        department: departments[dept]!,
        role,
      });
    }
    await db.$transaction(
      async (tx) => {
        for (const name of suppliers)
          await tx.supplier.upsert({
            where: { name },
            create: { name },
            update: {},
          });
        const day = new Date("2026-12-01");
        const rates = {
          NOK: "1",
          GBP: "13.6",
          EUR: "11.7",
          USD: "10.5",
          SEK: "1.02",
          DKK: "1.57",
        };
        for (const currency of Object.keys(rates) as (keyof typeof rates)[])
          await tx.exchangeRate.upsert({
            where: { currency_day: { currency, day } },
            create: { currency, day, rate: rates[currency] },
            update: {},
          });
        for (const name of departments)
          await tx.department.upsert({
            where: { name },
            update: {},
            create: { name },
          });
        for (const name of Object.keys(permissions) as RoleName[]) {
          for (const code of permissions[name])
            await tx.permission.upsert({
              where: { code },
              update: {},
              create: { code },
            });
          await tx.role.upsert({
            where: { name },
            update: {},
            create: {
              name,
              permissions: {
                create: permissions[name].map((code) => ({
                  permission: { connect: { code } },
                })),
              },
            },
          });
        }
        for (const { role, department, ...user } of users) {
          const names =
            role === "EMPLOYEE" ? [role] : ["EMPLOYEE" as const, role];
          await tx.user.upsert({
            where: { username: user.username },
            update: {},
            create: {
              ...user,
              department: { connect: { name: department } },
              roles: {
                create: names.map((name) => ({ role: { connect: { name } } })),
              },
            },
          });
        }
      },
      { timeout: 20000 },
    );
    console.log("Demo departments, roles and users are available.");
  } finally {
    await db.$disconnect();
  }
}
seed().catch((e) => {
  console.error(
    "Seed failed. Verify local database, migrations and seed settings.",
    e.code ?? e.name,
  );
  process.exitCode = 1;
});
