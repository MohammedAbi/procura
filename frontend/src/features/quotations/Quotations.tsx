import { decimalText } from "../../utils/decimal";
import { encodePdf } from "../../utils/encodePdf";
import { useEffect, useRef, useState } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { useSearchParams } from "react-router";
import { Plus, Copy, RefreshCw, Printer, FileText } from "lucide-react";
import { useSession } from "../../app/providers/session";
import { PdfPreview } from "../purchase-orders/PdfPreview";
import "../registers/registers.css";
import { QuotationDialog } from "./QuotationDialog";
import {
  amount,
  columns,
  date,
  expiryNotice,
  labels,
  money,
  request,
  type Quote,
  type Choices,
  type Status,
} from "./model";

const actions = {
  attach: "Attach PDF",
  send: "Preview Email",
  review: "Mark Under Review",
  accept: "Register Acceptance",
  reject: "Register Rejection",
  cancel: "Cancel",
  revise: "New Revision",
};
type Action = keyof typeof actions;
type DecisionFields = {
  reason: string;
  files: File[];
  acceptanceDate?: string;
  confirmationReference?: string;
};
export default function Quotations() {
  const { user } = useSession();
  if (!user.permissions.includes("quotations.manage"))
    return (
      <section className="register p-4">
        <h1>Quotations</h1>
        <p>Sales access is required to manage customer quotations.</p>
      </section>
    );
  return <Workspace />;
}
function Workspace() {
  const { user } = useSession();
  const [params, navigate] = useSearchParams();
  const value = params.get("status") ?? "DRAFT";
  const status = Object.hasOwn(labels, value) ? (value as Status) : "DRAFT";
  const client = useQueryClient();
  const key = ["quotations", user.id];
  const list = useQuery({
    queryKey: key,
    queryFn: ({ signal }) => request<Quote[]>("", undefined, signal),
    refetchInterval: 60000,
  });
  const choices = useQuery({
    queryKey: [...key, "lookups"],
    queryFn: ({ signal }) => request<Choices>("/lookups", undefined, signal),
  });
  const today = new Intl.DateTimeFormat("sv-SE", {
    timeZone: "Europe/Oslo",
  }).format(new Date());
  const [term, search] = useState(params.get("search") ?? "");
  const [selected, select] = useState<number>();
  const [dialog, open] = useState<{ source?: Quote; copy: boolean }>();
  const [notice, notify] = useState("");
  const [pdf, preview] = useState<{
    language: "en" | "nb";
    name: string;
    source: string;
    direct: boolean;
  }>();
  const [decision, decide] = useState<{ q: Quote; action: Action }>();
  const [history, showHistory] = useState<number>();
  const rows = (list.data ?? []).filter(
    (q) =>
      q.current &&
      q.status === status &&
      [
        q.number,
        q.customerName,
        q.reference,
        q.confirmationReference,
        q.description,
        q.contact,
        q.limsJobs,
      ]
        .join(" ")
        .toLowerCase()
        .includes(term.trim().toLowerCase()),
  );
  const current = rows.find((q) => q.id === selected) ?? rows[0];
  const revisions =
    list.data?.filter((q) => q.number === current?.number) ?? [];
  const q = (history && revisions.find((q) => q.id === history)) || current;
  const document = useMutation({
    mutationFn: async ({
      quote,
      direct,
    }: {
      quote: Quote;
      direct: boolean;
    }) => {
      const { version, name } = await request<{
        version: number;
        name: string;
      }>("/" + quote.id + "/pdf", { version: quote.version });
      return {
        name,
        language: quote.language,
        source: "/api/v1/quotations/" + quote.id + "/pdf/" + version,
        direct,
      };
    },
    onSuccess: preview,
  });
  function switchTo(s: Status, id?: number) {
    navigate({ status: s });
    select(id);
    showHistory(undefined);
    notify("");
    document.reset();
  }
  async function saved(row: Quote) {
    await client.invalidateQueries({ queryKey: key });
    search("");
    switchTo(row.status, row.id);
    notify(
      row.number +
        " · Revision " +
        row.revision +
        " · " +
        labels[row.status] +
        (row.status === "SENT"
          ? " · Local email preview only. No email delivered."
          : ""),
    );
  }
  const change = useMutation({
    mutationFn: async ({
      q,
      action,
      files,
      ...fields
    }: DecisionFields & { q: Quote; action: Action }) => {
      const size =
        files.reduce((sum, f) => sum + f.size, 0) +
        q.attachments.reduce((sum, f) => sum + f.size, 0);
      if (files.length + q.attachments.length > 5 || size > 5 * 1024 * 1024)
        throw new Error(
          "Each revision can hold up to five PDFs totalling 5 MiB.",
        );
      if (
        files.some(
          (f) => !f.size || !/\.pdf$/i.test(f.name) || f.name.length > 180,
        )
      )
        throw new Error(
          "Choose non-empty PDFs with filenames up to 180 characters.",
        );
      const uploads = files.length
        ? await Promise.all(files.map(encodePdf))
        : undefined;
      const version = q.version;
      return action === "attach"
        ? request<Quote>("/" + q.id + "/attachments", { version, uploads })
        : request<Quote>("/" + q.id + "/action", {
            version,
            action,
            ...fields,
            uploads,
          });
    },
    onSuccess: async (row) => {
      decide(undefined);
      await saved(row);
    },
  });
  const active = !!q?.current && !change.isPending;
  const issued = active && (q.status === "SENT" || q.status === "UNDER_REVIEW");
  const allowed: Record<Action, boolean> = {
    attach: issued || (active && q.status === "ACCEPTED"),
    send: active && q.status === "DRAFT",
    review: active && q.status === "SENT",
    accept: issued,
    reject: issued,
    cancel: issued || (active && q.status === "DRAFT"),
    revise:
      issued || (active && (q.status === "REJECTED" || q.status === "EXPIRED")),
  };
  const mail = q?.documents[0]?.preview;
  const error = list.error ?? choices.error ?? document.error;
  return (
    <>
      <title>Quotations · Procura</title>
      <section className="register flex flex-col min-w-0">
        <header
          className="bar [&_button]:px-1!"
          style={{ gap: 4, paddingInline: 8 }}
        >
          <button
            disabled={!choices.data}
            onClick={() => open({ copy: false })}
          >
            <Plus size={15} />
            New Quotation
          </button>
          <button
            disabled={!q || !choices.data}
            onClick={() => open({ source: q, copy: true })}
          >
            <Copy size={15} />
            Copy to New
          </button>
          <button
            disabled={list.isFetching}
            onClick={() => {
              notify("");
              document.reset();
              void client.invalidateQueries({ queryKey: key });
            }}
          >
            <RefreshCw size={15} />
            Refresh
          </button>
          {(
            ["revise", "send", "review", "accept", "reject", "cancel"] as const
          ).map((a) => (
            <button
              key={a}
              disabled={!allowed[a]}
              title={
                allowed[a]
                  ? actions[a]
                  : "Unavailable for this revision or status"
              }
              onClick={() => {
                change.reset();
                if (q) decide({ q, action: a });
              }}
            >
              {actions[a]}
            </button>
          ))}
          {[false, true].map((direct) => (
            <button
              key={String(direct)}
              disabled={!q || document.isPending}
              onClick={() => q && document.mutate({ quote: q, direct })}
            >
              {direct ? <Printer size={15} /> : <FileText size={15} />}
              {direct ? "Print" : "Preview PDF"}
            </button>
          ))}
        </header>
        <div className="bar">
          <h1>Quotations</h1>
          {Object.entries(labels).map(([s, label]) => (
            <button
              key={s}
              aria-pressed={s === status}
              style={
                s === status
                  ? {
                      background: "var(--color-selected)",
                      border: "2px solid var(--color-focus)",
                      fontWeight: 600,
                    }
                  : undefined
              }
              onClick={() => switchTo(s as Status)}
            >
              {label}
            </button>
          ))}
          <input
            type="search"
            className="ml-auto w-64 max-w-full"
            placeholder="Quotation, customer, ref. or LIMS"
            aria-label="Search quotations"
            value={term}
            onChange={(e) => search(e.target.value)}
          />
        </div>
        {error && (
          <p role="alert" className="p-2">
            {error.message}
          </p>
        )}
        {notice && (
          <p role="status" className="p-2">
            {notice}
          </p>
        )}
        <div className="overflow-auto h-[34dvh] min-h-36">
          <table
            className="w-full border-separate border-spacing-0"
            aria-label="Quotations"
          >
            <thead>
              <tr>
                {[
                  "Quotation No.",
                  "Revision",
                  "Customer",
                  "Contact Person",
                  "Customer Reference",
                  "Description",
                  "Department",
                  "Created By",
                  "Quotation Date",
                  "Valid Until",
                  "Total excl. VAT",
                  "Currency",
                  "Status",
                ].map((h) => (
                  <th key={h}>{h}</th>
                ))}
              </tr>
            </thead>
            <tbody>
              {rows.map((r) => (
                <tr
                  key={r.id}
                  style={
                    r === current
                      ? { background: "var(--color-selected)" }
                      : undefined
                  }
                  onClick={() => {
                    select(r.id);
                    showHistory(undefined);
                    notify("");
                  }}
                  onDoubleClick={() => open({ source: r, copy: false })}
                >
                  <td>
                    <button
                      className="underline"
                      disabled={!choices.data}
                      onClick={() => open({ source: r, copy: false })}
                    >
                      {r.number}
                    </button>
                  </td>
                  <td>{r.revision}</td>
                  <td>{r.customerName}</td>
                  <td>{r.contact}</td>
                  <td>{r.reference}</td>
                  <td className="truncate max-w-64">{r.description}</td>
                  <td>{r.department.name}</td>
                  <td>{r.creator.username}</td>
                  <td>{date(r.issued)}</td>
                  <td>
                    {date(r.validUntil)} {expiryNotice(r, today)}
                  </td>
                  <td style={{ textAlign: "right" }}>{money(r.total)}</td>
                  <td>{r.currency}</td>
                  <td>{labels[r.status]}</td>
                </tr>
              ))}
            </tbody>
          </table>
          {!rows.length && (
            <p className="p-3">
              {list.isPending
                ? "Loading quotations…"
                : "No matching quotations."}
            </p>
          )}
        </div>
        {q && (
          <>
            <div className="bar">
              <strong>
                {q.number} · {q.customerName}
              </strong>
              {revisions.map((r) => (
                <button
                  key={r.id}
                  aria-pressed={r.id === q.id}
                  className={r.id === q.id ? "font-semibold underline" : ""}
                  onClick={() => {
                    select(current?.id);
                    showHistory(r.current ? undefined : r.id);
                  }}
                >
                  Rev. {r.revision}
                  {r.current ? "" : " (previous)"}
                </button>
              ))}
              <button
                disabled={!choices.data}
                onClick={() => open({ source: q, copy: false })}
              >
                {q.status === "DRAFT" ? "Edit Draft" : "View Details"}
              </button>
              <button
                disabled={!allowed.attach || q.attachments.length >= 5}
                title="Add a supporting PDF to this issued or accepted revision"
                onClick={() => {
                  change.reset();
                  decide({ q, action: "attach" });
                }}
              >
                Attach PDF ({q.attachments.length})
              </button>
              <strong className="ml-auto">
                Total excl. VAT · {money(q.total)} {q.currency}
              </strong>
            </div>
            <div className="overflow-auto max-h-[28dvh]">
              <table className="w-full" aria-label="Quotation lines">
                <thead>
                  <tr>
                    {columns.map(([k, v]) => (
                      <th key={k}>{v}</th>
                    ))}
                    <th>Line Total</th>
                  </tr>
                </thead>
                <tbody>
                  {q.lines.map((l, i) => (
                    <tr key={i}>
                      {columns.map(([k, , max]) => (
                        <td
                          key={k}
                          style={{ textAlign: max ? "left" : "right" }}
                        >
                          {k === "price"
                            ? money(l.price)
                            : max
                              ? l[k]
                              : decimalText(l[k])}
                        </td>
                      ))}
                      <td style={{ textAlign: "right" }}>{money(amount(l))}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
            <footer className="bar">
              <span>{q.description}</span>
              {q.limsJobs && <span>LIMS · {q.limsJobs}</span>}
              {q.status === "ACCEPTED" && (
                <span>
                  Acceptance date ·{" "}
                  {q.acceptanceDate ? date(q.acceptanceDate) : "Not recorded"}{" "}
                  {q.confirmationReference &&
                    " · Customer confirmation / PO: " + q.confirmationReference}
                </span>
              )}
              {q.reason && <span>Decision · {q.reason}</span>}
              {mail && (
                <details className="w-full">
                  <summary className="cursor-pointer">
                    Local email preview · {mail.to} · {mail.attachment}
                  </summary>
                  <strong>{mail.subject}</strong>
                  <p className="whitespace-pre-line">{mail.body}</p>
                </details>
              )}
            </footer>
          </>
        )}
      </section>
      {dialog && choices.data && (
        <QuotationDialog
          {...dialog}
          choices={choices.data}
          departmentId={user.department.id}
          close={(r) => {
            open(undefined);
            if (r) void saved(r);
          }}
        />
      )}
      {decision && (
        <Decision
          {...decision}
          busy={change.isPending}
          error={change.error?.message}
          cancel={() => decide(undefined)}
          today={today}
          submit={(fields) => change.mutate({ ...decision, ...fields })}
        />
      )}
      {pdf && (
        <PdfPreview
          file={{ id: pdf.name, name: pdf.name, language: pdf.language }}
          source={pdf.source}
          direct={pdf.direct}
          close={() => preview(undefined)}
        />
      )}
    </>
  );
}
function Decision({
  q,
  action,
  busy,
  error,
  cancel,
  submit,
  today,
}: {
  q: Quote;
  action: Action;
  busy: boolean;
  error?: string;
  cancel: () => void;
  today: string;
  submit: (fields: DecisionFields) => void;
}) {
  const ref = useRef<HTMLDialogElement>(null);
  useEffect(() => {
    const el = ref.current!;
    el.showModal();
    return () => el.close();
  }, []);
  const [reason, set] = useState("");
  return (
    <dialog
      ref={ref}
      aria-labelledby="decision-title"
      className="register m-auto rounded-panel w-[min(460px,95vw)] backdrop:bg-black/25"
      onCancel={(e) => {
        e.preventDefault();
        if (!busy) cancel();
      }}
    >
      <form
        onSubmit={(e) => {
          e.preventDefault();
          const form = new FormData(e.currentTarget);
          const files = form
            .getAll("evidence")
            .filter(
              (file): file is File => file instanceof File && !!file.name,
            );
          if (!busy)
            submit({
              reason,
              files,
              ...(action === "accept"
                ? {
                    acceptanceDate: String(form.get("acceptanceDate")),
                    confirmationReference: String(
                      form.get("confirmationReference"),
                    ),
                  }
                : {}),
            });
        }}
      >
        <header className="bar">
          <h2 id="decision-title">
            {actions[action]} · {q.number}
          </h2>
        </header>
        <div className="p-3 grid gap-2">
          <p>
            {q.customerName} · Revision {q.revision} · {money(q.total)}{" "}
            {q.currency}
          </p>
          {action === "send" && (
            <>
              <strong>Local email preview · No email will be delivered</strong>
              <p>To · {q.email || "Missing customer email"}</p>
              <p>{q.emailPreview.subject}</p>
              <p className="whitespace-pre-line">{q.emailPreview.body}</p>
              <p>Attachment · {q.emailPreview.attachment}</p>
              <p>Confirm to save this preview and mark the revision Sent.</p>
            </>
          )}
          {action === "revise" && (
            <p>
              This creates a new draft. The current revision will remain
              available as read-only history.
            </p>
          )}
          {action === "accept" && (
            <>
              <label>
                Customer Acceptance Date
                <input
                  name="acceptanceDate"
                  required
                  type="date"
                  defaultValue={today}
                  min={q.issued}
                  max={today < q.validUntil ? today : q.validUntil}
                />
              </label>
              <label>
                Confirmation or Customer PO No. (optional)
                <input name="confirmationReference" maxLength={150} />
              </label>
            </>
          )}
          {(action === "accept" || action === "attach") && (
            <label>
              Supporting PDFs (internal{action === "accept" ? ", optional" : ""}
              )
              <input
                type="file"
                name="evidence"
                multiple
                required={action === "attach"}
                disabled={q.attachments.length >= 5}
                accept=".pdf,application/pdf"
              />
              <span className="text-support">
                {q.attachments.length} of 5 files attached · 5 MiB total per
                revision. Files are retained as evidence. Save email
                confirmations as PDF.
              </span>
            </label>
          )}
          {["accept", "reject", "cancel"].includes(action) && (
            <label>
              {action === "accept"
                ? "Acceptance reason or confirmation details"
                : "Reason"}
              <textarea
                required
                rows={3}
                maxLength={1000}
                value={reason}
                onChange={(e) => set(e.target.value)}
              />
            </label>
          )}
          {error && <p role="alert">{error}</p>}
        </div>
        <footer className="bar justify-end">
          <button type="button" disabled={busy} onClick={cancel}>
            Close
          </button>
          <button disabled={busy}>
            {action === "send"
              ? "Save Preview and Mark Sent"
              : action === "attach"
                ? "Attach PDF"
                : action === "accept"
                  ? "Register Acceptance"
                  : "Confirm"}
          </button>
        </footer>
      </form>
    </dialog>
  );
}
