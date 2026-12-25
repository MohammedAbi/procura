import { pdfUploads } from "../../lib/pdfUpload.js";
import { quotationName } from "../../lib/pdfName.js";
import { z } from "zod";
import {
  CurrencyCode,
  Prisma,
  type Quotation,
} from "../../generated/prisma/client.js";
import { ApiError } from "../../middleware/errors.js";
import { line } from "../purchase-orders/schemas.js";

export const id = z.int().positive().max(2147483647);
const text = (n: number) =>
  z
    .string()
    .trim()
    .max(n)
    .regex(/^[^\p{Cc}]*$/u);
const item = line
  .pick({ quantity: true, price: true, discount: true })
  .extend({
    code: text(80),
    analysis: text(200),
    method: text(150),
    description: text(500),
    unit: text(40).min(1),
  })
  .refine((l) => !!(l.analysis || l.description));
const jobs = z
  .string()
  .max(8200)
  .transform((value) =>
    value.trim() ? value.split(",").map((job) => job.trim()) : [],
  )
  .pipe(
    z
      .array(text(80).min(1))
      .max(100)
      .refine(
        (values) =>
          new Set(values.map((v) => v.toLowerCase())).size === values.length,
      ),
  )
  .transform((values) => values.join(", "));
export const jobUpdate = z.strictObject({ version: id, limsJobs: jobs });
export const draft = z.strictObject({
  customerId: id,
  departmentId: id,
  contact: text(150),
  email: z.union([z.email().max(254), z.literal("")]),
  address: text(500),
  reference: text(150),
  limsJobs: jobs.optional(),
  issued: z.iso.date(),
  validUntil: z.iso.date(),
  turnaround: text(120),
  terms: text(120),
  language: z.enum(["en", "nb"]).optional(),
  currency: z.enum(CurrencyCode),
  description: z.string().trim().max(4000),
  comments: z.string().trim().max(4000),
  lines: z.array(item).max(100),
});
export const action = z
  .strictObject({
    version: id,
    action: z.enum(["send", "review", "accept", "reject", "cancel", "revise"]),
    reason: z.string().trim().max(1000).optional(),
    acceptanceDate: z.iso.date().optional(),
    confirmationReference: text(150).optional(),
    uploads: pdfUploads.optional(),
  })
  .refine(
    (input) =>
      input.action === "accept" ||
      (input.acceptanceDate === undefined &&
        input.confirmationReference === undefined &&
        input.uploads === undefined),
  );
export const attach = z.strictObject({
  version: id,
  uploads: pdfUploads.min(1),
});
export const include = {
  attachments: {
    orderBy: { createdAt: "asc" },
    select: {
      id: true,
      name: true,
      size: true,
      createdAt: true,
      uploadedBy: { select: { username: true } },
    },
  },
  lines: { orderBy: { position: "asc" } },
  creator: { select: { username: true } },
  department: { select: { name: true } },
  documents: {
    orderBy: { version: "desc" },
    take: 1,
    select: { version: true, preview: true },
  },
} satisfies Prisma.QuotationInclude;
export type Quote = Prisma.QuotationGetPayload<{ include: typeof include }>;
export type Tx = Prisma.TransactionClient;
export function check(ok: unknown, message: string): asserts ok {
  if (!ok) throw new ApiError(422, "INVALID_QUOTATION", message);
}
export const today = () =>
  new Intl.DateTimeFormat("sv-SE", { timeZone: "Europe/Oslo" }).format(
    new Date(),
  );
export function status(
  q: Pick<Quotation, "status" | "validUntil" | "current">,
  day = today(),
) {
  return q.current &&
    (q.status === "SENT" || q.status === "UNDER_REVIEW") &&
    q.validUntil < new Date(day)
    ? "EXPIRED"
    : q.status;
}
export function emailPreview(q: Quote) {
  const nb = q.language === "nb";
  return {
    to: q.email,
    subject:
      (nb ? "Tilbud " : "Quotation ") +
      q.number +
      (nb ? " · Revisjon " : " · Revision ") +
      q.revision,
    body:
      (nb ? "Hei " : "Dear ") +
      (q.contact || q.customerName) +
      (nb
        ? ",\n\nVedlagt finner du vårt tilbud. Det er gyldig til "
        : ",\n\nPlease find our quotation attached. It is valid until ") +
      q.validUntil.toISOString().slice(0, 10).split("-").reverse().join(".") +
      (nb ? ".\n\nMed vennlig hilsen,\n" : ".\n\nKind regards,\n") +
      q.department.name,
    attachment: quotationName(q),
  };
}
export function present(q: Quote) {
  return {
    ...q,
    status: status(q),
    acceptanceDate: q.acceptanceDate?.toISOString().slice(0, 10) ?? null,
    limsJobs: q.limsJobs ?? "",
    emailPreview: emailPreview(q),
    issued: q.issued.toISOString().slice(0, 10),
    validUntil: q.validUntil.toISOString().slice(0, 10),
  };
}
const D = Prisma.Decimal.clone({ precision: 48 });
export function calculate(items: z.output<typeof item>[]) {
  let total = new D(0);
  const lines = items.map((l, i) => {
    const discount = new D(l.discount ?? 0);
    const amount = new D(l.quantity)
      .times(l.price)
      .times(new D(100).minus(discount))
      .div(100)
      .toDecimalPlaces(2);
    total = total.plus(amount);
    return { ...l, discount, total: amount, position: i + 1 };
  });
  return { total, lines };
}
export async function log(
  tx: Tx,
  actorId: number,
  q: Quotation,
  event: string,
  attachmentId?: string,
) {
  await tx.auditLog.create({
    data: {
      actorId,
      action: "QUOTATION_" + event,
      quotationNumber: q.number,
      detail: {
        quotationId: q.id,
        ...(attachmentId ? { attachmentId } : {}),
        number: q.number,
        revision: q.revision,
        status: q.status,
        version: q.version,
      },
    },
  });
}
export async function validateLinks(
  tx: Tx,
  customerId: number,
  departmentId: number,
) {
  const c = await tx.customer.findFirst({
    where: { id: customerId, active: true },
    select: { name: true },
  });
  check(c, "Select an active customer.");
  check(
    await tx.department.findFirst({
      where: { id: departmentId, active: true },
      select: { id: true },
    }),
    "Select an active department.",
  );
  return c.name;
}
export async function save(
  tx: Tx,
  actor: number,
  input: z.output<typeof draft>,
  existing?: Quote,
) {
  const { lines, issued, validUntil, ...fields } = input;
  check(validUntil >= issued, "Validity cannot end before the quotation date.");
  const customerName = await validateLinks(
    tx,
    input.customerId,
    input.departmentId,
  );
  const amounts = calculate(lines);
  const data = {
    ...fields,
    customerName,
    issued: new Date(issued),
    validUntil: new Date(validUntil),
    total: amounts.total,
  };
  let q: Quote;
  if (existing) {
    check(
      existing.creatorId === actor &&
        existing.status === "DRAFT" &&
        existing.current,
      "Only your current draft can be edited.",
    );
    q = await tx.quotation.update({
      where: { id: existing.id },
      data: {
        ...data,
        version: { increment: 1 },
        lines: { deleteMany: {}, create: amounts.lines },
      },
      include,
    });
  } else {
    const seq = await tx.documentSequence.update({
      where: { documentType: "QT" },
      data: { value: { increment: 1 } },
    });
    q = await tx.quotation.create({
      data: {
        ...data,
        creatorId: actor,
        number: "QT" + String(seq.value).padStart(5, "0"),
        reason: "",
        lines: { create: amounts.lines },
      },
      include,
    });
  }
  await log(tx, actor, q, existing ? "EDIT" : "CREATE");
  return q;
}
