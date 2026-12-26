import { lineSummary } from "../../utils/registration";
import { Spinner } from "../../components/ui/Spinner";
import { Link } from "react-router";
import { DecimalInput } from "../../components/ui/DecimalInput";
import {
  confirmAction,
  confirmDiscard,
} from "../../components/ui/confirmAction";
import { FieldHint } from "../../components/ui/FieldHint";
import { DocumentLanguage } from "../../components/ui/DocumentLanguage";
import { QuotationRecords } from "./QuotationRecords";
import { useEffect, useRef, useState } from "react";
import { useSession } from "../../app/providers/session";
import { statusName, type Status } from "../purchase-orders/orders";
import { useMutation, useQuery } from "@tanstack/react-query";
import { Plus, Trash2 } from "lucide-react";
import { currencies } from "../registers/exchangeRates";
import {
  amount,
  blank,
  columns,
  initial,
  defaultExpiry,
  money,
  request,
  type Choices,
  type Draft,
  type Line,
  type Quote,
} from "./model";
function LinkedOrders({ id }: { id: number }) {
  const { user } = useSession();
  const orders = useQuery({
    queryKey: ["quotations", user.id, "purchase-orders", id],
    queryFn: ({ signal }) =>
      request<
        {
          orderNumber: string;
          status: Status;
          supplier?: string;
          currency?: string;
          net?: string;
        }[]
      >("/" + id + "/purchase-orders", undefined, signal),
    gcTime: 0,
  });
  return (
    <section className="mt-3 text-table" aria-label="Linked purchase orders">
      <h2 className="font-semibold">Linked purchase orders (internal)</h2>
      {orders.isPending ? (
        <Spinner placement="center" label="Loading orders" />
      ) : orders.isError ? (
        <p role="alert">Unable to load linked orders.</p>
      ) : orders.data.length === 0 ? (
        <p>No visible orders for this revision.</p>
      ) : (
        <>
          <ul>
            {orders.data.map((o) => (
              <li key={o.orderNumber}>
                {o.net !== undefined ? (
                  <Link
                    className="underline"
                    to={
                      "/purchase-orders?status=" +
                      o.status +
                      "&reference=" +
                      o.orderNumber +
                      (o.status === "DRAFT" ? "&allDrafts=1" : "")
                    }
                  >
                    {o.orderNumber}
                  </Link>
                ) : (
                  o.orderNumber
                )}{" "}
                · {statusName(o.status)}
                {o.net !== undefined && (
                  <>
                    {" "}
                    · {o.supplier || "No supplier"} · {money(o.net)}{" "}
                    {o.currency} excl. VAT
                  </>
                )}
              </li>
            ))}
          </ul>
          {orders.data.some((o) => o.net === undefined) && (
            <p className="text-support">
              Supplier and cost require purchase order access.
            </p>
          )}
        </>
      )}
    </section>
  );
}
const hints: Partial<Record<keyof Draft, string>> = {
  reference: "Use the customer’s enquiry or project number.",
  validUntil: "Last day the customer can accept this offer.",
  turnaround:
    "Include the starting point, e.g. 5 working days from sample receipt.",
  terms: "For example, payment within 30 days of the invoice date.",
  description: "Describe the work, deliverables and any exclusions.",
  comments: "Record pricing decisions or follow-up tasks here.",
};
export function QuotationDialog({
  choices,
  source,
  copy,
  departmentId,
  close,
}: {
  choices: Choices;
  source?: Quote;
  copy: boolean;
  departmentId: number;
  close: (q?: Quote) => void;
}) {
  const ref = useRef<HTMLDialogElement>(null);
  const [data, set] = useState(() =>
    initial(choices.today, departmentId, source, copy),
  );
  const [dirty, mark] = useState(copy);
  const edit = copy ? undefined : source;
  const locked = !!edit && (!edit.current || edit.status !== "DRAFT");
  const jobsOnly = !!edit?.current && edit.status === "ACCEPTED";
  const customExpiry = useRef(!!edit);
  const summary = lineSummary(
    data.lines.map((l) => l.description.trim() || l.analysis),
  );
  const customer = choices.customers.find((c) => c.id === data.customerId);
  const save = useMutation({
    mutationFn: () =>
      jobsOnly
        ? request<Quote>("/" + edit.id + "/jobs", {
            version: edit.version,
            limsJobs: data.limsJobs,
          })
        : edit
          ? request<Quote>("/" + edit.id + "/save", {
              ...data,
              version: edit.version,
            })
          : request<Quote>("", data),
    onSuccess: (q) => close(q),
  });
  useEffect(() => {
    const el = ref.current!;
    el.showModal();
    return () => el.close();
  }, []);
  function update(patch: Partial<Draft>) {
    mark(true);
    set({ ...data, ...patch });
  }
  async function confirmCurrency(next: string) {
    return (
      next === data.currency ||
      !data.lines.some((line) => Number(line.price) > 0) ||
      confirmAction(
        "Change currency?",
        "Change currency from " +
          data.currency +
          " to " +
          next +
          "? Unit prices will keep their numeric values without conversion. Review every price before issuing.",
        "Change Currency",
      )
    );
  }
  async function dismiss() {
    if (!save.isPending && (!dirty || (await confirmDiscard("quotation"))))
      close();
  }
  function change(i: number, k: keyof Line, value: string) {
    update({
      lines: data.lines.map((l, j) => (i === j ? { ...l, [k]: value } : l)),
    });
  }
  function field(
    key: Exclude<keyof Draft, "lines" | "customerId" | "departmentId">,
    label: string,
    max = 150,
    type = "text",
  ) {
    const hint = hints[key];
    const hintId = hint ? "qt-hint-" + key : undefined;
    return (
      <label className="content-start">
        {label}
        <input
          aria-describedby={hintId}
          name={key}
          type={type}
          required={type === "date"}
          maxLength={max}
          value={data[key]}
          onChange={(e) => {
            const value = e.target.value;
            if (key === "validUntil") customExpiry.current = true;
            if (key === "issued" && !customExpiry.current && value)
              update({ issued: value, validUntil: defaultExpiry(value) });
            else update({ [key]: value });
          }}
        />
        {hint && hintId && <FieldHint id={hintId}>{hint}</FieldHint>}
      </label>
    );
  }
  return (
    <dialog
      className="register supplier-dialog"
      style={{ width: "min(1540px,96vw)" }}
      ref={ref}
      aria-labelledby="qt-title"
      onCancel={(e) => {
        e.preventDefault();
        dismiss();
      }}
      onKeyDown={(e) => {
        if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === "s") {
          e.preventDefault();
          if ((!locked || (jobsOnly && dirty)) && !save.isPending)
            ref.current?.querySelector("form")?.requestSubmit();
        }
      }}
    >
      <form
        className="flex flex-col max-h-[94dvh]"
        onSubmit={(e) => {
          e.preventDefault();
          if ((!locked || (jobsOnly && dirty)) && !save.isPending)
            save.mutate();
        }}
      >
        <header className="bar">
          <h1 id="qt-title">
            {edit
              ? (locked ? "View " : "Edit ") +
                edit.number +
                " · Revision " +
                edit.revision
              : "New Quotation"}
          </h1>
          {copy &&
            "Copied from " + source?.number + " · Review dates and prices"}
        </header>
        <div className="overflow-auto p-3">
          <fieldset
            disabled={locked || save.isPending}
            className="min-w-0 grid gap-3"
          >
            <div className="grid gap-x-3 gap-y-2 md:grid-cols-3">
              <div className="grid min-w-0 items-start gap-2 md:row-span-5 md:grid-rows-subgrid">
                <h2>Customer</h2>
                <label>
                  Customer *
                  <select
                    required
                    value={data.customerId || ""}
                    onChange={async (e) => {
                      const c = choices.customers.find(
                        (x) => x.id === Number(e.target.value),
                      );
                      if (!(await confirmCurrency(c?.currency ?? "NOK")))
                        return;
                      update({
                        customerId: c?.id ?? 0,
                        contact: c?.contacts[0]?.name ?? "",
                        email: c?.contacts[0]?.email || c?.email || "",
                        address: c
                          ? [c.address, c.postalCode + " " + c.city, c.country]
                              .filter((s) => s.trim())
                              .join(", ")
                          : "",
                        currency: c?.currency ?? "NOK",
                        terms: c?.paymentTerms ?? "",
                        reference: "",
                        limsJobs: "",
                      });
                    }}
                  >
                    <option value="">Select customer</option>
                    {source && !customer && data.customerId > 0 && (
                      <option value={data.customerId}>
                        {source.customerName} (inactive)
                      </option>
                    )}
                    {choices.customers.map((c) => (
                      <option key={c.id} value={c.id}>
                        {c.number} ·{" "}
                        {locked && c.id === source?.customerId
                          ? source.customerName
                          : c.name}
                      </option>
                    ))}
                  </select>
                </label>
                <label>
                  Contact Person
                  <input
                    list="qt-contacts"
                    value={data.contact}
                    maxLength={150}
                    onChange={(e) => {
                      const name = e.target.value;
                      const contact = customer?.contacts.find(
                        (c) => c.name === name,
                      );
                      update({
                        contact: name,
                        email: contact
                          ? contact.email || customer?.email || ""
                          : data.email,
                      });
                    }}
                  />
                  <datalist id="qt-contacts">
                    {customer?.contacts.map((c, i) => (
                      <option key={i} value={c.name} />
                    ))}
                  </datalist>
                </label>
                {field("email", "Email", 254, "email")}
                {field("address", "Address", 500)}
              </div>
              <div className="grid min-w-0 items-start gap-2 md:row-span-5 md:grid-rows-subgrid">
                <h2>Quotation Details</h2>
                <label>
                  Department *
                  <select
                    required
                    value={data.departmentId || ""}
                    onChange={(e) =>
                      update({ departmentId: Number(e.target.value) })
                    }
                  >
                    <option value="">Select department</option>
                    {choices.departments.map((d) => (
                      <option value={d.id} key={d.id}>
                        {d.name}
                      </option>
                    ))}
                    {source &&
                      !choices.departments.some(
                        (d) => d.id === source.departmentId,
                      ) && (
                        <option value={source.departmentId}>
                          {source.department.name} (inactive)
                        </option>
                      )}
                  </select>
                </label>
                {field("issued", "Quotation Date", 10, "date")}
                {field("validUntil", "Valid Until", 10, "date")}
                {field("reference", "Customer Reference")}
              </div>
              <div className="grid min-w-0 items-start gap-2 md:row-span-5 md:grid-rows-subgrid">
                <h2>Terms and Language</h2>
                {field("turnaround", "Turnaround Time", 120)}
                {field("terms", "Payment Terms", 120)}
                <DocumentLanguage
                  value={data.language}
                  change={(language) => update({ language })}
                />
                <label>
                  Currency
                  <select
                    value={data.currency}
                    onChange={async (e) => {
                      const currency = e.target.value;
                      if (await confirmCurrency(currency)) update({ currency });
                    }}
                  >
                    {Object.keys(currencies).map((c) => (
                      <option key={c}>{c}</option>
                    ))}
                  </select>
                </label>
              </div>
            </div>
            <label>
              Description (visible to customer, required to send)
              <textarea
                aria-describedby="qt-hint-description"
                name="description"
                rows={2}
                maxLength={4000}
                value={data.description}
                onChange={(e) => update({ description: e.target.value })}
              />
              <FieldHint id="qt-hint-description">
                {hints.description!}
              </FieldHint>
            </label>
            <div className="bar">
              <strong>Quotation Lines</strong>
              {!locked && (
                <button
                  type="button"
                  disabled={data.lines.length >= 100}
                  onClick={() => update({ lines: [...data.lines, blank()] })}
                >
                  <Plus size={15} />
                  Add Line
                </button>
              )}
              {!locked && (
                <>
                  <button
                    type="button"
                    disabled={!data.lines.length || data.lines.length >= 100}
                    onClick={() =>
                      update({
                        lines: [
                          ...data.lines,
                          { ...data.lines[data.lines.length - 1]! },
                        ],
                      })
                    }
                  >
                    Duplicate Last Line
                  </button>
                  <button
                    type="button"
                    disabled={!!data.description.trim() || !summary}
                    onClick={() => update({ description: summary })}
                  >
                    Use lines as description
                  </button>
                </>
              )}
              <strong className="ml-auto">
                Total excl. VAT ·{" "}
                {money(
                  data.lines.reduce(
                    (sum, l) => sum.plus(amount(l)),
                    amount(blank()),
                  ),
                )}{" "}
                {data.currency}
              </strong>
            </div>
            <div className="overflow-auto min-w-0">
              <table className="w-full">
                <thead>
                  <tr>
                    {columns.map(([k, label]) => (
                      <th key={k}>{label}</th>
                    ))}
                    <th>Line Total</th>
                    {!locked && <th>Remove</th>}
                  </tr>
                </thead>
                <tbody>
                  {data.lines.map((l, i) => (
                    <tr key={i}>
                      {columns.map(([k, label, max]) => (
                        <td key={k} style={{ padding: 2 }}>
                          {max ? (
                            <input
                              className="w-full"
                              style={{
                                minWidth:
                                  k === "description" || k === "analysis"
                                    ? 158
                                    : 96,
                              }}
                              aria-label={label + " " + (i + 1)}
                              maxLength={max}
                              required={
                                k === "unit" ||
                                (k === "description" && !l.analysis.trim())
                              }
                              value={l[k]}
                              onChange={(e) => change(i, k, e.target.value)}
                            />
                          ) : (
                            <DecimalInput
                              className="w-full min-w-24! text-right"
                              aria-label={label + " " + (i + 1)}
                              required
                              min={k === "quantity" ? 1 : 0}
                              places={k === "quantity" ? 0 : 2}
                              max={
                                k === "discount"
                                  ? 100
                                  : k === "quantity"
                                    ? 999999999
                                    : 9999999999.99
                              }
                              value={l[k]}
                              onValue={(v) => change(i, k, v)}
                            />
                          )}
                        </td>
                      ))}
                      <td style={{ textAlign: "right" }}>{money(amount(l))}</td>
                      {!locked && (
                        <td>
                          <button
                            type="button"
                            aria-label={"Delete line " + (i + 1)}
                            onClick={() =>
                              update({
                                lines: data.lines.filter((_, j) => i !== j),
                              })
                            }
                          >
                            <Trash2 size={15} />
                          </button>
                        </td>
                      )}
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </fieldset>
          {edit && <QuotationRecords quote={edit} />}
          {edit?.status === "ACCEPTED" && <LinkedOrders id={edit.id} />}
          <details
            className="mt-3"
            open={
              jobsOnly || !!(!copy && (source?.comments || source?.limsJobs))
            }
          >
            <summary className="cursor-pointer font-medium">
              Internal comments and LIMS job numbers
            </summary>
            <div className="mt-2 grid sm:grid-cols-2 gap-3">
              <label>
                Internal Comments (staff only)
                <textarea
                  aria-describedby="qt-hint-comments"
                  name="comments"
                  rows={2}
                  maxLength={4000}
                  value={data.comments}
                  disabled={locked || save.isPending}
                  onChange={(e) => update({ comments: e.target.value })}
                />
                <FieldHint id="qt-hint-comments">{hints.comments!}</FieldHint>
              </label>
              <label>
                LIMS Job Numbers (internal, optional)
                <input
                  name="limsJobs"
                  aria-describedby="job-help"
                  maxLength={8200}
                  disabled={(locked && !jobsOnly) || save.isPending}
                  value={data.limsJobs}
                  onChange={(e) => update({ limsJobs: e.target.value })}
                  placeholder="2026-07956, 2026-07957"
                />
                <span id="job-help" className="text-support text-secondary">
                  Separate job numbers with commas. They stay off the customer
                  PDF and email.
                </span>
              </label>
            </div>
          </details>
        </div>
        <footer className="bar justify-end">
          {save.error && <span role="alert">{save.error.message}</span>}
          {jobsOnly && (
            <button disabled={save.isPending || !dirty}>
              Save LIMS Numbers
            </button>
          )}
          {!locked && <button disabled={save.isPending}>Save Draft</button>}
          <button type="button" disabled={save.isPending} onClick={dismiss}>
            Close
          </button>
        </footer>
      </form>
    </dialog>
  );
}
