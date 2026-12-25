import type { z } from "zod";
import {
  check,
  include,
  log,
  status,
  today,
  validateLinks,
  type action,
  type Tx,
  type Quote,
} from "./model.js";
import { documentFor } from "./pdf.js";
export async function transition(
  tx: Tx,
  actor: number,
  q: Quote,
  input: z.output<typeof action>,
  day = today(),
) {
  const { action: a, reason = "" } = input;
  check(q.current, "This revision has been superseded.");
  const state = status(q, day);
  const open = state === "SENT" || state === "UNDER_REVIEW";
  if (a === "revise") {
    check(
      open || state === "EXPIRED" || state === "REJECTED",
      "Only issued, expired or rejected quotations can be revised.",
    );
    await validateLinks(tx, q.customerId, q.departmentId);
    await tx.quotation.update({
      where: { id: q.id },
      data: { current: false, version: { increment: 1 } },
    });
    const issued = new Date(day);
    const next = await tx.quotation.create({
      data: {
        number: q.number,
        revision: q.revision + 1,
        creatorId: actor,
        reason: "",
        customerName: q.customerName,
        customerId: q.customerId,
        departmentId: q.departmentId,
        contact: q.contact,
        email: q.email,
        address: q.address,
        reference: q.reference,
        limsJobs: q.limsJobs,
        issued,
        validUntil: new Date(issued.getTime() + 30 * 86400000),
        turnaround: q.turnaround,
        terms: q.terms,
        language: q.language,
        currency: q.currency,
        description: q.description,
        comments: q.comments,
        total: q.total,
        lines: {
          create: q.lines.map((l) => ({
            position: l.position,
            code: l.code,
            analysis: l.analysis,
            method: l.method,
            description: l.description,
            quantity: l.quantity,
            unit: l.unit,
            price: l.price,
            discount: l.discount,
            total: l.total,
          })),
        },
      },
      include,
    });
    await log(tx, actor, next, "REVISE");
    return next;
  }
  if (a === "send") {
    check(
      state === "DRAFT" && q.creatorId === actor,
      "Only your own draft can be sent.",
    );
    check(
      q.lines.every((l) => l.quantity.isInteger() && l.quantity.gt(0)),
      "Use positive whole quantities.",
    );
    check(
      q.email && q.lines.length && q.description,
      "Enter a customer email, description and at least one line.",
    );
    check(
      q.issued <= new Date(day) && q.validUntil >= new Date(day),
      "The quotation must be valid today.",
    );
    await validateLinks(tx, q.customerId, q.departmentId);
    await documentFor(tx, actor, q, true);
  } else if (a === "review")
    check(state === "SENT", "Only sent quotations can move to review.");
  else {
    check(
      open || (state === "DRAFT" && a === "cancel"),
      "This quotation is no longer open.",
    );
    check(reason, "Enter a reason for this decision.");
  }
  const acceptanceDate =
    a === "accept" ? new Date(input.acceptanceDate ?? day) : null;
  if (acceptanceDate)
    check(
      acceptanceDate >= q.issued &&
        acceptanceDate <= q.validUntil &&
        acceptanceDate <= new Date(day),
      "Acceptance date must be within the quotation validity period and cannot be in the future.",
    );
  const next = await tx.quotation.update({
    where: { id: q.id },
    data: {
      ...(acceptanceDate
        ? {
            acceptanceDate,
            confirmationReference: input.confirmationReference || null,
          }
        : {}),
      status: (
        {
          send: "SENT",
          review: "UNDER_REVIEW",
          accept: "ACCEPTED",
          reject: "REJECTED",
          cancel: "CANCELLED",
        } as const
      )[a],
      version: { increment: 1 },
      reason,
    },
    include,
  });
  await log(tx, actor, next, a === "send" ? "SEND_PREVIEW" : a.toUpperCase());
  return next;
}
