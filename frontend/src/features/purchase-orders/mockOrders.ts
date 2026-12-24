import { transition } from "./workflow";
import { defaults, storeOrder, saveDraft, savedOrders } from "./drafts";
import { rates, totals } from "./pricing";
import { statuses, type Order, type OrderService } from "./orders";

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
const users = [
  "DEMO01",
  "DEMO02",
  "DEMO03",
  "DEMO04",
  "DEMO05",
  "DEMO06",
  "DEMO07",
  "DEMO08",
  "DEMO09",
  "DEMO10",
];
export const departments = [
  "Petroleum",
  "Troubleshooting",
  "Environmental",
  "Administration",
  "Logistics",
  "Instrumentation",
];
const contacts = [
  "Erik Hansen",
  "Liv Dale",
  "Nora Strand",
  "Jon Moe",
  "Eva Vik",
  "Ida Berg",
];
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
function pick<T>(values: readonly T[], i: number): T {
  return values[i % values.length]!;
}
function record(index: number): Order {
  const i = Math.floor(index / 5),
    status = pick(statuses, index)[0],
    n = i + (index % 5);
  const [category, description, ...products] = pick(catalogue, n);
  const currency = pick(["GBP", "NOK", "EUR", "USD", "SEK", "DKK"], n);
  const creator = status === "DRAFT" && i !== 19 ? users[0]! : pick(users, i);
  const approved = status === "APPROVED" || status === "RECEIVED";
  const day = (offset: number) =>
    new Date(Date.UTC(2026, 11, 1 - i * 2 + offset)).toISOString().slice(0, 10);
  const lines = Array.from({ length: 3 + (i % 3) }, (_, j) => {
    const product = (Math.floor(n / 6) * 2 + j) % products.length;
    const quantity = 6 + (i % 4),
      received =
        status === "RECEIVED"
          ? quantity
          : status === "APPROVED" && i % 2 === 0 && j === 0
            ? 4
            : 0;
    const price =
      pick([25, 104, 100, 75, 50, 80, 120], product) * (1 + (n % 6));
    return {
      discount: 0,
      remaining: quantity - received,
      complete: received === quantity,
      number: j + 1,
      internal: String(10000 + index * 10 + j),
      code: "LAB-" + (100 + (n % 6) * 10 + product),
      description: pick(products, product),
      quantity,
      received,
      unit: ["Consumables", "Chemicals"].includes(category)
        ? "pack"
        : category === "Laboratory Equipment"
          ? "pcs"
          : "service",
      price,
      currency,
      total: price * quantity,
      date: received ? day(4) : "",
      receiver: received ? "DEMO08" : "",
      comment: j === 0 && i % 3 === 0 ? "Priority delivery" : "",
      package: received ? "PKG-" + index : "",
    };
  });
  const job = "2026-" + String(7956 - index).padStart(5, "0");
  return {
    ...defaults,
    rate: rates[currency] ?? 1,
    nok: totals(lines, rates[currency] ?? 1).nok,
    id: 32307 - index,
    reference: "PO" + (31348 - index),
    supplier: pick(suppliers, n),
    supplierRef: pick(contacts, n),
    contact: pick(contacts, n + 1),
    category,
    description: description + ", " + job,
    department: pick(departments, n + Math.floor(i / 6)),
    creator,
    created: day(0),
    delivery: day(5),
    total: totals(lines, 1).total,
    currency,
    commented: lines.some((l) => l.comment),
    rechargeable: i % 3 === 1,
    previous: i % 2 === 0,
    investment: category === "Laboratory Equipment",
    recurring: i % 4 === 2,
    status,
    centre: String(400 + (n % 6)),
    job,
    justification: "Required for scheduled work on job " + job,
    approver: approved ? pick(users, i + 1) : "",
    approval: approved ? day(1) : "",
    cancellation:
      status === "CANCELLED" ? "Project postponed by requester." : "",
    movements: lines
      .filter((l) => l.received > 0)
      .map((l) => ({
        id: "seed-" + l.internal,
        line: l.internal,
        quantity: l.received,
        user: l.receiver,
        date: l.date,
        stamp: l.date + "T10:00:00.000Z",
        comment: l.comment,
      })),
    lines,
    files: (i % 4 === 3
      ? []
      : approved
        ? ["Supplier quotation", "Order confirmation"]
        : ["Supplier quotation"]
    ).map((label, j) => ({
      name: label + " " + (31348 - index) + ".pdf",
      size: 120 + n + j * 34 + " KB",
      user: creator,
      date: day(j),
    })),
  };
}

export const directory = suppliers.map((name, i) => ({
  name,
  number: "S" + (1001 + i),
  organization: String(990000000 + i),
  contact: pick(contacts, i),
  email: "orders" + i + "@example.invalid",
  currency: pick(["GBP", "NOK", "EUR", "USD", "SEK", "DKK"], i),
}));
export const categories = [
  ...catalogue.map((row) => row[0]),
  "Consulting Services",
  "Transportation",
  "IT Equipment",
  "Other",
];
export const products = catalogue.flatMap(([category, , ...items], i) =>
  items.map((description, j) => ({
    category,
    description,
    code: "LAB-" + (100 + i * 10 + j),
    unit: ["Consumables", "Chemicals"].includes(category)
      ? "pack"
      : category === "Laboratory Equipment"
        ? "pcs"
        : "service",
    price: pick([25, 104, 100, 75, 50, 80, 120], j) * (1 + i),
  })),
);
const seed = Array.from({ length: 100 }, (_, i) => record(i));
const validSupplier = (name: string) => directory.some((d) => d.name === name);
export const mockOrders: OrderService = {
  async list() {
    const saved = savedOrders();
    const ids = new Set(saved.map((o) => o.id));
    return structuredClone([...saved, ...seed.filter((o) => !ids.has(o.id))]);
  },
  save(order, actor, submit) {
    return saveDraft(
      order,
      seed.find((o) => o.id === order.id),
      actor,
      submit
        ? (draft) =>
            transition(
              draft,
              actor,
              { action: "Submit for Approval" },
              validSupplier,
            )
        : undefined,
    );
  },
  act(order, actor, request) {
    const stored = savedOrders();
    const latest =
      stored.find((o) => o.id === order.id) ??
      seed.find((o) => o.id === order.id);
    if (
      !latest ||
      latest.modified !== order.modified ||
      latest.status !== order.status ||
      latest.history?.length !== order.history?.length
    )
      throw new Error("Order changed. Refresh before continuing.");
    return storeOrder(
      transition(latest, actor, request, validSupplier),
      stored,
    );
  },
};
