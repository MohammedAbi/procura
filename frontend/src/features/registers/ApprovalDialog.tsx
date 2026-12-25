import { useEffect, useRef, useState } from "react";
import { useMutation } from "@tanstack/react-query";
import { approvals, decisionText, write, type Supplier } from "./suppliers";

export function ApprovalDialog({
  supplier,
  close,
}: {
  supplier: Supplier;
  close: (saved?: Supplier) => void;
}) {
  const ref = useRef<HTMLDialogElement>(null);
  const [status, setStatus] = useState("");
  const reason = status === "REJECTED" || status === "SUSPENDED";
  const save = useMutation({
    mutationFn: (decisionComment: string) =>
      write("/" + supplier.id + "/approval", {
        version: supplier.version,
        approvalStatus: status,
        decisionComment,
      }),
    onSuccess: (s) => close(s),
  });
  useEffect(() => {
    const el = ref.current!;
    el.showModal();
    return () => el.close();
  }, []);
  return (
    <dialog
      ref={ref}
      className="supplier-dialog register max-w-lg"
      aria-labelledby="review-title"
      onCancel={(e) => {
        e.preventDefault();
        if (!save.isPending) close();
      }}
    >
      <form
        onSubmit={(e) => {
          e.preventDefault();
          if (!save.isPending)
            save.mutate(String(new FormData(e.currentTarget).get("comment")));
        }}
      >
        <header className="bar">
          <h1 id="review-title">Supplier Approval · {supplier.number}</h1>
        </header>
        <div className="grid gap-3 p-3">
          <strong>{supplier.name}</strong>
          <p>
            Organization number · {supplier.organization || "Not recorded"}
            <br />
            VAT number · {supplier.vatNumber || "Not recorded"}
          </p>
          <p className="break-words">{decisionText(supplier)}</p>
          <label>
            New approval status
            <select
              required
              value={status}
              onChange={(e) => setStatus(e.target.value)}
            >
              <option value="">Select a status</option>
              {Object.entries(approvals)
                .filter(([k]) => k !== supplier.approvalStatus)
                .map(([k, v]) => (
                  <option key={k} value={k}>
                    {v}
                  </option>
                ))}
            </select>
          </label>
          <label>
            {reason ? "Reason (required)" : "Approval comment"}
            <textarea
              required={reason}
              name="comment"
              maxLength={1000}
              rows={3}
            />
          </label>
          {save.error && <p role="alert">{save.error.message}</p>}
        </div>
        <footer className="bar justify-end">
          <button disabled={!status || save.isPending}>Save Decision</button>
          <button
            type="button"
            disabled={save.isPending}
            onClick={() => close()}
          >
            Close
          </button>
        </footer>
      </form>
    </dialog>
  );
}
