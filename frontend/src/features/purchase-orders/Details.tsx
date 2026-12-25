import { confirmDisclosure } from "./supplierReview";
import { pdfUrl } from "./api";
import { formatRate } from "../registers/exchangeRates";
import { QuotationFiles } from "./QuotationFiles";
import { date, money, type Order, type OrderPdf } from "./orders";
export function Summary({ order: o }: { order?: Order }) {
  if (!o) return <p className="p-3">No order selected.</p>;
  const values = {
    "Order Number": o.reference,
    ...(o.correction ? { Correction: o.correction } : {}),
    ...(o.lines.some((l) => l.received > 0)
      ? {
          Receiving: o.lines
            .filter((l) => !l.cancelled)
            .map(
              (l) =>
                l.number +
                ". " +
                l.received +
                " of " +
                l.quantity +
                " received",
            )
            .join(" · "),
        }
      : {}),
    Supplier: o.supplier,
    "Supplier Contact Reference": o.supplierRef,
    "Our Contact Person": o.ourReference,
    "LIMS Number (supplier)": o.supplierLimsNumber,
    "Supplier Quote No.": o.quotationReference,
    "Supplier Quote Date": date(o.quotationDate),
    ...(o.rechargeable
      ? { Customer: o.customer, "Customer Reference": o.customerReference }
      : {}),
    ...(o.customerQuotation
      ? {
          "Accepted Customer Quotation":
            o.customerQuotation.number +
            " · Rev. " +
            o.customerQuotation.revision,
        }
      : {}),
    "Document Language": o.english ? "English" : "Norwegian",
    "Contact Person": o.contact,
    "Expected Delivery Date": date(o.delivery),
    Department: o.department,
    "Cost Centre": o.centre,
    "Product Category": o.category,
    "Total excl. VAT": money.format(o.total),
    VAT: o.vatTotal == null ? "Not recorded" : money.format(o.vatTotal),
    ...(o.reverseVat
      ? { "Reverse charge (buyer)": money.format(o.reverseVat) }
      : {}),
    "Total incl. VAT": o.grossTotal == null ? "—" : money.format(o.grossTotal),
    Currency: o.currency,
    "Exchange Rate": o.rate
      ? formatRate(o.rate) + " · " + date(o.rateDate)
      : "Missing",
    "NOK excl. VAT": o.nok === null ? "—" : money.format(o.nok),
    Description: o.description,
    "LIMS Job Numbers": o.job,
    "Internal Justification": o.justification,
    "Created By": o.creator,
    "Approved By": o.approver,
    "Approval Date": date(o.approval),
    ...(o.cancellation ? { Cancellation: o.cancellation } : {}),
  };
  return (
    <dl className="overflow-auto p-2">
      {Object.entries(values).map(([label, value]) => (
        <div
          className="grid grid-cols-[45%_1fr] gap-2 py-0.5 wrap-anywhere"
          key={label}
        >
          <dt className="font-semibold">{label}</dt>
          <dd>{value || "—"}</dd>
        </div>
      ))}
    </dl>
  );
}
export function Attachments({
  order,
  preview,
}: {
  order?: Order;
  preview: (file: OrderPdf) => void;
}) {
  return (
    <>
      <h2>Attachments</h2>
      <div className="overflow-auto p-2">
        {order?.pdfs?.map((file) => (
          <div
            className="border-b border-line pb-2 mb-2 text-support"
            key={file.id}
          >
            {file.emailPreviews?.map((m, i) => (
              <details key={i}>
                <summary className="cursor-pointer">
                  Local preview · v{file.revision} · {m.recipient}
                </summary>
                <p>
                  {new Date(m.createdAt).toLocaleString("nb-NO", {
                    timeZone: "Europe/Oslo",
                  })}{" "}
                  · {m.actor.username}
                </p>
                <strong>{m.subject}</strong>
                <p className="whitespace-pre-wrap">{m.body}</p>
              </details>
            ))}
            <strong className="wrap-anywhere">{file.name}</strong> · v
            {file.revision} · {Math.ceil(file.size / 1024)} KB
            <p>
              {file.generatedBy.username} ·{" "}
              {new Date(file.createdAt).toLocaleString("nb-NO", {
                dateStyle: "short",
                timeStyle: "short",
                timeZone: "Europe/Oslo",
              })}
            </p>
            <div className="flex flex-wrap gap-2 items-center">
              <button className="underline" onClick={() => preview(file)}>
                Preview PDF
              </button>
              <a
                className="underline"
                href={pdfUrl(order.id, file.id) + "?download=1"}
                onClick={(event) => {
                  if (!confirmDisclosure(order)) event.preventDefault();
                }}
              >
                Download
              </a>
            </div>
          </div>
        ))}
        {order ? <QuotationFiles order={order} /> : "No order selected."}
      </div>
    </>
  );
}
