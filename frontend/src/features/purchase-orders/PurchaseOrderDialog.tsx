import { Spinner } from "../../components/ui/Spinner";
import {
  confirmDiscard,
  confirmAction,
} from "../../components/ui/confirmAction";
import { supplierNotes, submissionIssues } from "./supplierReview";
import type { Lookups } from "./api";
import { useSession } from "../../app/providers/session";
import { useEffect, useRef, useState } from "react";
import { createPortal } from "react-dom";
import { FormProvider, useForm } from "react-hook-form";
import { X } from "lucide-react";
import { date, statusName, type Order } from "./orders";
import { OrderInformation } from "./OrderInformation";
import { QuotationFiles, type Changes } from "./QuotationFiles";
import { EditableLines } from "./EditableLines";
import "./dialog.css";

export function PurchaseOrderDialog({
  initial,
  options,
  copy,
  save,
  close,
}: {
  initial: Order;
  options: Lookups;
  copy: boolean;
  save: (order: Order, submit: boolean) => Promise<Order>;
  close: () => void;
}) {
  const dialog = useRef<HTMLDialogElement>(null);
  const [record, setRecord] = useState(initial);
  const [error, setError] = useState("");
  const [saved, setSaved] = useState(false);
  const methods = useForm<Order>({ defaultValues: initial });
  const { user } = useSession();
  const readonly =
    !!record.readOnly ||
    record.status !== "DRAFT" ||
    record.creator !== user.username ||
    !user.permissions.includes("orders.create");
  const review = copy && !record.id;
  const [changes, change] = useState<Changes>({ added: [], removed: [] });
  const isDirty =
    methods.formState.isDirty ||
    changes.added.length > 0 ||
    changes.removed.length > 0;
  const { isSubmitting } = methods.formState;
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
  async function dismiss() {
    if (isSubmitting) return;
    if (
      readonly ||
      (!isDirty && !review) ||
      (await confirmDiscard("purchase order"))
    )
      close();
  }
  async function persist(order: Order, mode: string | null | undefined) {
    if (readonly || isSubmitting) return;
    try {
      if (mode === "submit") {
        const supplier = options.suppliers.find(
          (s) => s.name === order.supplier,
        );
        const issues = submissionIssues(order, supplier?.approvalStatus);
        if (issues.length) {
          setError("Before submission, check " + issues.join(" · ") + ".");
          return;
        }
        const notes = supplierNotes(order, supplier);
        if (
          !(await confirmAction(
            "Submit for approval?",
            [
              ...notes,
              "Confirm " +
                order.currency +
                " and submit this supplier-facing order for approval?",
            ].join("\n\n"),
            "Submit for Approval",
          ))
        )
          return;
      }
      const result = await save(
        {
          ...order,
          pendingFiles: changes.added,
          removedFiles: changes.removed,
        },
        mode === "submit",
      );
      if (mode === "exit" || mode === "submit") {
        close();
        return;
      }
      methods.reset(result);
      change({ added: [], removed: [] });
      setRecord(result);
      setError("");
      setSaved(true);
    } catch (e) {
      setError(
        e instanceof Error && !(e instanceof DOMException)
          ? e.message
          : "Unable to save the draft.",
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
            <fieldset disabled={readonly || isSubmitting} className="contents">
              {readonly &&
                supplierNotes(record, record.supplierReview).map((note) => (
                  <p className="text-support" key={note}>
                    {note}
                  </p>
                ))}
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
              <OrderInformation
                options={options}
                hasQuoteFiles={
                  changes.added.length > 0 ||
                  record.files.some(
                    (file) => !file.id || !changes.removed.includes(file.id),
                  )
                }
              >
                <QuotationFiles
                  order={record}
                  changes={changes}
                  change={readonly ? undefined : change}
                />
              </OrderInformation>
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
            {isSubmitting ? (
              <Spinner label="Saving" />
            ) : error ? (
              <strong
                className="max-h-20 overflow-auto max-w-[42%]"
                role="alert"
              >
                {error}
              </strong>
            ) : (
              <span role="status">
                {readonly
                  ? "Read only"
                  : isDirty
                    ? "Unsaved changes"
                    : saved
                      ? "Draft saved"
                      : "Purchase order"}
              </span>
            )}
            <button type="submit" disabled={readonly || isSubmitting}>
              Save
            </button>
            <button
              type="submit"
              value="submit"
              disabled={
                readonly ||
                isSubmitting ||
                !user.permissions.includes("orders.submit.own")
              }
            >
              Submit for Approval
            </button>
            <button
              type="submit"
              value="exit"
              disabled={readonly || isSubmitting}
            >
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
