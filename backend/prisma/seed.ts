import { seedShipments } from "./shipments.js";
import { seedQuotations } from "./quotations.js";
import { readConfig } from "../src/config/env.js";
import { database } from "../src/lib/db.js";
import { Prisma, type RoleName } from "../src/generated/prisma/client.js";
import { hashPassword } from "../src/modules/auth/password.js";

const permissions: Record<RoleName, string[]> = {
  EMPLOYEE: ["orders.create", "orders.read.own", "orders.submit.own"],
  APPROVER: ["orders.review.department", "orders.approve.department"],
  PURCHASING_MANAGER: [
    "orders.manage",
    "receipts.reverse",
    "suppliers.manage",
    "products.manage",
    "prices.manage",
    "rates.manage",
  ],
  LOGISTICS: ["receipts.create", "shipments.manage"],
  SALES: ["quotations.manage", "customers.manage"],
  ADMINISTRATOR: [
    "orders.read.all",
    "customers.manage",
    "settings.manage",
    "departments.manage",
    "products.manage",
    "prices.manage",
    "rates.manage",
    "users.read",
    "users.manage",
    "roles.read",
    "roles.manage",
    "audit.read",
  ],
};
const catalogue: [string, string, ...string[]][] = [
  [
    "External Laboratory Analysis",
    "Lubricant testing",
    "ICP in lube oil",
    "Viscosity at 40°C",
    "Water content",
    "FTIR oil analysis",
    "Particle count",
    "Sulphur analysis",
    "Density at 15°C",
  ],
  [
    "Laboratory Equipment",
    "Sample preparation",
    "Benchtop centrifuge",
    "Vortex mixer",
    "Pipette stand",
    "Vacuum pump",
    "Tube rack",
    "Precision balance",
    "Drying oven",
  ],
  [
    "Calibration",
    "Annual calibration",
    "Pressure gauge calibration",
    "Balance verification",
    "Temperature mapping",
    "Pipette calibration",
    "Flow meter test",
    "Thermometer certification",
    "Torque verification",
  ],
  [
    "Consumables",
    "Sampling supplies",
    "Glass vials",
    "Syringe filters",
    "Sample bottles",
    "Nitrile gloves",
    "Pipette tips",
    "Bottle caps",
    "Filter paper",
  ],
  [
    "Maintenance",
    "Instrument service",
    "Pump inspection",
    "Detector cleaning",
    "Seal replacement",
    "Leak testing",
    "Annual service",
    "Filter replacement",
    "Valve inspection",
  ],
  [
    "Chemicals",
    "Reference materials",
    "Buffer solution",
    "Conductivity standard",
    "Reference oil",
    "Cleaning solution",
    "Purified water",
    "Salt standard",
    "Certified gas mixture",
  ],
];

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

async function seedCustomers(tx: Prisma.TransactionClient) {
  const sales = await tx.user.findUniqueOrThrow({
    where: { username: "DEMO07" },
  });
  const customers = [
    "Havbris Energy",
    "Nordfjord Marine",
    "Vestdal Industries",
    "Bergvik Offshore",
    "Fjordvind Power",
    "Skogheim Materials",
    "Solstrand Shipping",
    "Polarfjord Systems",
    "Havstein Engineering",
    "Sundvik Chemicals",
    "Boreal Process",
    "Dalheim Water",
    "Kystlys Logistics",
    "Midtfjord Services",
    "Nordstrand Research",
  ];
  for (const [i, name] of customers.entries()) {
    const email = "customer" + (i + 1) + "@example.invalid";
    const address = "Testveien " + (i + 1);
    const organization = String(980000000 + i);
    const limsReference = "DEMO-C-" + (i + 1);
    if (
      await tx.customer.findFirst({
        where: { OR: [{ organization }, { limsReference }] },
        select: { id: true },
      })
    )
      continue;
    await tx.customer.upsert({
      where: { name },
      update: {},
      create: {
        name,
        limsReference,
        organization,
        vatRegistered: "YES",
        vatNumber: "NO" + (980000000 + i) + "MVA",
        address,
        postalCode: "4001",
        city: "Stavanger",
        country: "Norway",
        telephone: "",
        email,
        website: "",
        invoiceAddress: address + ", 4001 Stavanger",
        invoiceFormat: i % 2 ? "PDF" : "ELECTRONIC",
        invoiceEmail: email,
        electronicAddress: i % 2 ? "" : "DEMO-" + (i + 1),
        invoiceReference: "Accounts",
        currency: "NOK",
        paymentTerms: "30 days",
        requiresPoNumber: i % 2 === 0,
        contacts: [
          { name: people[i % people.length]![0], email, telephone: "" },
        ],
        addresses: [{ label: "Main office", address }],
        comments: "Fictional demo customer",
        createdById: sales.id,
        updatedById: sales.id,
      },
    });
  }
}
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
    if (process.argv.includes("--shipments-only")) {
      await db.$transaction(seedShipments, { timeout: 60000 });
      return;
    }
    if (process.argv.includes("--quotations-only")) {
      await db.$transaction(seedQuotations, { timeout: 60000 });
      return;
    }
    if (process.argv.includes("--customers-only")) {
      await db.$transaction(seedCustomers);
      return;
    }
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
        const contacts = [
          "Erik Hansen",
          "Liv Dale",
          "Nora Strand",
          "Jon Moe",
          "Eva Vik",
          "Ida Berg",
        ];
        const currencies = ["GBP", "NOK", "EUR", "USD", "SEK", "DKK"] as const;
        for (const [i, name] of suppliers.entries()) {
          const email = "orders" + i + "@example.invalid";
          const profile = {
            organization: String(990000000 + i),
            email,
            currency: currencies[i % currencies.length]!,
            contacts: [
              { name: contacts[i % contacts.length]!, email, telephone: "" },
            ],
          };
          await tx.supplier.upsert({
            where: { name },
            create: { name, ...profile },
            update: {},
          });
          // Populate legacy demo rows only, preserving every register edit.
          await tx.supplier.updateMany({
            where: {
              name,
              version: 1,
              organization: null,
              email: "",
              contacts: { equals: Prisma.DbNull },
            },
            data: profile,
          });
        }
        const methods = [
          "ICP-OES",
          "ASTM D445",
          "ASTM D6304",
          "FTIR",
          "ISO 4406",
          "ASTM D4294",
          "ASTM D4052",
        ];
        const vendors = await tx.supplier.findMany({
          select: { id: true, name: true, currency: true },
        });
        for (const [i, [category, , ...items]] of catalogue.entries()) {
          const supplier = vendors.find((s) => s.name === suppliers[i]);
          for (const [j, name] of items.entries()) {
            const code = "LAB-" + (100 + i * 10 + j);
            const product = await tx.product.upsert({
              where: { code },
              update: {},
              create: {
                name,
                code,
                category,
                description: name,
                method: i === 0 ? methods[j]! : "",
                type:
                  i === 0
                    ? "LABORATORY_ANALYSIS"
                    : i === 2 || i === 4
                      ? "SERVICE"
                      : "PRODUCT",
                unit: i === 3 || i === 5 ? "pack" : i === 1 ? "pcs" : "service",
                suppliers: supplier
                  ? {
                      create: {
                        supplierId: supplier.id,
                        supplierCode: "REF-" + (100 + i * 10 + j),
                      },
                    }
                  : undefined,
              },
            });
            if (
              supplier &&
              product.version === 1 &&
              !(await tx.supplierPrice.count({
                where: { supplierId: supplier.id, productId: product.id },
              }))
            ) {
              await tx.supplierPrice.create({
                data: {
                  supplierId: supplier.id,
                  productId: product.id,
                  supplierCode: "REF-" + (100 + i * 10 + j),
                  unit: product.unit,
                  price: [25, 104, 100, 75, 50, 80, 120][j]! * (i + 1),
                  discount: j === 1 ? 5 : 0,
                  currency: supplier.currency,
                  validFrom: new Date("2026-01-01"),
                },
              });
            }
          }
        }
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
        for (const [i, name] of departments.entries()) {
          const department = await tx.department.upsert({
            where: { name },
            update: {},
            create: { name },
          });
          const code = ["PET", "TRB", "ENV", "ADM", "LOG", "INS"][i] + "-100";
          await tx.costCentre.upsert({
            where: { departmentId_code: { departmentId: department.id, code } },
            update: {},
            create: {
              departmentId: department.id,
              code,
              name: name + " operations",
            },
          });
        }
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
        await seedCustomers(tx);
        await seedQuotations(tx);
        await seedShipments(tx);
      },
      { timeout: 60000 },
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
