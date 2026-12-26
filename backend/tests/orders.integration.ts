import { today } from "../src/modules/shipments/model.js";
import { externalOrder } from "../src/modules/purchase-orders/documents.js";
import { osloMonth } from "../src/modules/rates/service.js";
import assert from "node:assert/strict";
import { randomUUID } from "node:crypto";
import request from "supertest";
import type { Express } from "express";
import type { Database } from "../src/lib/db.js";
import {
  D,
  numberFor,
  type Order,
} from "../src/modules/purchase-orders/model.js";

const base = "/api/v1/purchase-orders";
function createClient(app: Express, origin: string, password: string) {
  return async function client(username: string) {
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
  };
}
export async function checkOrders(
  app: Express,
  db: Database,
  origin: string,
  password: string,
) {
  const client = createClient(app, origin, password);
  const employee = await client("DEMO01"),
    reviewer = await client("DEMO02"),
    other = await client("DEMO04"),
    logistics = await client("DEMO08"),
    admin = await client("DEMO10"),
    manager = await client("DEMO03");
  const day = new Date(osloMonth() + "-01");
  const key = { currency: "GBP" as const, day };
  await db.exchangeRate.upsert({
    where: { currency_day: key },
    create: { ...key, rate: "13.6" },
    update: { rate: "13.6" },
  });
  const suppliers = "/api/v1/suppliers";
  const company = {
    name: "Test " + randomUUID(),
    organization: String(Math.floor(100000000 + Math.random() * 900000000)),
    vatRegistered: "YES",
    vatNumber: "ignored",
    address: "Example Road",
    postalCode: "1234",
    city: "Bergen",
    country: "Norway",
    telephone: "",
    email: "lab@example.invalid",
    website: "",
    currency: "GBP",
    invoiceFormat: "PDF",
    invoiceEmail: "accounts@example.invalid",
    requiresPoNumber: true,
    invoiceReference: "Accounts payable",
    paymentTerms: "30 days",
    deliveryDays: 4,
    comments: "Internal",
    contacts: [
      { name: "A", telephone: "", email: "a@example.invalid" },
      { name: "B", telephone: "", email: "" },
    ],
    addresses: [{ label: "Dock", address: "Gate B" }],
  };
  await request(app).get(suppliers).expect(401);
  await employee.send(suppliers, company, 403);
  await manager.send(
    suppliers,
    { ...company, website: "javascript:alert(1)" },
    400,
  );
  await manager.send(
    suppliers,
    { ...company, updatedById: employee.user.id },
    400,
  );
  await manager.send(suppliers, { ...company, invoiceFormat: "FAX" }, 400);
  await manager.send(suppliers, { ...company, invoiceEmail: "invalid" }, 400);
  await manager.send(suppliers, { ...company, organization: "123" }, 422);
  await manager.send(
    suppliers,
    { ...company, country: "Germany", vatNumber: "" },
    422,
  );
  await manager.send(
    suppliers,
    { ...company, approvalStatus: "APPROVED" },
    400,
  );
  const supplier = await manager.send(suppliers, company, 201);
  const created = await db.supplier.findUniqueOrThrow({
    where: { id: supplier.id },
  });
  assert.equal(created.vatNumber, "NO" + company.organization + "MVA");
  assert.equal(created.approvalStatus, "PENDING");
  const supplierPath = suppliers + "/" + supplier.id;
  await manager.send(suppliers, company, 409);
  await manager.send(
    suppliers,
    { ...company, name: "Duplicate " + randomUUID() },
    409,
  );
  await manager.send(supplierPath, {
    ...company,
    version: 1,
    city: "Oslo",
    country: "Germany",
    vatNumber: "DE123456789",
    invoiceFormat: "ELECTRONIC",
    electronicAddress: "TEST-123",
  });
  await manager.send(supplierPath, { ...company, version: 1 }, 409);
  await employee.send(
    supplierPath + "/status",
    { version: 2, active: false },
    403,
  );
  await manager.send(supplierPath + "/status", { version: 2, active: false });
  const lookupSupplier = async () =>
    (
      await employee.agent.get(base + "/lookups").expect(200)
    ).body.data.suppliers.find((s: { id: number }) => s.id === supplier.id);
  assert.equal(await lookupSupplier(), undefined);
  await employee.send(
    base,
    { requestId: randomUUID(), supplierId: supplier.id },
    422,
  );
  await manager.send(supplierPath + "/status", { version: 3, active: true });
  const registry = await employee.agent.get(suppliers).expect(200);
  const savedSupplier = registry.body.data.find(
    (s: { id: number }) => s.id === supplier.id,
  );
  assert.equal(savedSupplier.vatNumber, "DE123456789");
  assert.equal(savedSupplier.updatedBy.username, "DEMO03");
  assert.ok(Date.parse(savedSupplier.updatedAt));
  assert.equal(savedSupplier.invoiceFormat, "ELECTRONIC");
  assert.equal(savedSupplier.electronicAddress, "TEST-123");
  assert.equal(savedSupplier.requiresPoNumber, true);
  assert.equal(savedSupplier.invoiceReference, "Accounts payable");
  assert.equal(savedSupplier.invoiceEmail, "accounts@example.invalid");
  const restoredSupplier = await lookupSupplier();
  assert.equal(restoredSupplier.contacts.length, 2);
  assert.equal(restoredSupplier.comments, undefined);
  assert.equal(restoredSupplier.addresses[0].label, "Dock");
  assert.equal(
    await db.auditLog.count({
      where: {
        action: { startsWith: "SUPPLIER_" },
        detail: { path: "$.supplierId", equals: supplier.id },
      },
    }),
    4,
  );
  const date = new Date().toISOString().slice(0, 10);
  await request(app).get(base).expect(401);
  const products = "/api/v1/products";
  const item = {
    code: "QC-" + randomUUID(),
    name: "Test analysis",
    description: "Test snapshot",
    category: "Calibration",
    unit: "service",
    type: "LABORATORY_ANALYSIS",
    method: "QC",
    suppliers: [{ supplierId: supplier.id, supplierCode: "QC" }],
  };
  await request(app).get(products).expect(401);
  await employee.send(products, item, 403);
  await manager.send(products, { ...item, active: true }, 400);
  await manager.send(
    products,
    { ...item, suppliers: [...item.suppliers, ...item.suppliers] },
    422,
  );
  const createdProduct = await manager.send(products, item, 201);
  const productPath = products + "/" + createdProduct.id;
  await admin.send(products, item, 409);
  await admin.send(products, { ...item, code: randomUUID() }, 409);
  await employee.send(
    productPath + "/status",
    { version: 1, active: false },
    403,
  );
  await manager.send(productPath + "/status", { version: 1, active: false });
  const findProduct = async () =>
    (
      await employee.agent.get(products + "?active=true").expect(200)
    ).body.data.find((p: { id: number }) => p.id === createdProduct.id);
  assert.equal(await findProduct(), undefined);
  await admin.send(productPath + "/status", { version: 2, active: true });
  assert.equal((await findProduct()).suppliers[0].supplierId, supplier.id);
  await manager.send(productPath, { ...item, version: 1 }, 409);
  const supplierId = supplier.id;
  assert.equal(
    (await employee.agent.get(suppliers + "/" + supplierId).expect(200)).body
      .data.name,
    company.name,
  );
  await employee.agent.get(suppliers + "/2147483647").expect(404);

  const departmentId = employee.user.department.id;
  const departments = "/api/v1/departments",
    centres = "/api/v1/cost-centres";
  const name = "Lab " + randomUUID();
  await request(app).get(departments).expect(401);
  await employee.send(departments, { name }, 403);
  const dept = await admin.send(departments, { name }, 201);
  await admin.send(departments, { name }, 409);
  const deptPath = departments + "/" + dept.id;
  await admin.send(deptPath, { name: name + " revised", version: 1 });
  await admin.send(deptPath, { name, version: 1 }, 409);
  await admin.send(
    departments + "/" + departmentId + "/status",
    { version: 1, active: false },
    409,
  );
  const input = {
    name: "Equipment",
    code: randomUUID(),
    departmentId: dept.id,
  };
  await employee.send(centres, input, 403);
  const centre = await admin.send(centres, input, 201);
  const centrePath = centres + "/" + centre.id;
  await admin.send(centres, input, 409);
  await admin.send(deptPath + "/status", { version: 2, active: false }, 409);
  await employee.send(
    base,
    { requestId: randomUUID(), departmentId, details: { centre: input.code } },
    422,
  );
  await admin.send(centrePath, { ...input, departmentId, version: 1 });
  await admin.send(deptPath + "/status", { version: 2, active: false });
  await admin.send(centres, input, 422);
  await admin.send(deptPath + "/status", { version: 3, active: true });
  assert.equal(
    await db.auditLog.count({
      where: {
        actorId: admin.user.id,
        action: "COST_CENTRE_EDIT",
        detail: { path: "$.id", equals: centre.id },
      },
    }),
    1,
  );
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
    details: { centre: input.code },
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
  assert.equal(first.costCentreId, centre.id);
  await admin.send(centrePath, { ...input, version: 2 }, 409);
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
  assert(
    !(
      "requestId" in list.body.data[0] ||
      "jobs" in list.body.data[0] ||
      "justification" in list.body.data[0].details
    ),
  );
  const approval = supplierPath + "/approval";
  const approve = {
    version: 4,
    approvalStatus: "APPROVED",
    decisionComment: "Checked",
  };
  await employee.send(path + "/submit", { version: 2 }, 422);
  await employee.send(approval, approve, 403);
  await manager.send(
    approval,
    { ...approve, approvalStatus: "REJECTED", decisionComment: " " },
    422,
  );
  await manager.send(approval, approve);
  await manager.send(approval, approve, 409);
  assert.equal((await lookupSupplier()).approvalStatus, "APPROVED");
  await admin.send(centrePath + "/status", { version: 2, active: false });
  await employee.send(path + "/submit", { version: 2 }, 422);
  await admin.send(centrePath + "/status", { version: 3, active: true });
  await employee.send(path + "/submit", { version: 2 });
  await manager.send(approval, {
    version: 5,
    approvalStatus: "SUSPENDED",
    decisionComment: "Review",
  });
  await reviewer.send(path + "/approve", { version: 3 }, 422);
  await manager.send(approval, { ...approve, version: 6 });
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
  await logistics.send(
    receive,
    { version: 6, date, items: [{ lineId, quantity: 0.01 }] },
    400,
  );
  const partial = await logistics.send(receive, {
    version: 6,
    date,
    items: [{ lineId, quantity: 1 }],
  });
  assert.equal(partial.status, "APPROVED");
  assert.equal(String(partial.lines[0]!.received), "1");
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
  const form = {
    ...data,
    details: {
      ...data.details,
      ourReference: "Alex Hansen",
      quotationReference: "Q-42",
      quotationDate: "2026-12-01",
      english: true,
    },
    requestId: randomUUID(),
    submit: false,
  };
  const pdf = Buffer.from(
    "%PDF-1.4\n1 0 obj\n<< /Type /Catalog >>\nendobj\nstartxref\n9\n%%EOF\n",
  );
  const upload = {
    name: "Supplier quote.pdf",
    content: pdf.toString("base64"),
  };

  const save = base + "/save";
  const missingCustomer = await employee.agent
    .post(save)
    .set("Origin", origin)
    .set("X-CSRF-Token", employee.token)
    .send({
      ...form,
      submit: true,
      details: { ...form.details, rechargeable: true, customerId: null },
    })
    .expect(422);
  assert.match(missingCustomer.body.error.message, /Customer Recharge/);
  for (const [field, label] of [
    ["category", "Product Category"],
    ["description", "Order Description"],
  ] as const) {
    const failed = await employee.agent
      .post(save)
      .set("Origin", origin)
      .set("X-CSRF-Token", employee.token)
      .send({ ...form, submit: true, [field]: "  " })
      .expect(422);
    assert.match(
      failed.body.error.message,
      new RegExp(label + " under Internal Information"),
    );
  }
  await employee.send(
    save,
    { ...form, uploads: [{ ...upload, name: "../test.pdf" }] },
    400,
  );
  await employee.send(
    save,
    { ...form, uploads: [{ ...upload, content: "ZmFrZQ==" }] },
    422,
  );
  const largePdf = Buffer.from(
    "%PDF-1.4\n%" + "a".repeat(600000) + "\n" + pdf.toString().slice(9),
  ).toString("base64");
  await employee.send(save, { ...form, uploads: Array(6).fill(upload) }, 400);
  const formDraft = await employee.send(
    save,
    {
      ...form,
      uploads: [upload, { ...upload, name: "old.pdf", content: largePdf }],
    },
    201,
  );
  assert.equal(formDraft.quotationFiles.length, 2);
  const fileId = formDraft.quotationFiles.find(
    (f: { name: string }) => f.name === upload.name,
  )!.id;
  const removeId = formDraft.quotationFiles.find(
    (f: { name: string }) => f.name === "old.pdf",
  )!.id;
  const attachments = base + "/" + formDraft.id + "/attachments";
  const fileUrl = attachments + "/" + fileId;
  await request(app).get(fileUrl).expect(401);
  await reviewer.agent.get(fileUrl).expect(404);
  assert.deepEqual((await admin.agent.get(fileUrl).expect(200)).body, pdf);
  const opened = await employee.agent.get(fileUrl).expect(200);
  assert.deepEqual(opened.body, pdf);
  assert.match(opened.headers["content-disposition"] ?? "", /^inline/);
  assert.equal("content" in formDraft.quotationFiles[0]!, false);
  await employee.send(
    save,
    {
      ...form,
      id: formDraft.id,
      version: formDraft.version,
      removeFiles: [randomUUID()],
    },
    422,
  );

  const formEdit = {
    ...form,
    id: formDraft.id,
    removeFiles: [removeId],
    version: formDraft.version,
    lines: [{ ...data.lines[0], id: formDraft.lines[0]!.id, quantity: 4 }],
    submit: true,
  };
  await employee.send(save, { ...formEdit, supplierId: null }, 422);
  const unchanged = await employee.agent
    .get(base + "/" + formDraft.id)
    .expect(200);
  assert.equal(unchanged.body.data.version, formDraft.version);
  assert.equal(unchanged.body.data.lines.length, 2);
  assert.equal(unchanged.body.data.quotationFiles.length, 2);
  assert.equal(unchanged.body.data.details.ourReference, "Alex Hansen");
  assert.equal(unchanged.body.data.details.quotationReference, "Q-42");
  assert.equal(unchanged.body.data.details.quotationDate, "2026-12-01");
  await employee.send(save, { ...formEdit, description: "" }, 422);
  await employee.send(
    save,
    { ...formEdit, lines: [{ ...formEdit.lines[0], description: "" }] },
    422,
  );
  const submitted = await employee.send(save, formEdit);
  assert.equal(submitted.status, "PENDING_APPROVAL");
  assert.equal(String(submitted.total), "45.18");
  assert.equal(submitted.lines.length, 1);
  assert.equal(submitted.quotationFiles.length, 1);
  await reviewer.agent.get(attachments).expect(200);
  await reviewer.agent
    .get(fileUrl + "?download=1")
    .expect("Content-Disposition", /^attachment/)
    .expect(200);
  await other.agent.get(fileUrl).expect(404);
  await employee.agent.get(attachments + "/" + removeId).expect(404);
  await employee.send(
    save,
    { ...formEdit, version: submitted.version, removeFiles: [fileId] },
    422,
  );
  await employee.send(save, formEdit, 409);
  const focused = await reviewer.agent
    .get(base + "?status=PENDING_APPROVAL&pageSize=1&focusId=" + formDraft.id)
    .expect(200);
  assert.equal(focused.body.data[0].id, formDraft.id);
  const prices = "/api/v1/price-lists";
  const terms = {
    currency: "NOK",
    price: "100.00",
    discount: "5.25",
    validFrom: "2020-01-01",
    validUntil: null,
  };
  const quotation = { ...terms, supplierId, productId: createdProduct.id };
  const current = async () =>
    (
      await employee.agent
        .get(prices + "?current=true&currency=NOK&supplierId=" + supplierId)
        .expect(200)
    ).body.data;
  await request(app).get(prices).expect(401);
  await employee.send(prices, quotation, 403);
  await manager.send(prices, { ...quotation, validUntil: "2019-12-31" }, 422);
  await manager.send(prices, { ...quotation, productId: 2147483647 }, 422);
  const simultaneous = await Promise.all(
    [manager, admin].map((c) =>
      c.agent
        .post(prices)
        .set("Origin", origin)
        .set("X-CSRF-Token", c.token)
        .send({ ...quotation, currency: "USD" }),
    ),
  );
  assert.deepEqual(simultaneous.map((r) => r.status).sort(), [201, 409]);
  const createdPrice = await manager.send(prices, quotation, 201);
  const pricePath = prices + "/" + createdPrice.id;
  await manager.send(prices, quotation, 409);
  await manager.send(
    prices,
    { ...quotation, validFrom: "2019-01-01", validUntil: terms.validFrom },
    409,
  );
  await manager.send(
    prices,
    { ...quotation, validFrom: "2019-01-01", validUntil: "2019-12-31" },
    201,
  );
  await manager.send(prices, { ...quotation, currency: "EUR" }, 201);
  assert.equal((await current()).length, 1);
  assert.equal((await current())[0].discount, "5.25");
  await manager.send(pricePath + "/status", { version: 1, active: false });
  assert.equal((await current()).length, 0);
  await admin.send(pricePath + "/status", { version: 2, active: true });
  const snapshot = await employee.send(
    base,
    {
      requestId: randomUUID(),
      supplierId,
      lines: [
        {
          code: item.code,
          description: item.description,
          unit: item.unit,
          quantity: 1,
          price: 100,
          discount: "5.25",
        },
      ],
    },
    201,
  );
  await manager.send(pricePath, { ...terms, version: 3, price: "125.50" });
  await manager.send(pricePath, { ...terms, version: 3 }, 409);
  await manager.send(pricePath + "/status", { version: 4, active: true }, 409);
  assert.equal((await current())[0].price, "125.5");
  const archived = await db.supplierPrice.findUniqueOrThrow({
    where: { id: createdPrice.id },
  });
  assert.equal(archived.price.toFixed(2), "100.00");
  assert.equal(archived.active, false);
  await manager.send(productPath, {
    ...item,
    version: 3,
    description: "New specification",
    unit: "pack",
    suppliers: [],
  });
  const original = await employee.agent
    .get(base + "/" + snapshot.id)
    .expect(200);
  assert.equal((await current()).length, 0);
  assert.equal(original.body.data.lines[0].total, "94.75");
  assert.equal(original.body.data.lines[0].description, item.description);
  assert.equal(original.body.data.lines[0].unit, item.unit);
  assert.equal((await findProduct()).suppliers.length, 0);
  assert.equal(
    await db.auditLog.count({
      where: {
        action: "PRODUCT_EDIT",
        detail: { path: "$.productId", equals: createdProduct.id },
      },
    }),
    1,
  );
  for (const c of [employee, reviewer, other, logistics, manager, admin])
    await c.send("/api/v1/auth/logout", {}, 204);
  console.log(
    "Departments, cost centres, products, supplier prices and purchase orders passed including numbering, duplicate rollback, concurrent creation, permissions, workflow, pricing, receiving, reversals and audit history.",
  );
  return data;
}
export async function checkRates(
  app: Express,
  db: Database,
  origin: string,
  password: string,
  data: Awaited<ReturnType<typeof checkOrders>>,
) {
  const client = createClient(app, origin, password);
  const employee = await client("DEMO01"),
    reviewer = await client("DEMO02"),
    manager = await client("DEMO03"),
    admin = await client("DEMO10");
  const endpoint = "/api/v1/exchange-rates";
  const period = (await employee.agent.get(endpoint).expect(200)).body.data;
  assert.equal(
    period.rates.find((r: { currency: string }) => r.currency === "NOK").rate,
    "1",
  );
  const day = new Date(period.current + "-01");
  const next = new Date(day);
  next.setUTCMonth(next.getUTCMonth() + 1);
  const month = next.toISOString().slice(0, 7);
  const change = {
    month,
    rates: [{ currency: "EUR", version: 0, rate: "11.123456" }],
  };
  await employee.send(endpoint, change, 403);
  await manager.send(
    endpoint,
    { month, rates: [{ currency: "NOK", version: 0, rate: "2" }] },
    400,
  );
  await manager.send(
    endpoint,
    { month, rates: [{ currency: "EUR", version: 0, rate: "0" }] },
    400,
  );
  await manager.send(endpoint, { ...change, month: "2000-01" }, 422);
  const future = { currency: "EUR" as const, day: next };
  const prior = await db.exchangeRate.findUnique({
    where: { currency_day: future },
  });
  try {
    const version = prior?.version ?? 0;
    const edit = {
      month,
      rates: [{ currency: "EUR", version, rate: "11.123456" }],
    };
    await manager.send(endpoint, edit);
    await manager.send(endpoint, edit, 409);
    await admin.send(endpoint, {
      month,
      rates: [{ currency: "EUR", version: version + 1, rate: "12.5" }],
    });
    const result = (
      await employee.agent.get(endpoint + "?month=" + month).expect(200)
    ).body.data;
    assert.equal(
      result.rates.find((r: { currency: string }) => r.currency === "EUR")
        .updatedBy.username,
      "DEMO10",
    );
    assert.ok(
      await db.auditLog.findFirst({
        where: { action: "RATE_UPDATED", actorId: admin.user.id },
      }),
    );
  } finally {
    if (prior)
      await db.exchangeRate.update({
        where: { currency_day: future },
        data: prior,
      });
    else await db.exchangeRate.deleteMany({ where: future });
  }
  const missingKey = { currency: "DKK" as const, day };
  const savedRate = await db.exchangeRate.findUnique({
    where: { currency_day: missingKey },
  });
  try {
    await db.exchangeRate.deleteMany({ where: missingKey });
    const pending = await employee.send(
      base,
      { ...data, currency: "DKK", requestId: randomUUID() },
      201,
    );
    assert.equal(pending.nok, null);
    const path = base + "/" + pending.id;
    await employee.send(path + "/submit", { version: pending.version }, 422);
    const fill = {
      month: period.current,
      rates: [{ currency: "DKK", rate: "1.6", version: 0 }],
    };
    await manager.send(endpoint, fill);
    const saved = await employee.send(
      path,
      { version: pending.version, description: "Rate available" },
      200,
      "patch",
    );
    assert.equal(String(saved.nok), "70.22");
    const correction = {
      month: period.current,
      rates: [{ currency: "DKK", rate: "1.7", version: 1 }],
    };
    await manager.send(endpoint, correction);
    await manager.send(endpoint, correction, 409);
    assert.equal(
      (await employee.agent.get(path).expect(200)).body.data.nok,
      "70.22",
    );
    const fresh = await employee.send(
      base,
      { ...data, currency: "DKK", requestId: randomUUID() },
      201,
    );
    assert.equal(String(fresh.rate), "1.7");
    assert.equal(String(fresh.nok), "74.61");
    const revised = await employee.send(
      path,
      { version: saved.version, description: "After rate correction" },
      200,
      "patch",
    );
    assert.equal(String(revised.rate), "1.6");
    const locked = await employee.send(path + "/submit", {
      version: revised.version,
    });
    assert.equal(String(locked.nok), "70.22");
    await admin.send(endpoint, {
      month: period.current,
      rates: [{ currency: "DKK", rate: "1.8", version: 2 }],
    });
    assert.equal(
      (await reviewer.agent.get(path).expect(200)).body.data.rate,
      "1.6",
    );
  } finally {
    await db.exchangeRate.deleteMany({ where: missingKey });
    if (savedRate) await db.exchangeRate.create({ data: savedRate });
  }
  console.log("Monthly rates and submission snapshots passed.");
  const other = await client("DEMO04");
  const vatSettings = "/api/v1/settings/vat";
  const original = (await employee.agent.get(vatSettings).expect(200)).body
    .data;
  const version = original.version;
  await employee.send(
    vatSettings,
    { version, value: { defaultCode: "VAT12" } },
    403,
  );
  await admin.send(
    vatSettings,
    { version, value: { defaultCode: "VAT99" } },
    400,
  );
  await admin.send(vatSettings, { version, value: { defaultCode: "VAT12" } });
  try {
    const sample = await employee.send(
      base,
      {
        ...data,
        requestId: randomUUID(),
        lines: [
          { quantity: 1, price: 100 },
          { quantity: 1, price: 200, vatCode: "REVERSE25" },
        ],
      },
      201,
    );
    assert.equal(String(sample.grossTotal), "312");
    assert.equal(String(sample.reverseVat), "50");
    assert.equal(sample.lines[0]!.vatCode, "VAT12");
  } finally {
    await admin.send(vatSettings, {
      version: version + 1,
      value: original.value,
    });
  }
  for (const english of [false, true]) {
    const draft = await employee.send(
      base,
      {
        ...data,
        requestId: randomUUID(),
        details: {
          ...data.details,
          english,
          ourReference: "Alex Hansen",
          supplierLimsNumber: english ? "2026-12345" : undefined,
          quotationReference: "QT-981",
          address: "Testgata 33, Oslo",
          justification: "INTERNAL_ONLY_981",
          message: english
            ? "Please confirm delivery."
            : "Bekreft levering på e-post.",
        },
        lines: english
          ? [
              { ...data.lines[0], vatCode: "VAT25" },
              { ...data.lines[1], vatCode: "VAT15" },
              ...Array.from({ length: 52 }, (_, i) => ({
                ...data.lines[0],
                vatCode: ["VAT12", "REVERSE25", "ZERO", "EXEMPT"][i % 4],
                description: "Analysis " + (i + 1) + " – ISO 4406 / 40°C",
              })),
            ]
          : data.lines,
      },
      201,
    );
    const path = base + "/" + draft.id;
    const pdf = (version: number) =>
      employee.agent
        .post(path + "/pdfs")
        .set("Origin", origin)
        .set("X-CSRF-Token", employee.token)
        .send({ version });
    if (!english) {
      const viewed = await admin.agent.get(path).expect(200);
      assert.equal(viewed.body.data.readOnly, true);
      await admin.send(
        path,
        { version: draft.version, description: "Unauthorized edit" },
        404,
        "patch",
      );
      await admin.send(
        path + "/copy",
        { version: draft.version, requestId: randomUUID(), reviewed: true },
        404,
      );
    }
    await pdf(draft.version).expect(422);
    const pending = await employee.send(path + "/submit", {
      version: draft.version,
    });
    if (!english) {
      await admin.agent.get(path).expect(200);
      await admin.send(path + "/approve", { version: pending.version }, 404);
    }
    await pdf(pending.version).expect(422);
    const order = await reviewer.send(path + "/approve", {
      version: pending.version,
    });
    await pdf(pending.version).expect(409);
    const file = (await pdf(order.version).expect(200)).body.data;
    assert.equal(file.revision, 1);
    assert.equal(file.language, english ? "en" : "nb");
    assert.equal((await pdf(order.version).expect(200)).body.data.id, file.id);
    assert.equal(file.content, undefined);
    const preview = (body: object) =>
      employee.agent
        .post(path + "/send-email")
        .set("Origin", origin)
        .set("X-CSRF-Token", employee.token)
        .send(body);
    const message = (await preview({ version: order.version }).expect(200)).body
      .data;
    assert.equal(message.file.id, file.id);
    assert.equal(message.delivered, false);
    assert.doesNotMatch(
      JSON.stringify(message),
      /INTERNAL_ONLY|justification|2026-07956/,
    );
    const save = {
      version: order.version,
      pdfId: file.id,
      templateVersion: message.templateVersion,
      recipient: "test@example.invalid",
    };
    await preview({ ...save, recipient: "invalid" }).expect(400);
    await preview({
      ...save,
      templateVersion: save.templateVersion + 1,
    }).expect(409);
    await reviewer.send(path + "/send-email", save, 403);
    assert.equal((await preview(save).expect(200)).body.data.saved, true);
    const savedPreview = (await employee.agent.get(path).expect(200)).body.data;
    assert.equal(
      savedPreview.pdfs[0].emailPreviews[0].recipient,
      save.recipient,
    );
    const url = path + "/pdfs/" + file.id;
    await request(app).get(url).expect(401);
    await other.agent.get(url).expect(404);
    if (!english) {
      await admin.agent.get(url).expect("Content-Type", /pdf/).expect(200);
      await admin.send(path + "/pdfs", { version: order.version }, 404);
      await admin.send(
        path + "/receive-all",
        { version: order.version, date: new Date().toISOString().slice(0, 10) },
        404,
      );
      await admin.send(
        path + "/cancel",
        { version: order.version, reason: "Not allowed" },
        404,
      );
    }
    const original = await reviewer.agent
      .get(url)
      .expect("Content-Type", /pdf/)
      .expect(200);
    assert.match(file.name, /^PO\d+_.+_\d{6}\.pdf$/);
    assert.ok(
      original.headers["content-disposition"]?.includes(
        encodeURIComponent(file.name),
      ),
    );
    assert.equal(original.body.slice(0, 5).toString(), "%PDF-");
    assert.equal(original.body.length, file.size);
    const support = path + "/supporting-files";
    const fileRequest = {
      action: "upload",
      category: "Analysis Report",
      uploads: [
        { name: "Analysis.pdf", content: original.body.toString("base64") },
      ],
      version: order.version,
    };
    await reviewer.send(support, fileRequest, 403);
    await employee.send(
      support,
      { ...fileRequest, version: order.version - 1 },
      409,
    );
    await employee.send(support, fileRequest);
    const doc = (await employee.agent.get(path).expect(200)).body.data
      .supportingFiles[0];
    assert.equal(doc.content, undefined);
    await other.agent.get(support + "/" + doc.id).expect(404);
    assert.deepEqual(
      (await employee.agent.get(support + "/" + doc.id).expect(200)).body,
      original.body,
    );
    await employee.send(support, {
      action: "remove",
      version: order.version,
      fileId: doc.id,
    });
    await employee.agent.get(support + "/" + doc.id).expect(404);
    const changed = await manager.send(path + "/lines/cancel", {
      version: order.version,
      lineIds: [order.lines[1]!.id],
      message: "INTERNAL_ONLY_REMOVAL",
    });
    const external = await db.$transaction((tx) =>
      externalOrder(tx, employee.user, draft.id, changed.version),
    );
    assert.doesNotMatch(
      JSON.stringify(external),
      /INTERNAL_ONLY|2026-07956|Test kit|justification|costCentre|locations/,
    );
    assert.equal(external.ourReference, "Alex Hansen");
    assert.equal(
      external.supplierLimsNumber,
      english ? "2026-12345" : undefined,
    );
    assert.equal(external.quotation, "QT-981");
    const settings = await employee.agent
      .get("/api/v1/settings/documents")
      .expect(200);
    assert.equal(
      external.title,
      settings.body.data.value[english ? "en" : "nb"].title,
    );
    const replacement = (await pdf(changed.version).expect(200)).body.data;
    assert.equal(replacement.revision, 2);
    if (english) {
      assert.equal(
        new D(order.vatTotal!).minus(changed.vatTotal!).toString(),
        "1.5",
      );
    }
    if (!english) {
      const received = await employee.send(path + "/receive-all", {
        version: changed.version,
        date: new Date().toISOString().slice(0, 10),
      });
      assert.equal(received.status, "RECEIVED");
      const auditPath = "/api/v1/audit-log";
      const count = await db.auditLog.count({
        where: { orderId: received.id },
      });
      assert.ok(count > 1);
      for (const [i, orderNumber] of [
        received.orderNumber,
        String(received.sequence),
      ].entries()) {
        const events = (
          await admin.agent
            .get(auditPath)
            .query({ orderNumber, page: i + 1, pageSize: 1 })
            .expect(200)
        ).body;
        assert.equal(events.meta.total, count);
        assert.equal(events.data[0].order.orderNumber, received.orderNumber);
      }
      await admin.agent
        .get(auditPath)
        .query({ orderNumber: "PO%" })
        .expect(400);
      await employee.agent
        .get(auditPath)
        .query({ orderNumber: received.orderNumber })
        .expect(403);
      const filter = { status: "RECEIVED", orderNumber: received.orderNumber };
      assert.equal(
        (await admin.agent.get(base).query(filter).expect(200)).body.meta.total,
        1,
      );
      assert.equal(
        (
          await admin.agent
            .get(base)
            .query({ ...filter, mine: "true" })
            .expect(200)
        ).body.meta.total,
        0,
      );
      const receipts = (await admin.agent.get(path + "/receipts").expect(200))
        .body.data;
      assert.ok(receipts.length);
      assert.ok(
        (await admin.agent.get(path).expect(200)).body.data.history.length,
      );
      await admin.send(
        "/api/v1/receipts/" + receipts[0].id + "/reverse",
        { version: received.version, quantity: 1, reason: "Not allowed" },
        403,
      );
      assert.equal(
        (await pdf(received.version).expect(200)).body.data.id,
        replacement.id,
      );
    }
    const prior = await employee.agent
      .get(url + "?download=1")
      .expect("Content-Disposition", /^attachment/)
      .expect(200);
    assert.deepEqual(prior.body, original.body);
    const detail = (await employee.agent.get(path).expect(200)).body.data;
    assert.equal(detail.pdfs.length, 2);
    assert.equal(
      detail.history.filter(
        (e: { action: string }) => e.action === "PDF_GENERATED",
      ).length,
      2,
    );
  }
  console.log("Purchase order PDF generation, revisions and access passed.");
}

export async function checkCustomers(
  app: Express,
  db: Database,
  origin: string,
  password: string,
) {
  const client = createClient(app, origin, password);
  const employee = await client("DEMO01"),
    admin = await client("DEMO10");
  const sales = await client("DEMO07");
  const customers = "/api/v1/customers";
  const customerInput = {
    name: "Customer " + randomUUID(),
    organization: "",
    country: "Norway",
    city: "Oslo",
    address: "Example Street",
    postalCode: "0123",
    telephone: "",
    email: "sales@example.invalid",
    website: "",
    vatRegistered: "NO",
    vatNumber: "",
    currency: "NOK",
    paymentTerms: "30 days",
    invoiceFormat: "PDF",
    invoiceEmail: "accounts@example.invalid",
    invoiceAddress: "Billing Office",
    electronicAddress: "",
    invoiceReference: "Department A",
    requiresPoNumber: true,
    contacts: [{ name: "Example", telephone: "", email: "" }],
    addresses: [{ label: "Dock", address: "Gate B" }],
    limsReference: randomUUID(),
    comments: "Private notes",
  };
  await employee.agent.get(customers).expect(403);
  await employee.send(customers, customerInput, 403);
  await sales.send(customers, { ...customerInput, email: "bad" }, 400);
  const customer = await sales.send(customers, customerInput, 201);
  await sales.send(customers, customerInput, 409);
  const customerPath = customers + "/" + customer.id;
  await admin.send(customerPath, {
    ...customerInput,
    version: 1,
    city: "Bergen",
  });
  await sales.send(customerPath, { active: false, version: 1 }, 409);
  const customerLookup = async () =>
    (
      await employee.agent.get(base + "/lookups").expect(200)
    ).body.data.customers.find((c: { id: number }) => c.id === customer.id);
  assert.deepEqual(Object.keys(await customerLookup()).sort(), [
    "id",
    "name",
    "number",
  ]);
  const charge = {
    rechargeable: true,
    customerId: customer.id,
    customer: "Untrusted name",
  };
  await employee.send(
    base,
    {
      requestId: randomUUID(),
      details: { rechargeable: true, customer: "Unregistered" },
    },
    422,
  );
  const charged = await employee.send(
    base,
    { requestId: randomUUID(), details: charge },
    201,
  );
  assert.equal(
    (charged.details as { customer: string }).customer,
    customerInput.name,
  );
  await sales.send(customerPath, { active: false, version: 2 });
  assert.equal(await customerLookup(), undefined);
  await employee.send(base, { requestId: randomUUID(), details: charge }, 422);
  await sales.send(customerPath, { active: true, version: 3 });
  assert.equal((await customerLookup()).name, customerInput.name);
  assert.equal(
    await db.auditLog.count({
      where: {
        action: { startsWith: "CUSTOMER_" },
        detail: { path: "$.customerId", equals: customer.id },
      },
    }),
    4,
  );

  console.log(
    "Customer register, permissions, version conflicts, audit history and purchase order selection passed.",
  );
}

export async function checkLinkedWorkflows(
  app: Express,
  db: Database,
  origin: string,
  password: string,
  data: Awaited<ReturnType<typeof checkOrders>>,
) {
  const client = createClient(app, origin, password);
  const employee = await client("DEMO01"),
    reviewer = await client("DEMO02"),
    other = await client("DEMO04"),
    logistics = await client("DEMO08"),
    admin = await client("DEMO10"),
    manager = await client("DEMO03");
  const departmentId = employee.user.department.id;
  const dept = await admin.send(
    "/api/v1/departments",
    { name: "Lab " + randomUUID() },
    201,
  );
  const policyPath = "/api/v1/approval-policies/" + dept.id;
  const assignment = {
    version: 0,
    active: true,
    primaryId: reviewer.user.id,
    alternateId: null,
    delegateId: other.user.id,
    until: "2099-01-01",
  };
  const accepted = await db.quotation.findFirstOrThrow({
    where: { current: true, status: "ACCEPTED", customer: { active: true } },
    orderBy: { id: "desc" },
  });
  const queued = await manager.send(
    base,
    {
      ...data,
      details: {
        rechargeable: true,
        customerId: accepted.customerId,
        customerReference: "PRIVATE-REFERENCE",
        project: "PRIVATE-PROJECT",
        quotationReference: "SUPPLIER-OFFER",
      },
      customerQuotationId: accepted.id,
      requestId: randomUUID(),
      departmentId: dept.id,
    },
    201,
  );
  const queuePath = base + "/" + queued.id;
  await manager.send(queuePath + "/submit", { version: 1 }, 422);
  await employee.send(policyPath, assignment, 403);
  await admin.send(
    policyPath,
    { ...assignment, delegateId: employee.user.id },
    422,
  );
  await admin.send(policyPath, { ...assignment, until: "2001-01-01" }, 422);
  await admin.send(policyPath, assignment);
  await admin.send(policyPath, assignment, 409);
  await manager.send(queuePath + "/submit", { version: 1 });
  await admin.send(
    policyPath,
    { ...assignment, version: 1, active: false },
    422,
  );
  const delegateLimit = await db.user.findUniqueOrThrow({
    where: { id: other.user.id },
    select: { approvalLimitNok: true },
  });
  try {
    await db.user.update({
      where: { id: other.user.id },
      data: { approvalLimitNok: "0.01" },
    });
    await other.send(queuePath + "/approve", { version: 2 }, 403);
    await admin.send(
      policyPath,
      {
        ...assignment,
        version: 1,
        primaryId: other.user.id,
        delegateId: null,
        until: null,
      },
      422,
    );
  } finally {
    await db.user.update({ where: { id: other.user.id }, data: delegateLimit });
  }
  await admin.send(policyPath, {
    ...assignment,
    version: 1,
    primaryId: other.user.id,
    delegateId: null,
    until: null,
  });
  await admin.send(
    "/api/v1/users/" + other.user.id,
    await deactivation(db, other.user.id),
    409,
  );
  await admin.send(
    "/api/v1/users/" + other.user.id + "/access",
    {
      version: (await deactivation(db, other.user.id)).version,
      roles: ["EMPLOYEE"],
      grants: [],
      currentPassword: password,
    },
    409,
  );
  await admin.send(policyPath, { ...assignment, version: 2 });
  await other.send(queuePath + "/approve", { version: 2 });
  await admin.send(policyPath, { ...assignment, version: 3, active: false });
  await other.agent.get(queuePath).expect(404);
  const supplierDoc = await db.$transaction((tx) =>
    externalOrder(tx, manager.user, queued.id, 3),
  );
  assert.equal(supplierDoc.quotation, "SUPPLIER-OFFER");
  assert(!JSON.stringify(supplierDoc).includes(accepted.number));
  assert.doesNotMatch(
    JSON.stringify(supplierDoc),
    /PRIVATE-|customerId|customerReference|customerQuotation/,
  );
  const createParcel = async () =>
    (
      await logistics.agent
        .post("/api/v1/shipments")
        .set("Origin", origin)
        .set("X-CSRF-Token", logistics.token)
        .send({
          requestId: randomUUID(),
          data: {
            departmentId,
            orderId: queued.id,
            purpose: "External Analysis",
            sender: "Laboratory",
            senderAddress: "Oslo",
            company: "Demo",
            contact: "",
            address: "Test Road 1",
            postalCode: "0123",
            city: "Oslo",
            country: "Norway",
            telephone: "",
            email: "",
            carrier: "Test",
            method: "Express",
            tracking: "",
            shippingDate: "",
            expected: "",
            description: "Samples",
            handling: "",
            lims: "",
            comments: "",
            cost: "",
            currency: "NOK",
            packages: [
              {
                description: "Samples",
                sampleId: "LAB",
                quantity: 2,
                length: "4",
                width: "5",
                height: "6",
                weight: "1.25",
                unit: "kg",
                reference: "A",
              },
            ],
          },
        })
        .expect(201)
    ).body.data;
  const shipment = await createParcel();
  assert.equal(shipment.purpose, "External Analysis");
  assert.equal(
    (await logistics.agent.get(queuePath)).body.data.shipments[0].number,
    shipment.number,
  );
  assert.equal(
    (await manager.agent.get(queuePath)).body.data.shipments,
    undefined,
  );
  await manager.send(
    queuePath + "/cancel",
    { version: 3, reason: "Active shipment" },
    422,
  );
  await logistics.send("/api/v1/shipments/" + shipment.id + "/action", {
    action: "cancel",
    version: 1,
    reason: "No dispatch",
  });
  const parcel = await createParcel();
  const action = "/api/v1/shipments/" + parcel.id + "/action";
  const day = today();
  await logistics.send(action, { action: "ready", version: 1 });
  await logistics.send(action, {
    action: "ship",
    version: 2,
    tracking: "TEST-ONLY",
    shippingDate: day,
  });
  await manager.send(
    queuePath + "/cancel",
    { version: 3, reason: "In transit" },
    422,
  );
  await logistics.send(action, {
    action: "deliver",
    version: 3,
    delivered: day,
  });
  const afterDelivery = (await manager.agent.get(queuePath).expect(200)).body
    .data;
  assert.equal(afterDelivery.status, "APPROVED");
  assert.equal(afterDelivery.version, 3);
  assert(
    afterDelivery.lines.every(
      (l: { received: string }) => Number(l.received) === 0,
    ),
  );
  const received = await logistics.send(queuePath + "/receive-all", {
    version: 3,
    date: day,
  });
  assert.equal(received.status, "RECEIVED");
  assert.equal(received.customerQuotationId, accepted.id);
  const sale = await db.quotation.findUniqueOrThrow({
    where: { id: accepted.id },
  });
  assert.equal(sale.status, "ACCEPTED");
  assert.equal(sale.version, accepted.version);
  assert.equal(sale.total.toFixed(2), accepted.total.toFixed(2));
  for (const document of [
    shipment.number,
    parcel.number,
    accepted.number,
    queued.orderNumber,
  ]) {
    const audit = (
      await admin.agent
        .get("/api/v1/audit-log")
        .query({
          document,
          module: document.slice(0, 2),
          from: "2020-01-01",
          to: "2099-01-01",
        })
        .expect(200)
    ).body;
    assert(audit.meta.total > 0);
    assert(
      audit.data.every(
        (e: { number: string }) => e.number === document && !("detail" in e),
      ),
    );
  }
  console.log(
    "Independent approvals, delegation, shipment cancellation and cross-module audit passed.",
  );
  for (const c of [employee, reviewer, other, logistics, manager, admin])
    await c.send("/api/v1/auth/logout", {}, 204);
}

async function deactivation(db: Database, id: number) {
  const profile = await db.user.findUniqueOrThrow({
    where: { id },
    select: { displayName: true, departmentId: true, version: true },
  });
  return { ...profile, active: false };
}
export async function checkGeneralApprovals(
  app: Express,
  db: Database,
  origin: string,
  password: string,
  data: Awaited<ReturnType<typeof checkOrders>>,
) {
  const client = createClient(app, origin, password);
  const owner = await client("DEMO03"),
    first = await client("DEMO02"),
    second = await client("DEMO04");
  const draft = {
    ...data,
    departmentId: owner.user.department.id,
    details: {},
  };
  const lookup = (await owner.agent.get(base + "/lookups").expect(200)).body
    .data;
  assert.deepEqual(
    lookup.approvers.map((u: { username: string }) => u.username),
    ["DEMO02", "DEMO04"],
  );
  await first.send(
    base,
    { ...data, requestId: randomUUID(), requestedApproverId: first.user.id },
    422,
  );
  await owner.send(
    base,
    { ...draft, requestId: randomUUID(), requestedApproverId: owner.user.id },
    422,
  );
  const assigned = await owner.send(
    base,
    { ...draft, requestId: randomUUID(), requestedApproverId: second.user.id },
    201,
  );
  const path = base + "/" + assigned.id;
  await owner.send(path + "/submit", { version: 1 });
  const admin = await client("DEMO10");
  const settings = "/api/v1/approval-policies";
  const routing = settings + "/company";
  const config = (await admin.agent.get(settings).expect(200)).body.data;
  assert.deepEqual(config.names, ["DEMO02", "DEMO04", "DEMO03"]);
  const change = {
    version: config.version,
    reviewers: [],
    currentPassword: password,
  };
  await first.send(routing, change, 403);
  await admin.send(routing, { ...change, currentPassword: "wrong" }, 422);
  await admin.send(
    routing,
    { ...change, reviewers: [first.user.id, first.user.id, second.user.id] },
    400,
  );
  await admin.send(
    routing,
    { ...change, reviewers: [first.user.id, second.user.id, owner.user.id] },
    422,
  );
  await admin.send(routing, change, 409);
  assert.equal(
    (await db.purchaseOrder.findUniqueOrThrow({ where: { id: assigned.id } }))
      .requestedApproverId,
    second.user.id,
  );

  await admin.send(
    "/api/v1/users/" + second.user.id,
    await deactivation(db, second.user.id),
    409,
  );
  await admin.send(
    "/api/v1/users/" + second.user.id + "/access",
    {
      version: (await deactivation(db, second.user.id)).version,
      roles: ["EMPLOYEE"],
      grants: [],
      currentPassword: password,
    },
    409,
  );
  const pending = await first.agent
    .get(base)
    .query({ status: "PENDING_APPROVAL", orderNumber: assigned.orderNumber })
    .expect(200);
  assert.equal(pending.body.data[0].id, assigned.id);
  await first.send(path + "/approve", { version: 2 }, 403);
  await first.send(path + "/return", { version: 2, reason: " " }, 400);
  const returned = await first.send(path + "/return", {
    version: 2,
    reason: "Correction",
  });
  assert.equal(returned.status, "DRAFT");
  assert.equal(returned.correction, "Correction");
  assert.equal(returned.requestedApproverId, second.user.id);
  await first.agent.get(path).expect(404);
  await owner.send(path + "/submit", { version: 3 });
  await first.send(path + "/approve", { version: 4 }, 403);
  const result = await second.send(path + "/approve", { version: 4 });
  assert.equal(result.approverId, second.user.id);
  for (const who of [first, second]) {
    const shared = await owner.send(
      base,
      { ...draft, requestId: randomUUID(), requestedApproverId: null },
      201,
    );
    const key = base + "/" + shared.id;
    await owner.send(key + "/submit", { version: 1 });
    await first.agent.get(key).expect(200);
    await second.agent.get(key).expect(200);
    await who.send(key + "/approve", { version: 2 });
  }
  // Exercise the third slot and live permission revocation in the isolated test database.
  const role = await db.role.findUniqueOrThrow({ where: { name: "APPROVER" } });
  const grant = { userId: owner.user.id, roleId: role.id };
  const thirdOrder = await first.send(
    base,
    { ...data, requestId: randomUUID() },
    201,
  );
  const thirdPath = base + "/" + thirdOrder.id;
  await first.send(thirdPath + "/submit", { version: 1 });
  await owner.send(thirdPath + "/approve", { version: 2 }, 403);
  await db.userRole.create({ data: grant });
  try {
    // Change a reviewer while the shared order is pending. Established sessions
    // must pick up both the added and removed reviewer on the next request.
    const replacement = await client("DEMO01");
    const temporary = { userId: replacement.user.id, roleId: role.id };
    await db.userRole.create({ data: temporary });
    try {
      await admin.send(routing, {
        ...change,
        reviewers: [first.user.id, owner.user.id, replacement.user.id],
      });
      await second.agent.get(thirdPath).expect(404);
      await replacement.agent.get(thirdPath).expect(200);
    } finally {
      await db.userRole.delete({ where: { userId_roleId: temporary } });
      await replacement.send("/api/v1/auth/logout", {}, 204);
    }
    change.version++;
    const newIds = [owner.user.id, second.user.id, first.user.id];
    await admin.send(routing, { ...change, reviewers: newIds });
    await admin.send(routing, { ...change, reviewers: newIds }, 409);
    assert.deepEqual(
      (await first.agent.get("/api/v1/auth/me").expect(200)).body.data
        .generalApprovers,
      ["DEMO03", "DEMO04", "DEMO02"],
    );
    const audit = await db.auditLog.findFirstOrThrow({
      where: { action: "COMPANY_APPROVERS_UPDATED" },
      orderBy: { id: "desc" },
    });
    assert.equal(audit.actorId, admin.user.id);
    assert(!JSON.stringify(audit.detail).includes(password));
    const reviewers = (await first.agent.get(base + "/lookups").expect(200))
      .body.data.approvers;
    assert(reviewers.some((u: { id: number }) => u.id === owner.user.id));
    const approved = await owner.send(thirdPath + "/approve", { version: 2 });
    assert.equal(approved.approverId, owner.user.id);
  } finally {
    await db.userRole.delete({ where: { userId_roleId: grant } });
  }
  const race = await owner.send(
    base,
    { ...draft, requestId: randomUUID() },
    201,
  );
  const racePath = base + "/" + race.id;
  await owner.send(racePath + "/submit", { version: 1 });
  const decisions = await Promise.all(
    [first, second].map((c) =>
      c.agent
        .post(racePath + "/approve")
        .set("Origin", origin)
        .set("X-CSRF-Token", c.token)
        .send({ version: 2 }),
    ),
  );
  assert.deepEqual(decisions.map((r) => r.status).sort(), [200, 409]);
  const final = (await owner.agent.get(racePath).expect(200)).body.data;
  assert.equal(final.status, "APPROVED");
  assert.equal(final.version, 3);
  assert.equal(
    await db.auditLog.count({ where: { orderId: race.id, action: "APPROVE" } }),
    1,
  );
  assert.equal(
    final.approverId,
    decisions.find((r) => r.status === 200)?.body.data.approverId,
  );
  const own = await first.send(base, { ...data, requestId: randomUUID() }, 201);
  await first.send(base + "/" + own.id + "/submit", { version: 1 });
  await first.send(
    base + "/" + own.id + "/return",
    { version: 2, reason: "Correction" },
    403,
  );
  await first.send(base + "/" + own.id + "/approve", { version: 2 }, 403);
  await owner.send(base + "/" + own.id + "/approve", { version: 2 }, 403);
  await second.send(base + "/" + own.id + "/approve", { version: 2 });
  // Keep the test limit above unrelated pending orders in a reused test DB.
  const maxPending = await db.purchaseOrder.aggregate({
    where: { status: "PENDING_APPROVAL" },
    _max: { nok: true },
  });
  const price = new D(maxPending._max.nok ?? 0).ceil().plus("1000.01");
  const limitDraft = {
    ...draft,
    lines: [
      {
        unit: "service",
        description: "Approval boundary",
        quantity: 1,
        price: price.toFixed(2),
        discount: 10,
      },
    ],
  };
  const boundary = price
    .times("0.9")
    .toDecimalPlaces(2)
    .times("13.6")
    .toDecimalPlaces(2);
  const below = boundary.minus("0.01").toFixed(2);
  const testers = [first.user.id, second.user.id];
  const originalLimits = await db.user.findMany({
    where: { id: { in: testers } },
    select: { id: true, approvalLimitNok: true },
  });
  async function setLimit(
    id: number,
    approvalLimitNok: string | null,
    status = 204,
  ) {
    const account = await db.user.findUniqueOrThrow({
      where: { id },
      select: {
        version: true,
        roles: { select: { role: { select: { name: true } } } },
        grants: { select: { permission: { select: { code: true } } } },
      },
    });
    await admin.send(
      "/api/v1/users/" + id + "/access",
      {
        version: account.version,
        currentPassword: password,
        roles: account.roles.map((r) => r.role.name),
        grants: account.grants.map((g) => g.permission.code),
        approvalLimitNok,
      },
      status,
    );
  }
  try {
    await setLimit(first.user.id, "0", 400);
    await setLimit(first.user.id, below.replace(".", ","));
    await setLimit(second.user.id, boundary.toFixed(2));
    const low = await client("DEMO02"),
      exact = await client("DEMO04");
    const named = await owner.send(
      base,
      {
        ...limitDraft,
        requestId: randomUUID(),
        requestedApproverId: first.user.id,
      },
      201,
    );
    await owner.send(base + "/" + named.id + "/submit", { version: 1 }, 422);
    const shared = await owner.send(
      base,
      { ...limitDraft, requestId: randomUUID(), requestedApproverId: null },
      201,
    );
    const sharedPath = base + "/" + shared.id;
    const submitted = await owner.send(sharedPath + "/submit", { version: 1 });
    assert.equal(new D(submitted.nok!).toFixed(2), boundary.toFixed(2));
    await low.send(sharedPath + "/approve", { version: 2 }, 403);
    await setLimit(second.user.id, below, 409);
    await low.send(sharedPath + "/return", {
      version: 2,
      reason: "Review quote",
    });
    await owner.send(sharedPath + "/submit", { version: 3 });
    const done = await exact.send(sharedPath + "/approve", { version: 4 });
    assert.equal(done.approverId, second.user.id);
    const decision = await db.auditLog.findFirstOrThrow({
      where: { orderId: shared.id, action: "APPROVE" },
    });
    assert.equal(
      (decision.detail as { netNok: string }).netNok,
      boundary.toFixed(2),
    );
    await setLimit(second.user.id, below);
    await owner.send(base + "/" + named.id + "/submit", { version: 1 }, 422);
    const blocked = await owner.send(
      base,
      { ...limitDraft, requestId: randomUUID(), requestedApproverId: null },
      201,
    );
    await owner.send(base + "/" + blocked.id + "/submit", { version: 1 }, 422);
    await setLimit(first.user.id, null);
    await owner.send(base + "/" + named.id + "/submit", { version: 1 });
    await setLimit(first.user.id, below, 409);
    const restored = await client("DEMO02");
    await restored.send(base + "/" + named.id + "/approve", { version: 2 });
    console.log(
      "NOK approval limits, named and shared queues, returns, coverage and exact threshold passed.",
    );
  } finally {
    for (const u of originalLimits)
      await db.user.update({
        where: { id: u.id },
        data: {
          approvalLimitNok: u.approvalLimitNok,
          sessionVersion: { increment: 1 },
        },
      });
  }
  for (const c of [owner, first, second, admin])
    await c.send("/api/v1/auth/logout", {}, 204);
  console.log(
    "Named and open company-wide PO approvals, returns and self-approval prevention passed.",
  );
}
