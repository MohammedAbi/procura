import { randomUUID } from "node:crypto";
import { today, type Tx, type Draft } from "../src/modules/shipments/model.js";
import {
  createShipment,
  changeShipment,
} from "../src/modules/shipments/service.js";

export async function seedShipments(tx: Tx) {
  if (await tx.shipment.count()) return;
  const user = await tx.user.findUniqueOrThrow({
    where: { username: "DEMO08" },
    select: {
      id: true,
      username: true,
      displayName: true,
      department: { select: { id: true, name: true } },
    },
  });
  const actor = {
    ...user,
    approvalLimitNok:null,
    generalApprovers: [],
    approvalDepartments: [],
    roles: ["LOGISTICS" as const],
    permissions: ["shipments.manage"],
  };
  const day = today();
  const shift = (n: number) =>
    new Date(Date.parse(day) + n * 86400000).toISOString().slice(0, 10);
  const recipients = [
    [
      "Havbris Energy",
      "Lina Berg",
      "Havneveien 12",
      "4021",
      "Stavanger",
      "Norway",
    ],
    [
      "Nordvik Analytical",
      "Erik Hansen",
      "Analysgatan 6",
      "411 03",
      "Göteborg",
      "Sweden",
    ],
    [
      "Fjord Instrument AS",
      "Nora Dahl",
      "Kaigata 28",
      "5014",
      "Bergen",
      "Norway",
    ],
    [
      "Skagen Laboratory",
      "Sofie Lund",
      "Prøvevej 7",
      "9000",
      "Aalborg",
      "Denmark",
    ],
    [
      "Vestfjord Marine",
      "Ada Moen",
      "Verksgata 9",
      "6002",
      "Ålesund",
      "Norway",
    ],
  ] as const;
  const contents = [
    "Return of retained samples",
    "Reference materials for analysis",
    "Sampling equipment",
    "Calibration instruments",
    "Empty sample bottles",
  ];
  for (let i = 0; i < 15; i++) {
    const [company, contact, address, postalCode, city, country] =
      recipients[i % 5]!;
    const stage = Math.floor(i / 3);
    const description = contents[(i + stage) % 5]!;
    const data: Draft = {
      purpose: "Other",
      language: "en",
      sender: "Fjordvik Laboratory Services AS",
      senderAddress: "Prøveveien 12, 4021 Stavanger, Norway",
      departmentId: user.department.id,
      orderId: null,
      company,
      contact,
      address,
      postalCode,
      city,
      country,
      telephone: "",
      email: "recipient" + i + "@example.invalid",
      description,
      carrier: ["Bring", "DHL", "UPS"][i % 3]!,
      method: "Standard",
      tracking: "",
      shippingDate: stage === 2 || stage === 3 ? shift(-3) : day,
      expected: stage === 3 || i === 6 ? shift(-1) : shift(3),
      cost: "250.00",
      currency: "NOK",
      comments: "Fictional demonstration shipment",
      handling: "Keep upright",
      lims: "DEMO-" + (701 + i),
      packages: Array.from({ length: 1 + (i % 3) }, (_, j) => ({
        description,
        sampleId: "SAMPLE-" + (100 + i) + "-" + (j + 1),
        quantity: j + 2,
        length: "30",
        width: "20",
        height: "15",
        weight: j ? "450" : "1.25",
        unit: j ? "g" : "kg",
        reference: "Box " + (j + 1),
      })),
    };
    let row = await createShipment(tx, actor, {
      data,
      requestId: randomUUID(),
    });
    if (stage === 0) continue;
    if (stage === 4) {
      await changeShipment(
        tx,
        actor,
        row.id,
        {
          version: row.version,
          action: "cancel",
          reason: "Collection arranged by recipient",
        },
        false,
      );
      continue;
    }
    row = await changeShipment(
      tx,
      actor,
      row.id,
      { version: row.version, action: "ready" },
      false,
    );
    if (stage === 1) continue;
    row = await changeShipment(
      tx,
      actor,
      row.id,
      {
        version: row.version,
        action: "ship",
        shippingDate: shift(-3),
        tracking: "DEMO-" + row.number,
      },
      false,
    );
    if (stage === 3)
      await changeShipment(
        tx,
        actor,
        row.id,
        { version: row.version, action: "deliver", delivered: shift(-1) },
        false,
      );
  }
}
