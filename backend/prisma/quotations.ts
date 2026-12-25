import {
  draft,
  save,
  today,
  type Tx,
} from "../src/modules/quotations/model.js";
import { transition } from "../src/modules/quotations/workflow.js";
export async function seedQuotations(tx: Tx) {
  if (await tx.quotation.count()) return;
  const sales = await tx.user.findUniqueOrThrow({
    where: { username: "DEMO07" },
  });
  const customers = await tx.customer.findMany({
    where: {
      active: true,
      email: { endsWith: "@example.invalid" },
      limsReference: { startsWith: "DEMO-C-" },
    },
    orderBy: { id: "asc" },
  });
  if (!customers.length) return;
  const methods = [
    ["Wear metals", "ASTM D5185", 450],
    ["Water content", "ASTM D6304", 275],
    ["Viscosity at 40°C", "ASTM D445", 230],
    ["Particle count", "ISO 4406", 320],
    ["FTIR oil analysis", "ASTM E2412", 390],
  ] as const;
  const day = (offset: number) =>
    new Date(new Date(today()).getTime() + offset * 86400000)
      .toISOString()
      .slice(0, 10);
  for (let i = 0; i < 20; i++) {
    const c = customers[i % customers.length]!;
    const state = i % 7;
    const issued = day(state === 5 ? -45 : 0);
    const data = draft.parse({
      customerId: c.id,
      departmentId: sales.departmentId,
      email: c.email,
      contact: "Sample coordinator",
      address: [c.address, c.postalCode, c.city, c.country].join(", "),
      terms: c.paymentTerms,
      currency: c.currency,
      issued,
      validUntil: day(state === 5 ? -15 : 30),
      reference: "LAB-" + (3001 + i),
      turnaround: "5 working days",
      description: [
        "Hydraulic oil condition monitoring",
        "Turbine lubricant analysis",
        "Marine oil testing",
        "Gearbox oil screening",
      ][i % 4],
      comments: "Internal demo record",
      lines: [0, 1, 2].map((n) => {
        const index = (i + n) % methods.length;
        const [analysis, method, price] = methods[index]!;
        return {
          code: "LAB-0" + (index + 1),
          analysis,
          method,
          description: "Oil sample",
          quantity: 2 + (i % 5),
          unit: "sample",
          price,
          discount: n ? 0 : 10,
        };
      }),
    });
    const q = await save(tx, sales.id, data);
    if (state === 0) continue;
    if (state === 6) {
      await transition(tx, sales.id, q, {
        version: 1,
        action: "cancel",
        reason: "Duplicate request",
      });
      continue;
    }
    const sent = await transition(
      tx,
      sales.id,
      q,
      { version: 1, action: "send" },
      issued,
    );
    if (state === 2)
      await transition(tx, sales.id, sent, { version: 2, action: "review" });
    if (state === 3)
      await transition(tx, sales.id, sent, {
        version: 2,
        action: "accept",
        reason: "Confirmed by customer",
      });
    if (state === 4)
      await transition(tx, sales.id, sent, {
        version: 2,
        action: "reject",
        reason: "Requested a different turnaround",
      });
  }
}
