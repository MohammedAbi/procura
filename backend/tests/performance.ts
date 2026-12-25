// Run only against a disposable, separately seeded MySQL instance.
import assert from "node:assert/strict";
import request from "supertest";
import { createApp } from "../src/app.js";
import { readConfig } from "../src/config/env.js";
import { database } from "../src/lib/db.js";

const config = readConfig(process.env);
const url = new URL(config.DATABASE_URL);
const password = process.env.SEED_PASSWORD;
if (
  config.NODE_ENV !== "test" ||
  url.hostname !== "127.0.0.1" ||
  url.pathname !== "/procura_test" ||
  url.port !== "33479" ||
  url.username !== "bench" ||
  !password
)
  throw Error("Use the isolated benchmark instance on port 33479.");
const db = database(config.DATABASE_URL);
const paths = [
  "purchase-orders?status=APPROVED&pageSize=25",
  "quotations?status=ACCEPTED",
  "shipments?status=SHIPPED",
  "audit-log?document=QT95000",
];
async function prepare() {
  const user = await db.user.findUniqueOrThrow({
    where: { username: "DEMO08" },
  });
  const vendor = await db.supplier.findFirstOrThrow();
  const customer = await db.customer.findFirstOrThrow();
  assert.equal(
    await db.purchaseOrder.count(),
    0,
    "Use a fresh benchmark database",
  );
  const roles = await db.role.findMany({
    where: { name: { in: ["LOGISTICS", "SALES", "ADMINISTRATOR"] } },
  });
  assert.equal(roles.length, 3);
  const values = (n: number) =>
    JSON.stringify(Array.from({ length: n }, (_, i) => i + 1));
  await db.$transaction(
    async (tx) => {
      for (let i = 0; i < 20; i++) {
        const role = roles.find(
          (r) =>
            r.name ===
            ["LOGISTICS", "SALES", "LOGISTICS", "ADMINISTRATOR"][i % 4],
        )!;
        await tx.user.create({
          data: {
            username: "LOAD" + i,
            displayName: "Benchmark " + i,
            departmentId: user.departmentId,
            passwordHash: user.passwordHash,
            roles: { create: { roleId: role.id } },
          },
        });
      }
      await tx.$executeRaw`INSERT INTO PurchaseOrder
 (id,sequence,orderNumber,requestId,status,creatorId,updatedById,departmentId,supplierId,category,description,details,currency,subtotal,discount,total,nok,updatedAt)
 SELECT 90000+n,90000+n,concat('PO',90000+n),UUID(),IF(n%4=0,'RECEIVED','APPROVED'),${user.id},${user.id},${user.departmentId},${vendor.id},'Calibration',concat('Viscosity analysis ',n),JSON_OBJECT('supplierRef','Lab','justification',repeat('Internal test ',30),'message',repeat('Sample ',20)),'NOK',500,0,500,500,NOW()
 FROM JSON_TABLE(${values(10000)},'$[*]' COLUMNS(n INT PATH '$')) t`;
      await tx.$executeRaw`INSERT INTO PurchaseOrderLine (orderId,number,code,description,unit,quantity,price,discount,total,package,comment,updatedAt)
 SELECT id,1,'LAB','Analysis','sample',5,100,0,500,'','',NOW() FROM PurchaseOrder`;
      await tx.$executeRaw`INSERT INTO Quotation
 (id,number,status,creatorId,customerId,customerName,departmentId,contact,email,address,reference,issued,validUntil,turnaround,terms,currency,description,comments,reason,total,updatedAt)
 SELECT id,concat('QT',id),IF(id%3=0,'SENT','ACCEPTED'),creatorId,${customer.id},'Example customer',departmentId,'Test','test@example.invalid','Oslo',orderNumber,CURDATE(),CURDATE()+INTERVAL 30 DAY,'10 days','30 days','NOK',description,'Test','',total,NOW() FROM PurchaseOrder`;
      await tx.$executeRaw`INSERT INTO QuotationLine (quotationId,position,code,analysis,method,description,quantity,unit,price,discount,total)
 SELECT orderId,1,code,'Viscosity','Test',description,quantity,unit,price,discount,total FROM PurchaseOrderLine`;
      await tx.$executeRaw`INSERT INTO Shipment
 (id,number,requestId,status,creatorId,departmentId,sender,senderAddress,company,contact,address,postalCode,city,country,telephone,email,carrier,method,tracking,shippingDate,description,handling,lims,comments,currency,updatedAt)
 SELECT id,concat('SH',id),UUID(),IF(id%2=0,'SHIPPED','READY'),creatorId,departmentId,'Lab','Oslo','Supplier','Test','Test road','0010','Oslo','Norway','','','Bring','Express',orderNumber,CURDATE(),description,'Upright','',repeat('Internal ',25),'NOK',NOW() FROM PurchaseOrder WHERE id<=95000`;
      await tx.$executeRaw`INSERT INTO ShipmentPackage (shipmentId,position,description,sampleId,quantity,weight,unit,reference)
 SELECT id,1,description,number,5,2,'kg','Box' FROM Shipment WHERE id>90000`;
      await tx.$executeRaw`INSERT INTO AuditLog (action,actorId,orderId,shipmentId,quotationNumber,detail,createdAt)
 SELECT IF(n<=4,'QUOTATION_CREATE',IF(n<=8,'SUBMIT','SHIPMENT_CREATE')),creatorId,IF(n BETWEEN 5 AND 8,id,NULL),IF(n>8,90001+MOD(id,5000),NULL),IF(n<=4,concat('QT',id),NULL),
 IF(n<=4,JSON_OBJECT('number',concat('QT',id),'quotationId',id,'revision',1),JSON_OBJECT('version',n)),NOW()-INTERVAL (id+n) SECOND
 FROM PurchaseOrder CROSS JOIN JSON_TABLE(${values(10)},'$[*]' COLUMNS(n INT PATH '$')) t`;
    },
    { timeout: 120000 },
  );
}
async function measure() {
  const { app, store } = createApp(config, db);
  try {
    const clients = [];
    for (let i = 0; i < 20; i++) {
      const a = request.agent(app);
      const token = (await a.get("/api/v1/auth/csrf").expect(200)).body.data
        .csrfToken;
      await a
        .post("/api/v1/auth/login")
        .set("Origin", config.FRONTEND_ORIGIN)
        .set("X-CSRF-Token", token)
        .send({ username: "LOAD" + i, password })
        .expect(200);
      clients.push(a);
    }
    const results = paths.map(() => [] as { ms: number; bytes: number }[]);
    // Six waves fit the normal IP limit including login and CSRF requests.
    for (let round = 0; round < 6; round++) {
      await Promise.all(
        clients.map(async (a, i) => {
          const k = i % 4;
          const start = performance.now();
          const response = await a.get("/api/v1/" + paths[k]).expect(200);
          const ms = performance.now() - start;
          const rows = response.body.data.rows ?? response.body.data;
          assert.equal(rows.length, k === 3 ? 4 : 25);
          if (round)
            results[k]!.push({ ms, bytes: Buffer.byteLength(response.text) });
        }),
      );
    }
    for (const [i, items] of results.entries()) {
      items.sort((a, b) => a.ms - b.ms);
      const percentile = (p: number) =>
        Math.round(items[Math.ceil(p * items.length) - 1]!.ms);
      console.log(paths[i], {
        requests: items.length,
        medianMs: percentile(0.5),
        p95Ms: percentile(0.95),
        bytes: items[0]!.bytes,
      });
    }
  } finally {
    await store.shutdown();
  }
}
try {
  if (process.argv.includes("--prepare")) await prepare();
  console.log(
    await Promise.all([
      db.purchaseOrder.count(),
      db.quotation.count(),
      db.shipment.count(),
      db.auditLog.count(),
    ]),
  );
  console.log(
    await db.$queryRaw`EXPLAIN ANALYZE SELECT id,company FROM Shipment WHERE status='SHIPPED' ORDER BY id LIMIT 25`,
  );
  await measure();
} finally {
  await db.$disconnect();
}
