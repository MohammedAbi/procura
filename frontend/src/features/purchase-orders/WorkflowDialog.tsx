import { decimalText } from "../../utils/decimal";
import { DecimalInput } from "../../components/ui/DecimalInput";
import { supplierNotes, submissionIssues } from "./supplierReview";
import { QuotationFiles } from "./QuotationFiles";
import type { User } from "../../services/http";
import { useEffect, useRef, useState } from "react";
import { createPortal } from "react-dom";
import {
  activeReceipts,
  eligible,
  itemActions,
  today,
  type Action,
  type Request,
} from "./workflow";
import { date, money, type Order } from "./orders";
import "./dialog.css";

export default function WorkflowDialog({
  order,
  actor,
  action,
  initialItems,
  apply,
  close,
}: {
  order: Order;
  actor: User;
  action: Action;
  initialItems: string[];
  apply: (request: Request) => Promise<void>;
  close: () => void;
}) {
  const ref = useRef<HTMLDialogElement>(null);
  const [error, setError] = useState("");
  const all = action === "Receive Entire Order";
  const reverse = action === "Reverse Receipt";
  const receive = all || action === "Receive Item";
  const itemAction = itemActions.find((a) => a === action);
  const lines = order.lines.filter((l) =>
    eligible(order, actor, l, itemAction ?? "Receive Item"),
  );
  const receipts = activeReceipts(order);
  const choices = lines.flatMap((line) => {
    const base = {
      line,
      key: line.internal,
      description:
        line.number + ". " + line.description + " (" + line.unit + ")",
      max: line.remaining,
      detail:
        "Ordered " +
        decimalText(line.quantity) +
        " · Previously received " +
        decimalText(line.received) +
        " · Remaining " +
        decimalText(line.remaining),
    };
    if (!reverse) return [base];
    return receipts
      .filter((m) => m.line === line.internal)
      .map((m) => ({
        ...base,
        key: m.id,
        max: m.available,
        detail:
          "Receipt #" +
          ((order.movements?.findIndex((entry) => entry.id === m.id) ?? -1) +
            1) +
          " · " +
          date(m.date) +
          " · " +
          m.user +
          " · " +
          decimalText(m.available) +
          " available" +
          (m.comment ? " · " + m.comment : ""),
      }));
  });
  const [items, setItems] = useState(() =>
    choices
      .filter((c) => initialItems.includes(c.line.internal))
      .map((c) => c.key),
  );
  const skipped = initialItems.filter(
    (id) => !choices.some((c) => c.line.internal === id),
  ).length;
  useEffect(() => {
    const d = ref.current!;
    d.showModal();
    return () => d.close();
  }, []);
  const issues =
    action === "Submit for Approval"
      ? submissionIssues(order, order.supplierReview?.approvalStatus)
      : [];
  const [busy, setBusy] = useState(false);
  async function confirm(data: FormData) {
    if (busy) return;
    setBusy(true);
    try {
      await apply({
        action,
        reason: String(data.get("reason") ?? ""),
        date: String(data.get("date") ?? ""),
        comment: String(data.get("comment") ?? ""),
        selected: items,
        reversals: reverse
          ? items.map((receipt) => ({
              receipt,
              quantity: Number(String(data.get(receipt)).replace(",", ".")),
            }))
          : undefined,
        items:
          action === "Receive Item"
            ? items.map((line) => ({
                line,
                quantity: Number(String(data.get(line)).replace(",", ".")),
              }))
            : undefined,
      });
    } catch (e) {
      setBusy(false);
      setError(e instanceof Error ? e.message : "Unable to update this order.");
    }
  }
  return createPortal(
    <dialog
      className="order-dialog workflow"
      ref={ref}
      onCancel={(e) => {
        e.preventDefault();
        if (!busy) close();
      }}
      aria-labelledby="workflow-title"
    >
      <form
        onSubmit={(e) => {
          e.preventDefault();
          confirm(new FormData(e.currentTarget));
        }}
      >
        <header>
          <h1 id="workflow-title">{action}</h1>
          <strong>{order.reference}</strong>
        </header>
        <div className="dialog-body space-y-3">
          <p>
            {order.supplier || "No supplier"} · {money.format(order.total)}{" "}
            {order.currency} excl. VAT · VAT{" "}
            {order.vatTotal == null
              ? "Not recorded"
              : money.format(order.vatTotal)}{" "}
            {order.grossTotal != null && (
              <>
                · Total incl. VAT {money.format(order.grossTotal)}{" "}
                {order.currency}
              </>
            )}{" "}
            {!!order.reverseVat && (
              <>· Reverse charge (buyer) {money.format(order.reverseVat)}</>
            )}{" "}
            · Owner {order.creator}
          </p>
          {action === "Cancel Order" && (
            <p>
              Orders with draft, ready or in-transit shipments cannot be
              cancelled. Check with Logistics before continuing.
            </p>
          )}
          {!!issues.length && (
            <p role="alert">Open the draft and check {issues.join(" · ")}.</p>
          )}
          {!issues.length &&
            (action === "Submit for Approval" || action === "Approve") && (
              <div>
                {supplierNotes(order, order.supplierReview).map((note) => (
                  <p key={note}>{note}</p>
                ))}
                <label className="flag">
                  <input type="checkbox" required />I confirm {order.currency}{" "}
                  and have reviewed the supplier-facing text.
                </label>
              </div>
            )}
          <p>
            {receive ? "Received by" : "Acting as"} {actor.username} ·{" "}
            {actor.department.name}
          </p>
          {(action === "Approve" || action === "Return for Correction") && (
            <section>
              <strong>Supplier Quotation {order.quotationReference}</strong>
              <QuotationFiles order={order} />
            </section>
          )}
          {receive && (
            <label>
              Receipt date
              <input
                type="date"
                name="date"
                required
                max={today()}
                defaultValue={today()}
              />
            </label>
          )}
          {itemAction && (
            <>
              {skipped > 0 && (
                <p role="status">
                  {skipped} selected {skipped === 1 ? "line is" : "lines are"}{" "}
                  ineligible for this action and excluded.
                </p>
              )}
              <div className="flex flex-wrap gap-2 items-center">
                <strong role="status">
                  {items.length} of {choices.length}{" "}
                  {reverse ? "receipts" : "lines"} selected
                </strong>
                <button
                  type="button"
                  disabled={items.length === choices.length}
                  onClick={() => setItems(choices.map((c) => c.key))}
                >
                  Select all
                </button>
                <button
                  type="button"
                  disabled={!items.length}
                  onClick={() => setItems([])}
                >
                  Clear selection
                </button>
              </div>
            </>
          )}
          {(itemAction || all) &&
            choices.map(({ line, key, description, detail, max }) => {
              const checked = all || items.includes(key);
              return (
                <fieldset key={key} className="border border-line p-2">
                  <label className="flag">
                    <input
                      type="checkbox"
                      disabled={all}
                      checked={checked}
                      onChange={() =>
                        setItems(
                          checked
                            ? items.filter((id) => id !== key)
                            : [...items, key],
                        )
                      }
                    />
                    {description}
                  </label>
                  <p>{detail}</p>
                  {(receive || reverse) && (
                    <label>
                      {reverse ? "Reversed quantity" : "Quantity to receive"} ·
                      line {line.number}
                      <DecimalInput
                        name={key}
                        min={1}
                        max={max}
                        places={0}
                        required
                        disabled={!checked}
                        readOnly={all}
                        value={max}
                      />
                    </label>
                  )}
                </fieldset>
              );
            })}
          {(receive || action === "Comment on Item") && (
            <label>
              Comment
              <textarea name="comment" required={!receive} rows={2} />
            </label>
          )}
          {(reverse ||
            action === "Cancel Item" ||
            action === "Cancel Order" ||
            action === "Return for Correction") && (
            <label>
              Reason
              <textarea name="reason" required rows={3} />
            </label>
          )}
          {error && (
            <p role="alert" className="font-semibold">
              {error}
            </p>
          )}
        </div>
        <footer className="justify-end">
          <button
            type="submit"
            disabled={
              busy || !!issues.length || (!!itemAction && !items.length)
            }
          >
            Confirm {action}
          </button>
          <button type="button" disabled={busy} onClick={close}>
            Close
          </button>
        </footer>
      </form>
    </dialog>,
    document.body,
  );
}
