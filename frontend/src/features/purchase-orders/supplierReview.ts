import { confirmAction } from "../../components/ui/confirmAction";
import type { Order, SupplierReview } from "./orders";

export function customerWarning(o: Order) {
  const normalize = (s: string) => s.trim().replace(/\s+/g, " ").toLowerCase();
  const name = normalize(o.customer);
  if (name) {
    const fields = [
      ["order description", o.description],
      ["supplier message", o.message],
      ["delivery address", o.address],
      ["our reference", o.ourReference],
      ["supplier LIMS", o.supplierLimsNumber],
      ["quotation reference", o.quotationReference],
      ...o.lines
        .filter((l) => !l.cancelled)
        .map((l, i) => [
          "line " + (l.number || i + 1),
          [l.code, l.description, l.unit].join(" "),
        ]),
    ] as const;
    const matches = fields
      .filter(([, text]) => normalize(text ?? "").includes(name))
      .map(([label]) => label);
    if (matches.length)
      return (
        "Customer name visible to supplier in " +
        matches.join(", ") +
        ". Remove it if confidential."
      );
  }
}
export function supplierNotes(o: Order, supplier?: SupplierReview) {
  const warning = customerWarning(o);
  const notes = warning ? [warning] : [];
  if (supplier) {
    const missing = [
      !supplier.address?.trim() && "street address",
      !supplier.postalCode?.trim() && "postal code",
      !supplier.city?.trim() && "city",
    ].filter(Boolean);
    if (missing.length)
      notes.push(
        "Supplier register missing " +
          missing.join(", ") +
          ". Contact purchasing to update the address.",
      );
    if (supplier.currency !== o.currency)
      notes.push("Supplier default currency is " + supplier.currency + ".");
  }
  const omitted = [
    !o.ourReference.trim() && "Our Reference",
    !o.supplierLimsNumber.trim() && "LIMS",
  ].filter(Boolean);
  if (omitted.length)
    notes.push(
      "Optional fields omitted from supplier PDF — " +
        omitted.join(" and ") +
        ".",
    );
  return notes;
}

export function submissionIssues(order: Order, approvalStatus?: string) {
  const issues: string[] = [];
  if (
    !order.supplier.trim() ||
    (approvalStatus && approvalStatus !== "APPROVED")
  )
    issues.push("approved supplier");
  if (!order.department.trim()) issues.push("department");
  if (!order.category.trim()) issues.push("product category");
  if (!order.description.trim()) issues.push("order description");
  if (order.rechargeable && !order.customerId) issues.push("recharge customer");
  if (order.investment && !order.car.trim()) issues.push("CAR reference");
  if (order.beforeApproval && !order.justification.trim())
    issues.push("internal justification");
  const lines = order.lines.filter((line) => !line.cancelled);
  if (!lines.length) issues.push("at least one order line");
  if (
    lines.some(
      (l) =>
        !l.description.trim() ||
        !l.unit.trim() ||
        !Number.isInteger(l.quantity) ||
        l.quantity <= 0 ||
        !(l.price >= 0) ||
        !(l.discount >= 0 && l.discount <= 100),
    )
  )
    issues.push("line descriptions, units, quantities, prices and discounts");
  if (lines.some((l) => !l.vatCode)) issues.push("VAT on each line");
  return issues;
}

export function confirmDisclosure(target: Order) {
  const warning = customerWarning(target);
  return (
    !warning ||
    confirmAction("Review customer information", warning, "Continue to PDF")
  );
}
