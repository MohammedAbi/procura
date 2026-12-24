import { useEffect, useRef, useState } from "react";
import { createPortal } from "react-dom";
import { FormProvider, useForm } from "react-hook-form";
import { X } from "lucide-react";
import { date, statusName, type Order } from "./orders";
import { OrderInformation } from "./OrderInformation";
import { EditableLines } from "./EditableLines";
import "./dialog.css";

export function PurchaseOrderDialog({
  initial,
  copy,
  save,
  close,
}: {
  initial: Order;
  copy: boolean;
  save: (order: Order, submit: boolean) => Order;
  close: () => void;
}) {
  const dialog = useRef<HTMLDialogElement>(null);
  const [record, setRecord] = useState(initial);
  const [error, setError] = useState("");
  const [saved, setSaved] = useState(false);
  const methods = useForm<Order>({ defaultValues: initial });
  const readonly = record.status !== "DRAFT";
  const review = copy && !record.id;
  const { isDirty } = methods.formState;
  useEffect(() => {
    if (readonly || (!isDirty && !review)) return;
    function warn(event: BeforeUnloadEvent) {
      event.preventDefault();
      event.returnValue = true;
    }
    window.addEventListener("beforeunload", warn);
    return () => window.removeEventListener("beforeunload", warn);
  }, [readonly, isDirty, review]);

  const title = record.id
    ? (readonly ? "View" : "Edit") + " Purchase Order – " + record.reference
    : "New Purchase Order";
  useEffect(() => {
    const element = dialog.current!;
    element.showModal();
    return () => element.close();
  }, []);
  function dismiss() {
    if (
      readonly ||
      (!isDirty && !review) ||
      window.confirm("Discard unsaved changes to this purchase order?")
    )
      close();
  }
  function persist(order: Order, mode: string | null | undefined) {
    if (readonly) return;
    try {
      const result = save(order, mode === "submit");
      if (mode === "exit" || mode === "submit") {
        close();
        return;
      }
      methods.reset(result);
      setRecord(result);
      setError("");
      setSaved(true);
    } catch (e) {
      setError(
        e instanceof Error && !(e instanceof DOMException)
          ? e.message
          : "Could not save the demo draft. Check browser storage.",
      );
    }
  }
  return createPortal(
    <dialog
      ref={dialog}
      className="order-dialog"
      aria-labelledby="order-title"
      onCancel={(e) => {
        e.preventDefault();
        dismiss();
      }}
      onKeyDown={(e) => {
        if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === "s") {
          e.preventDefault();
          if (!readonly) e.currentTarget.querySelector("form")?.requestSubmit();
        }
      }}
    >
      <FormProvider {...methods}>
        <form
          onSubmit={(e) => {
            const target = (e.nativeEvent as SubmitEvent).submitter;
            void methods.handleSubmit((o) =>
              persist(o, target?.getAttribute("value")),
            )(e);
          }}
        >
          <header>
            <h1 id="order-title">{title}</h1>
            <span>
              Owner {record.creator} · {statusName(record.status)}
            </span>
            <button
              className="ml-auto"
              type="button"
              aria-label="Close dialog"
              onClick={dismiss}
            >
              <X size={16} />
            </button>
          </header>
          <div className="dialog-body">
            <fieldset disabled={readonly} className="contents">
              {review && (
                <label className="flag">
                  <input type="checkbox" required />I have reviewed the delivery
                  date and prices for this copy.
                </label>
              )}
              {record.correction && (
                <p className="mb-2 font-semibold">
                  Returned for correction · {record.correction}
                </p>
              )}
              <OrderInformation />
              <EditableLines readonly={readonly} />
            </fieldset>
          </div>
          <footer>
            <div className="mr-auto text-support">
              Created by {record.creator} · {date(record.created)}
              <br />
              Last modified by {record.modifiedBy || record.creator} ·{" "}
              {record.modified
                ? new Date(record.modified).toLocaleString("nb-NO", {
                    timeZone: "Europe/Oslo",
                    dateStyle: "short",
                    timeStyle: "short",
                  })
                : date(record.created)}
            </div>
            {error ? (
              <strong role="alert">{error}</strong>
            ) : (
              <span role="status">
                {readonly
                  ? "Read only"
                  : isDirty
                    ? "Unsaved changes"
                    : saved
                      ? "Draft saved"
                      : "Demo · browser storage"}
              </span>
            )}
            <button type="submit" disabled={readonly}>
              Save
            </button>
            <button type="submit" value="submit" disabled={readonly}>
              Submit for Approval
            </button>
            <button type="submit" value="exit" disabled={readonly}>
              Save and Close
            </button>
            <button type="button" onClick={dismiss}>
              Close
            </button>
          </footer>
        </form>
      </FormProvider>
    </dialog>,
    document.body,
  );
}
