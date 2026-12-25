import { randomUUID } from "node:crypto";
import assert from "node:assert/strict";
import request from "supertest";
import type { Express } from "express";
import { external } from "../src/modules/quotations/pdf.js";
import { today, include } from "../src/modules/quotations/model.js";
import type { Database } from "../src/lib/db.js";

export async function checkQuotations(
  app: Express,
  db: Database,
  origin: string,
  password: string,
) {
  const base = "/api/v1/quotations";
  const agent = request.agent(app);
  async function login(username: string) {
    const token = (await agent.get("/api/v1/auth/csrf")).body.data.csrfToken;
    return (
      await agent
        .post("/api/v1/auth/login")
        .set("Origin", origin)
        .set("X-CSRF-Token", token)
        .send({ username, password })
        .expect(200)
    ).body.data.csrfToken;
  }
  await agent.get(base).expect(401);
  await login("DEMO01");
  await agent.get(base).expect(403);
  const csrf = await login("DEMO07");
  const send = async (path: string, body: object, expected = 200) =>
    (
      await agent
        .post(base + path)
        .set("Origin", origin)
        .set("X-CSRF-Token", csrf)
        .send(body)
        .expect(expected)
    ).body.data;
  const choices = (await agent.get(base + "/lookups").expect(200)).body.data;
  const item = {
    code: "W1",
    analysis: "Water content",
    method: "ASTM D6304",
    description: "Oil sample",
    quantity: "3",
    unit: "sample",
    price: "12.55",
    discount: "10",
  };
  const d = {
    customerId: choices.customers[0].id,
    departmentId: choices.departments[0].id,
    issued: today(),
    validUntil: today(),
    email: "demo@example.invalid",
    contact: "Alex",
    address: "Oslo",
    terms: "30 days",
    turnaround: "5 days",
    reference: "REF-500",
    limsJobs: "LAB-101,LAB-102",
    comments: "NEVER_PRINT_410",
    description: "Laboratory services",
    language: "nb",
    currency: "NOK",
    lines: [item],
  };
  await send("", { ...d, lines: [{ ...item, quantity: "1.5" }] }, 400);
  await send("", { ...d, number: "QT12345" }, 400);
  await send("", { ...d, lines: [{ ...item, discount: "101" }] }, 400);
  const [first, copy] = await Promise.all([send("", d, 201), send("", d, 201)]);
  assert.notEqual(first.number, copy.number);
  assert.match(first.number, /^QT\d{5,}$/);
  assert.equal(first.total, "33.89");
  const path = "/" + first.id;
  await agent.get(base + "?page=0").expect(400);
  await agent.get(base + "?status=UNKNOWN").expect(400);
  const drafts = (
    await agent
      .get(base)
      .query({ status: "DRAFT", search: first.number })
      .expect(200)
  ).body.data;
  assert.equal(drafts.count, 1);
  assert.equal(drafts.rows[0].id, first.id);
  assert(!("lines" in drafts.rows[0] || "comments" in drafts.rows[0]));
  const edited = await send(path + "/save", {
    ...d,
    version: 1,
    lines: [item, item],
  });
  assert.equal(edited.total, "67.78");
  await send(path + "/save", { ...d, version: 1 }, 409);
  const act = (action: string, version: number, reason = "", expected = 200) =>
    send(path + "/action", { action, version, reason }, expected);
  await act("accept", 2, "Invalid", 422);
  const stored = await db.quotation.findUniqueOrThrow({
    where: { id: first.id },
    include,
  });
  assert.equal(stored.comments, d.comments);
  const customerPdf = external(stored);
  assert.equal(customerPdf.description, d.description);
  assert.doesNotMatch(
    JSON.stringify(customerPdf),
    /NEVER_PRINT_410|LAB-10[12]|comments|limsJobs/,
  );
  const doc = await send(path + "/pdf", { version: 2 });
  const pdf = path + "/pdf/" + doc.version;
  const preview = await agent.get(base + pdf).expect(200);
  assert.match(doc.name, /^QT\d+_.+_\d{6}\.pdf$/);
  assert.ok(
    preview.headers["content-disposition"]?.includes(
      encodeURIComponent(doc.name),
    ),
  );
  assert.equal(preview.body.slice(0, 5).toString(), "%PDF-");
  const sent = await act("send", 2);
  assert.doesNotMatch(
    JSON.stringify(sent.documents[0].preview),
    /NEVER_PRINT_410|LAB-10[12]/,
  );
  assert.equal(sent.documents[0].preview.to, d.email);
  assert.equal(sent.documents[0].preview.attachment, doc.name);
  assert.equal(sent.status, "SENT");
  const matches = async (status: string) =>
    (await agent.get(base).query({ status, search: first.number }).expect(200))
      .body.data.count;
  assert.equal(await matches("SENT"), 1);
  assert.equal(await matches("EXPIRED"), 0);
  const where = { id: first.id };
  try {
    await db.quotation.update({
      where,
      data: { validUntil: new Date("2001-01-01") },
    });
    assert.equal(await matches("SENT"), 0);
    assert.equal(await matches("EXPIRED"), 1);
  } finally {
    await db.quotation.update({
      where,
      data: { validUntil: new Date(d.validUntil) },
    });
  }
  assert.match(doc.name, /_R1_/);
  assert.notEqual(sent.documents[0].version, doc.version);
  const issuedPdf = await agent
    .get(base + path + "/pdf/" + sent.documents[0].version)
    .expect(200);
  assert.notDeepEqual(issuedPdf.body, preview.body);
  assert.deepEqual(await send(path + "/pdf", { version: 3 }), {
    version: sent.documents[0].version,
    name: doc.name,
  });
  await send(path + "/save", { ...d, version: 3 }, 422);
  await act("review", 3);
  await act("reject", 4, "", 422);
  await act("reject", 4, "Schedule");
  const revised = await act("revise", 5);
  assert.equal(revised.limsJobs, "LAB-101, LAB-102");
  assert.equal(revised.revision, 2);
  const detail = (await agent.get(base + "/" + revised.id).expect(200)).body
    .data;
  assert.deepEqual(
    detail.revisions.map((r: { id: number }) => r.id),
    [revised.id, first.id],
  );
  assert.equal(detail.quote.lines.length, 2);
  const rejected = (
    await agent
      .get(base)
      .query({ status: "REJECTED", search: first.number })
      .expect(200)
  ).body.data;
  assert.equal(rejected.count, 0);
  assert.equal(revised.language, "nb");
  assert.match(sent.documents[0].preview.subject, /^Tilbud /);
  assert.equal(revised.number, first.number);
  assert.equal(revised.lines.length, 2);
  assert.deepEqual((await agent.get(base + pdf)).body, preview.body);
  await act("revise", 6, "", 422);
  await send("/" + revised.id + "/action", { version: 1, action: "send" });
  const evidence = {
    name: "Customer confirmation.pdf",
    content: preview.body.toString("base64"),
  };
  const acceptance = {
    version: 2,
    action: "accept",
    reason: "PO received",
    acceptanceDate: today(),
    confirmationReference: "CUSTOMER-PO-567",
    uploads: [evidence],
  };
  const decision = "/" + revised.id + "/action";
  await send(decision, { ...acceptance, acceptanceDate: "2099-01-01" }, 422);
  await send(decision, { ...acceptance, acceptanceDate: "2000-01-01" }, 422);
  await send(decision, { ...acceptance, action: "reject" }, 400);
  await send(
    decision,
    {
      ...acceptance,
      uploads: [evidence, { ...evidence, content: "ZmFrZQ==" }],
    },
    422,
  );
  await send(
    decision,
    { ...acceptance, uploads: [{ ...evidence, name: "../x.pdf" }] },
    400,
  );
  const accepted = await send(decision, acceptance);
  assert.equal(accepted.status, "ACCEPTED");
  assert.equal(accepted.acceptanceDate, today());
  assert.equal(accepted.confirmationReference, "CUSTOMER-PO-567");
  assert.equal(accepted.attachments.length, 1);
  const attachment = accepted.attachments[0];
  assert.equal(attachment.uploadedBy.username, "DEMO07");
  assert.equal(attachment.content, undefined);
  const filePath = "/attachments/" + attachment.id;
  const download = await agent
    .get(base + "/" + revised.id + filePath)
    .expect(200);
  assert.deepEqual(download.body, preview.body);
  assert.match(download.headers["content-disposition"] ?? "", /^attachment/);
  await agent.get(base + path + filePath).expect(404);
  const attachments = "/" + accepted.id + "/attachments";
  await send(attachments, { version: 2, uploads: [evidence] }, 409);
  await send(
    attachments,
    { version: accepted.version, uploads: Array(5).fill(evidence) },
    422,
  );
  await send(path + "/attachments", { version: 6, uploads: [evidence] }, 422);
  const jobs = "/" + accepted.id + "/jobs";
  await send(jobs, { version: accepted.version, limsJobs: "A,a" }, 400);
  const updated = await send(jobs, {
    version: accepted.version,
    limsJobs: "LAB-201, LAB-202",
  });
  assert.equal(updated.limsJobs, "LAB-201, LAB-202");
  assert.equal(updated.status, "ACCEPTED");
  assert.equal(updated.documents[0].version, accepted.documents[0].version);
  await send(jobs, { version: accepted.version, limsJobs: "X" }, 409);
  await send(
    "/" + first.id + "/jobs",
    { version: 6, limsJobs: "LAB-101" },
    422,
  );
  await send("/" + copy.id + "/action", {
    version: 1,
    action: "cancel",
    reason: "Duplicate",
  });
  const extra = await send(attachments, {
    version: updated.version,
    uploads: [{ ...evidence, name: "Signed quote.pdf" }],
  });
  assert.equal(extra.attachments.length, 2);
  assert.equal(extra.confirmationReference, accepted.confirmationReference);
  assert.equal(extra.documents[0].version, accepted.documents[0].version);
  assert.equal(extra.revision, accepted.revision);
  const historyUrl = base + "/" + accepted.id + "/history";
  const events = (await agent.get(historyUrl).expect(200)).body.data;
  assert.equal(
    events.filter((e: { action: string }) => e.action === "QUOTATION_ACCEPT")
      .length,
    1,
  );
  assert.equal(
    events.filter(
      (e: { action: string }) => e.action === "QUOTATION_EVIDENCE_ATTACHED",
    ).length,
    2,
  );
  assert.equal(events[0].actor.username, "DEMO07");
  const employeeToken = await login("DEMO01");
  await agent.get(historyUrl).expect(403);
  await agent.get(base + path).expect(403);
  await agent.get(base + "/" + revised.id + filePath).expect(403);
  const orders = "/api/v1/purchase-orders";
  const options = (await agent.get(orders + "/lookups").expect(200)).body.data
    .customerQuotations;
  assert.deepEqual(
    options.find((q: { id: number }) => q.id === accepted.id),
    {
      id: accepted.id,
      number: accepted.number,
      revision: 2,
      reference: "REF-500",
      customerId: d.customerId,
    },
  );
  const link = async (
    customerId: number,
    customerQuotationId: number,
    rechargeable = true,
    expected = 201,
  ) =>
    (
      await agent
        .post(orders)
        .set("Origin", origin)
        .set("X-CSRF-Token", employeeToken)
        .send({
          requestId: randomUUID(),
          details: { customerId, rechargeable, quotationReference: "SUP-123" },
          customerQuotationId,
        })
        .expect(expected)
    ).body.data;
  await link(d.customerId, first.id, true, 422);
  await link(d.customerId + 1, accepted.id, true, 422);
  await link(d.customerId, accepted.id, false, 422);
  const a = await link(d.customerId, accepted.id);
  const b = await link(d.customerId, accepted.id);
  assert.notEqual(a.id, b.id);
  assert.equal(a.details.quotationReference, "SUP-123");
  assert.deepEqual(b.customerQuotation, {
    number: accepted.number,
    revision: 2,
  });
  assert(!JSON.stringify(a).includes("LAB-201"));
  const linked = base + "/" + accepted.id + "/purchase-orders";
  await agent.get(linked).expect(403);
  await login("DEMO07");
  assert.deepEqual((await agent.get(linked).expect(200)).body.data, []);
  await db.purchaseOrder.update({
    where: { id: a.id },
    data: { status: "CANCELLED" },
  });
  assert.deepEqual((await agent.get(linked).expect(200)).body.data, [
    { orderNumber: a.orderNumber, status: "CANCELLED" },
  ]);
  await agent.get(base + "/" + first.id + "/purchase-orders").expect(404);
  console.log("Quotation links and internal LIMS references passed.");
  assert.equal(
    await db.auditLog.count({
      where: {
        action: "QUOTATION_ACCEPT",
        detail: { path: "$.quotationId", equals: revised.id },
      },
    }),
    1,
  );
  console.log(
    "Quotation permissions, numbering, pricing, preview, responses, revision and cancellation passed.",
  );
}
