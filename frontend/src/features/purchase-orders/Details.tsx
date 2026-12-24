import { date, money, type Order } from "./orders";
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
    "Supplier Reference": o.supplierRef,
    "Contact Person": o.contact,
    "Expected Delivery Date": date(o.delivery),
    Department: o.department,
    "Cost Centre": o.centre,
    "Product Category": o.category,
    "Order Value": money.format(o.total),
    Currency: o.currency,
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
export function Attachments({ order }: { order?: Order }) {
  return (
    <>
      <h2>Attachments</h2>
      <div className="tools">
        {["Upload", "Open", "Download", "Preview", "Delete"].map((a) => (
          <button
            disabled
            key={a}
            title="Only file metadata is available in demo mode"
          >
            {a}
          </button>
        ))}
      </div>
      <div className="overflow-auto">
        {order?.files.length ? (
          order.files.map((f) => (
            <div
              className="border-b border-line p-2 wrap-anywhere"
              key={f.name}
            >
              {f.name}
              <p className="text-secondary text-support">
                PDF · {f.size} · {f.user} · {date(f.date)}
              </p>
            </div>
          ))
        ) : (
          <p className="p-2">
            {order ? "No attachments." : "No order selected."}
          </p>
        )}
      </div>
    </>
  );
}
