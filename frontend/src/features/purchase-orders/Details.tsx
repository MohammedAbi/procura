import { SupportingFiles } from "./SupportingFiles";
import { Link } from "react-router";
import { useSession } from "../../app/providers/session";
import { decimalText } from "../../utils/decimal";
import { confirmDisclosure } from "./supplierReview";
import { pdfUrl } from "./api";
import { formatRate } from "../registers/exchangeRates";
import { QuotationFiles } from "./QuotationFiles";
import { date, money, type Order, type OrderPdf } from "./orders";
export function Summary({ order: o }: { order?: Order }) {
  const { user } = useSession();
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
                decimalText(l.received) +
                " of " +
                decimalText(l.quantity) +
                " received",
            )
            .join(" · "),
        }
      : {}),
    Supplier: o.supplier,
    "Supplier Reference": o.supplierRef,
    "Our Contact Person": o.ourReference,
    "Supplier-visible LIMS Number": o.supplierLimsNumber,
    "Supplier Quotation Number": o.quotationReference,
    "Supplier Quotation Date": date(o.quotationDate),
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
    "Supplier Contact Person": o.contact,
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
    ...(o.status === "PENDING_APPROVAL" &&
    user.approvalLimitNok &&
    user.permissions.includes("orders.approve.department")
      ? {
          "Your PO limit":
            money.format(Number(user.approvalLimitNok)) +
            " NOK" +
            (o.nok !== null && o.nok > Number(user.approvalLimitNok)
              ? " · Order exceeds limit"
              : ""),
        }
      : {}),
    Description: o.description,
    "Internal LIMS Job Numbers": o.job,
    "Internal Justification": o.justification,
    "Created By": o.creator,
    ...(o.requestedApprover ||
    (user.generalApprovers?.length &&
      ["DRAFT", "PENDING_APPROVAL"].includes(o.status))
      ? { "Requested Approver": o.requestedApprover || "Any general approver" }
      : {}),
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
          <dd>
            {label === "Accepted Customer Quotation" &&
            o.customerQuotation &&
            user.permissions.includes("quotations.manage") ? (
              <Link
                className="underline"
                to={
                  "/quotations?status=ACCEPTED&search=" +
                  o.customerQuotation.number
                }
              >
                {value}
              </Link>
            ) : (
              value || "—"
            )}
          </dd>
        </div>
      ))}
      {user.permissions.includes("shipments.manage") && (
        <div className="border-t border-line mt-2 pt-2">
          <dt className="font-semibold">Related Shipments</dt>
          <dd>
            {o.shipments?.map((s) => (
              <Link
                key={s.number}
                className="block underline"
                to={"/shipments?status=" + s.status + "&search=" + s.number}
              >
                {s.number} · {s.purpose} · {s.status.toLowerCase()}
              </Link>
            ))}
            {!o.shipments?.length && <p>No visible shipments.</p>}
            {["APPROVED", "RECEIVED"].includes(o.status) && (
              <Link
                className="inline-flex items-center mt-1 px-2 h-button border border-strong rounded-panel bg-toolbar"
                to={"/shipments?newFrom=" + o.id}
              >
                Create Shipment
              </Link>
            )}
          </dd>
        </div>
      )}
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
                onClick={async (event) => {
                  event.preventDefault();
                  const url = event.currentTarget.href;
                  if (await confirmDisclosure(order))
                    window.location.assign(url);
                }}
              >
                Download
              </a>
            </div>
          </div>
        ))}
        {order && <SupportingFiles key={order.id} order={order} />}
        {order ? <QuotationFiles order={order} /> : "No order selected."}
      </div>
    </>
  );
}
