import { generalReviewers } from "../departments/approvals.js";
import { defaultVat } from "./vat.js";
import { documents } from "../settings/schemas.js";
import { rateFor } from "../rates/service.js";
import {
  amounts,
  allow,
  check,
  numberFor,
  priced,
  input,
  audit,
  include,
  missing,
  type Actor,
  type Order,
  type Tx,
} from "./model.js";
import { readDetails, type Draft, type LineInput } from "./schemas.js";

async function fields(tx: Tx, actor: Actor, data: Draft, existing?: Order) {
  if (data.requestedApproverId != null) {
    const users = await generalReviewers(tx, actor.generalApprovers);
    check(
      data.requestedApproverId !== (existing?.creatorId ?? actor.id) &&
        users.some((u) => u.id === data.requestedApproverId),
      "Select another active general approver or leave Approver blank.",
    );
  }
  if (data.departmentId) {
    allow(
      data.departmentId === actor.department.id ||
        actor.permissions.includes("orders.manage"),
    );
    check(
      await tx.department.findFirst({
        where: { id: data.departmentId, active: true },
      }),
      "Unknown or inactive department.",
    );
  }
  if (data.supplierId)
    check(
      await tx.supplier.findFirst({
        where: { id: data.supplierId, active: true },
      }),
      "Unknown or inactive supplier.",
    );
  const previous = readDetails(existing?.details ?? {});
  const details = { ...previous, ...data.details };
  if (details.rechargeable === false) {
    details.customerId = null;
    details.customer = "";
    details.customerReference = "";
  } else if (details.customerId) {
    const customer = await tx.customer.findFirst({
      where: { id: details.customerId, active: true },
      select: { name: true },
    });
    check(customer, "Select an active customer.");
    details.customer = customer!.name;
  } else if (details.customer) {
    check(
      !previous.customerId && previous.customer === details.customer,
      "Select a registered customer.",
    );
  }
  let customerQuotationId =
    data.customerQuotationId === undefined
      ? (existing?.customerQuotationId ?? null)
      : data.customerQuotationId;
  if (
    !details.rechargeable ||
    !details.customerId ||
    (data.customerQuotationId === undefined &&
      details.customerId !== previous.customerId)
  ) {
    check(
      !data.customerQuotationId,
      "Select a recharge customer before linking a quotation.",
    );
    customerQuotationId = null;
  } else if (customerQuotationId) {
    check(
      await tx.quotation.findFirst({
        where: {
          id: customerQuotationId,
          current: true,
          status: "ACCEPTED",
          customerId: details.customerId,
        },
        select: { id: true },
      }),
      "Choose an accepted quotation for the selected customer.",
    );
  }
  if (!existing && details.english === undefined) {
    const config = await tx.applicationSetting.findUniqueOrThrow({
      where: { section: "documents" },
      select: { value: true },
    });
    details.english = documents.parse(config.value).language === "en";
  }
  // Legacy PDFs always had English headings. Only apply a new choice on creation or explicit edits.
  if (!existing || data.details?.english !== undefined)
    details.documentLanguage = details.english ? "en" : "nb";
  let costCentreId: number | null = null;
  if (details.centre) {
    const departmentId =
      data.departmentId === undefined
        ? existing?.departmentId
        : data.departmentId;
    check(departmentId, "Select a department before choosing a cost centre.");
    const centre = await tx.costCentre.findFirst({
      where: {
        departmentId,
        code: details.centre,
        active: true,
        department: { active: true },
      },
    });
    check(
      centre,
      "Select an active cost centre in this department or clear the field.",
    );
    costCentreId = centre.id;
    details.centre = centre.code;
  }
  check(
    !details.beforeApproval || details.justification?.trim(),
    "Internal justification is required.",
  );
  check(
    !details.start || !details.end || details.start <= details.end,
    "Invalid recurrence dates.",
  );
  return {
    requestedApproverId: data.requestedApproverId,
    costCentreId,
    customerQuotationId,
    supplierId: data.supplierId,
    departmentId: data.departmentId,
    description: data.description,
    category: data.category,
    delivery:
      data.delivery === undefined
        ? undefined
        : data.delivery
          ? new Date(data.delivery)
          : null,
    details,
    currency: data.currency,
    ...(await rateFor(
      tx,
      data.currency ?? existing?.currency ?? "NOK",
      existing,
    )),
  };
}
export async function createOrder(
  tx: Tx,
  actor: Actor,
  data: Draft,
  lines: LineInput[],
  requestId: string,
  source?: string,
) {
  allow(actor.permissions.includes("orders.create"));
  const values = await fields(tx, actor, data);
  const sequence = await tx.documentSequence.update({
    where: { documentType: "PO" },
    data: { value: { increment: 1 } },
  });
  const fallback = lines.some((l) => !l.vatCode) ? await defaultVat(tx) : null;
  const items = lines.map((l, i) => ({
    ...priced(l, l.vatCode ?? fallback),
    number: i + 1,
    comment: "",
    cancelled: false,
  }));
  const order = await tx.purchaseOrder.create({
    data: {
      ...values,
      creatorId: actor.id,
      updatedById: actor.id,
      requestId,
      sequence: sequence.value,
      orderNumber: numberFor(sequence.value),
      description: data.description ?? "",
      currency: data.currency ?? "NOK",
      ...amounts(items, values.rate),
      lines: { create: items },
      jobs: { create: data.jobs?.map((job) => ({ job })) ?? [] },
    },
    include,
  });
  await audit(tx, actor, order, source ? "COPY" : "CREATE", {
    requestedApproverId: order.requestedApproverId,
    ...(source ? { source } : {}),
    ...(values.customerQuotationId
      ? { customerQuotationId: values.customerQuotationId }
      : {}),
  });
  return order;
}
export function copyOrder(
  tx: Tx,
  actor: Actor,
  source: Order,
  requestId: string,
) {
  const d = readDetails(source.details);
  const data: Draft = {
    departmentId:
      source.departmentId === actor.department.id ||
      actor.permissions.includes("orders.manage")
        ? source.departmentId
        : null,
    supplierId: source.supplierId,
    category: source.category,
    currency: source.currency,
    description: source.description,
    details: {
      centre:
        source.costCentre?.active &&
        (source.departmentId === actor.department.id ||
          actor.permissions.includes("orders.manage"))
          ? source.costCentre.code
          : "",
      location: d.location,
      address: d.address,
      shipping: d.shipping,
      email: d.email,
      contact: d.contact,
      supplierRef: d.supplierRef,
      message: d.message,
      english: d.documentLanguage !== "nb",
      investment: d.investment,
      rechargeable: d.rechargeable,
      recurring: d.recurring,
    },
  };
  return createOrder(
    tx,
    actor,
    data,
    source.lines
      .filter((l) => !l.cancelled)
      .map((l) => ({ ...input(l), package: "" })),
    requestId,
    source.orderNumber,
  );
}
export function editable(actor: Actor, o: Order) {
  allow(
    actor.id === o.creatorId && actor.permissions.includes("orders.create"),
  );
  check(o.status === "DRAFT", "Only drafts are editable.");
}
export async function editOrder(tx: Tx, actor: Actor, o: Order, data: Draft) {
  editable(actor, o);
  const values = await fields(tx, actor, data, o);
  if (data.jobs) {
    await tx.purchaseOrderJobReference.deleteMany({ where: { orderId: o.id } });
    if (data.jobs.length)
      await tx.purchaseOrderJobReference.createMany({
        data: data.jobs.map((job) => ({ orderId: o.id, job })),
      });
  }
  await tx.purchaseOrder.update({
    where: { id: o.id },
    data: { ...values, ...amounts(o.lines, values.rate) },
  });
  return {
    fields: Object.keys(data),
    previousCustomerQuotationId: o.customerQuotationId,
    customerQuotationId: values.customerQuotationId,
    previousSupplierId: o.supplierId,
    previousDepartmentId: o.departmentId,
    previousCurrency: o.currency,
  };
}
export async function editLine(
  tx: Tx,
  actor: Actor,
  o: Order,
  lineId: number | undefined,
  change: Partial<LineInput> | undefined,
) {
  editable(actor, o);
  if (lineId) {
    const line = o.lines.find((l) => l.id === lineId) ?? missing();
    check(
      !line.cancelled && !line.receipts.length,
      "Historical lines cannot be changed.",
    );
    if (change)
      await tx.purchaseOrderLine.update({
        where: { id: lineId },
        data: priced({ ...input(line), ...change }),
      });
    else await tx.purchaseOrderLine.delete({ where: { id: lineId } });
  } else {
    check(o.lines.length < 200, "Order line limit reached.");
    const added = await tx.purchaseOrderLine.create({
      data: {
        orderId: o.id,
        number: (o.lines.at(-1)?.number ?? 0) + 1,
        comment: "",
        ...priced(
          { quantity: "1", price: "0", ...change },
          change?.vatCode ?? (await defaultVat(tx)),
        ),
      },
    });
    lineId = added.id;
  }
  const lines = await tx.purchaseOrderLine.findMany({
    where: { orderId: o.id },
  });
  const snapshot = await rateFor(tx, o.currency, o);
  await tx.purchaseOrder.update({
    where: { id: o.id },
    data: { ...snapshot, ...amounts(lines, snapshot.rate) },
  });
  return { lineId };
}
