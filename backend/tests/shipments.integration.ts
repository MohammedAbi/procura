import { randomUUID } from "node:crypto";
import assert from "node:assert/strict";
import request from "supertest";
import type { Express } from "express";
import type { Database } from "../src/lib/db.js";
import { external } from "../src/modules/shipments/pdf.js";
import { include, today } from "../src/modules/shipments/model.js";

export async function checkShipments(
  app: Express,
  db: Database,
  origin: string,
  password: string,
) {
  const base = "/api/v1/shipments";
  const agent = request.agent(app);
  async function login(username: string) {
    const csrf = (await agent.get("/api/v1/auth/csrf")).body.data.csrfToken;
    return (
      await agent
        .post("/api/v1/auth/login")
        .set("Origin", origin)
        .set("X-CSRF-Token", csrf)
        .send({ username, password })
        .expect(200)
    ).body.data.csrfToken;
  }
  await agent.get(base).expect(401);
  await login("DEMO01");
  await agent.get(base + "/lookups").expect(403);
  const token = await login("DEMO08");
  const send = async (path: string, body: object, code = 200) =>
    (
      await agent
        .post(base + path)
        .set("Origin", origin)
        .set("X-CSRF-Token", token)
        .send(body)
        .expect(code)
    ).body.data;
  const choices = (await agent.get(base + "/lookups").expect(200)).body.data;
  assert(!JSON.stringify(choices).includes("invoiceEmail"));
  const parcel = {
    description: "Bottles",
    sampleId: "S-42",
    quantity: 6,
    length: "30",
    width: "20",
    height: "10",
    weight: "1.25",
    unit: "kg",
    reference: "Box A",
  };
  const day = today();
  const data = {
    sender: "Sender",
    senderAddress: "Sample Street 1",
    company: "Test",
    contact: "Tom",
    address: "Lab Road 2",
    city: "Oslo",
    country: "Norway",
    postalCode: "0123",
    email: "",
    telephone: "",
    departmentId: choices.departments[0].id,
    orderId: null,
    description: "Returning samples",
    handling: "Upright",
    comments: "PRIVATE-TEST",
    lims: "LAB-PRIVATE",
    carrier: "Bring",
    method: "Road",
    tracking: "",
    shippingDate: day,
    expected: day,
    cost: "450.15",
    language: "nb",
    currency: "NOK",
    packages: [parcel, { ...parcel, unit: "g", weight: "450" }],
  };
  const payload = { data, requestId: randomUUID() };
  await send("", { ...payload, number: "SH00000" }, 400);
  await send("", { ...payload, data: { ...data, orderId: 2147483647 } }, 422);
  const [first, second] = await Promise.all([
    send("", payload, 201),
    send(
      "",
      { ...payload, requestId: randomUUID(), data: { ...data, packages: [] } },
      201,
    ),
  ]);
  assert.notEqual(first.number, second.number);
  assert.match(first.number, /^SH\d{5,}$/);
  assert.equal(first.totalKg, "1.7");
  assert.equal(first.requestId, undefined);
  await send("", payload, 409);
  const path = "/" + first.id;
  const action = path + "/action";
  await send("/" + second.id + "/action", { action: "ready", version: 1 }, 422);
  await send(
    "/" + second.id + "/action",
    { action: "cancel", version: 1, reason: " " },
    400,
  );
  const cancelled = await send("/" + second.id + "/action", {
    action: "cancel",
    version: 1,
    reason: "No longer needed",
  });
  assert.equal(cancelled.status, "CANCELLED");
  await send(
    action,
    { action: "ship", version: 1, shippingDate: day, tracking: "" },
    422,
  );
  await agent.get(base + path + "/pdf/labels/1").expect(422);
  const edited = await send(action, { action: "save", version: 1, data });
  assert.equal(edited.number, first.number);
  await send(action, { action: "ready", version: 1 }, 409);
  const ready = await send(action, { action: "ready", version: 2 });
  assert.equal(ready.status, "READY");
  const stored = await db.shipment.findUniqueOrThrow({
    where: { id: first.id },
    include,
  });
  assert.equal(stored.comments, data.comments);
  const shippingDocument = external(stored);
  assert.equal(shippingDocument.packages[0]?.sampleId, parcel.sampleId);
  assert.doesNotMatch(
    JSON.stringify(shippingDocument),
    /PRIVATE-TEST|LAB-PRIVATE|450[.,]15|comments|lims|cost|orderId/,
  );
  await send(
    action,
    { action: "save", version: 3, data: { ...data, packages: [] } },
    422,
  );
  const labels = await agent.get(base + path + "/pdf/labels/3").expect(200);
  assert.equal(labels.body.slice(0, 5).toString(), "%PDF-");
  const upload = {
    name: "Receipt.pdf",
    content: labels.body.toString("base64"),
  };
  await send(
    action,
    {
      action: "attach",
      version: 3,
      uploads: [{ ...upload, content: "ZmFrZQ==" }],
    },
    422,
  );
  const attached = await send(action, {
    action: "attach",
    version: 3,
    uploads: [upload],
  });
  assert.equal(attached.files.length, 1);
  assert(!attached.files[0].content);
  const file = "/files/" + attached.files[0].id;
  await agent.get(base + "/" + second.id + file).expect(404);
  assert.deepEqual(
    (await agent.get(base + path + file).expect(200)).body,
    labels.body,
  );
  await send(
    action,
    { action: "ship", version: 4, shippingDate: "2099-01-01", tracking: "XYZ" },
    422,
  );
  const shipped = await send(action, {
    action: "ship",
    version: 4,
    shippingDate: day,
    tracking: "Track-" + first.number,
  });
  assert.equal(shipped.status, "SHIPPED");
  assert.equal(shipped.documents.length, 1);
  assert.equal(shipped.documents[0].language, "nb");
  assert.equal(shipped.documents[0].content, undefined);
  assert.deepEqual(
    (await agent.get(base + path + "/pdf/labels/3").expect(200)).body,
    labels.body,
  );
  await agent.get(base + path + "/pdf/packing-list/3").expect(422);
  const list = (
    await agent
      .get(base + "?status=SHIPPED&search=Track-" + first.number)
      .expect(200)
  ).body.data;
  assert.equal(list.rows[0].number, first.number);
  assert(
    !(
      "packages" in list.rows[0] ||
      "history" in list.rows[0] ||
      "comments" in list.rows[0]
    ),
  );
  const selected = (await agent.get(base + path).expect(200)).body.data;
  assert.equal(list.rows[0].packageCount, selected.packages.length);
  assert.equal(list.rows[0].totalKg, selected.totalKg);
  assert(selected.history.length > 0);
  await agent.get(base + path + "/pdf/packing-list/5").expect(200);
  await send(action, { action: "cancel", version: 5, reason: "Late" }, 422);
  await send(
    action,
    { action: "deliver", version: 5, delivered: "2000-01-01" },
    422,
  );
  const tracked = await send(action, {
    action: "tracking",
    version: 5,
    tracking: "UPDATED",
  });
  assert.equal(tracked.tracking, "UPDATED");
  assert.equal(tracked.status, "SHIPPED");
  const delivered = await send(action, {
    action: "deliver",
    version: 6,
    delivered: day,
  });
  assert.equal(delivered.status, "DELIVERED");
  assert.equal(delivered.history[0].action, "SHIPMENT_DELIVER");
  await send(action, { action: "save", version: 7, data }, 422);
  if (choices.orders.length) {
    const copy = await send(
      "",
      {
        requestId: randomUUID(),
        sourceId: first.id,
        data: { ...data, orderId: choices.orders[0].id },
      },
      201,
    );
    assert.equal(copy.order.orderNumber, choices.orders[0].orderNumber);
    assert.equal(copy.status, "DRAFT");
    assert.equal(copy.files.length, 0);
  }
  await login("DEMO07");
  await agent.get(base + path).expect(403);
  await agent.get(base + path + file).expect(403);
  await agent.get(base + path + "/pdf/labels/6").expect(403);
  console.log(
    "Shipment numbering, access, recipient privacy, packages, files, PDFs and workflow passed.",
  );
}
