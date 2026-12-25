import { Spinner } from "../../components/ui/Spinner";
import { workspaceCache, listCache } from "../../services/http";
import { decimalText } from "../../utils/decimal";
import { useEffect, useState } from "react";
import { Link, useSearchParams } from "react-router";
import { useQuery, useMutation, useQueryClient } from "@tanstack/react-query";
import {
  Plus,
  Copy,
  RefreshCw,
  Truck,
  Check,
  Ban,
  Printer,
  ExternalLink,
  Paperclip,
  PackageCheck,
} from "lucide-react";
import { useSession } from "../../app/providers/session";
import { useSettings } from "../../app/config/company";
import { encodePdf } from "../../utils/encodePdf";
import { PdfPreview } from "../purchase-orders/PdfPreview";
import "../registers/registers.css";
import { ShipmentDialog, type Editor } from "./ShipmentDialog";
import {
  openDialog,
  statuses,
  events,
  request,
  date,
  today,
  trackingLink,
  type Lookups,
  type Shipment,
  type Status,
} from "./model";
type Summary = Pick<
  Shipment,
  | "id"
  | "version"
  | "number"
  | "status"
  | "creator"
  | "company"
  | "contact"
  | "country"
  | "description"
  | "carrier"
  | "tracking"
  | "totalKg"
  | "shippingDate"
  | "expected"
  | "overdue"
> & { packageCount: number };
const actions = {
  tracking: "Update Tracking",
  ready: "Mark Ready",
  ship: "Register Shipment",
  deliver: "Confirm Delivery",
  cancel: "Cancel Shipment",
  attach: "Attach PDF",
};
type Action = keyof typeof actions;
type Task = { action: Action; row: Shipment };
export default function Shipments() {
  const { user } = useSession();
  if (!user.permissions.includes("shipments.manage"))
    return (
      <section className="register p-4">
        <h1>Shipments</h1>
        <p>Logistics access is required to manage shipments.</p>
      </section>
    );
  return <Workspace userId={user.id} />;
}
function Workspace({ userId }: { userId: number }) {
  const [params, navigate] = useSearchParams();
  const status =
    (Object.keys(statuses).find((k) => k === params.get("status")) as
      Status | undefined) ?? "DRAFT";
  const [search, setSearch] = useState(params.get("search") ?? "");
  const [term, setTerm] = useState(search);
  useEffect(() => {
    if (search === term) return;
    const timer = setTimeout(() => setTerm(search), 250);
    return () => clearTimeout(timer);
  }, [search, term]);
  const page = Math.max(
    1,
    Math.min(100000, Number.parseInt(params.get("page") ?? "1", 10) || 1),
  );
  function setPage(page: number) {
    navigate({ status, page: String(page) });
  }
  const [selected, select] = useState<number>();
  const fromOrder = Number(params.get("newFrom")) || undefined;
  const [editor, edit] = useState<(Editor & { target?: Summary }) | undefined>(
    fromOrder ? { fromOrder } : undefined,
  );
  const [task, decide] = useState<Task>();
  const [pdf, preview] = useState<{
    language: "en" | "nb";
    name: string;
    source: string;
  }>();
  const [notice, notify] = useState("");
  const client = useQueryClient();
  const key = ["shipments", userId];
  const profile = useSettings("company");
  const options = useQuery({
    queryKey: [...key, "lookups"],
    enabled: !!editor,
    queryFn: ({ signal }) => request<Lookups>("/lookups", undefined, signal),
  });
  const list = useQuery({
    queryKey: [...key, "list", status, term, page],
    queryFn: ({ signal }) =>
      request<{ rows: Summary[]; count: number }>(
        "?" + new URLSearchParams({ status, search: term, page: String(page) }),
        undefined,
        signal,
      ),
    ...listCache,
  });
  const rows = list.data?.rows ?? [];
  const summary =
    editor?.target ?? rows.find((s) => s.id === selected) ?? rows[0];
  const detail = useQuery({
    ...workspaceCache,
    queryKey: [...key, "detail", summary?.id, summary?.version],
    enabled: !!summary,
    queryFn: ({ signal }) =>
      request<Shipment>("/" + summary!.id, undefined, signal),
  });
  const row = detail.data;
  function openShipment(target: Summary) {
    if (!editReady) return;
    select(target.id);
    edit({ target });
  }
  const total = list.data?.count ?? 0;
  const refresh = () => client.invalidateQueries({ queryKey: key });
  function switchTo(value: Status) {
    navigate({ status: value });
    select(undefined);
    notify("");
  }
  async function saved(s?: Shipment) {
    edit(undefined);
    decide(undefined);
    if (!s) {
      if (fromOrder) navigate({ status }, { replace: true });
      return;
    }
    setSearch("");
    setTerm("");
    void client.invalidateQueries({ queryKey: ["orders", userId, "detail"] });
    navigate(
      { status: s.status, page: String(s.page ?? 1) },
      { replace: !!fromOrder },
    );
    select(s.id);
    notify(s.number + " · " + statuses[s.status]);

    await refresh();
  }
  const editReady = !editor && !!profile.data;
  const canPrint =
    row && ["READY", "SHIPPED", "DELIVERED"].includes(row.status);
  const editable = row && (row.status === "DRAFT" || row.status === "READY");
  const track = row && trackingLink(row);
  const error = profile.error ?? list.error ?? detail.error ?? options.error;
  function print(kind: "labels" | "packing-list") {
    if (row)
      preview({
        language: row.language,
        name: row.number + "_" + kind + ".pdf",
        source:
          "/api/v1/shipments/" + row.id + "/pdf/" + kind + "/" + row.version,
      });
  }
  return (
    <>
      <title>Shipments · Procura</title>
      <section className="register flex flex-1 flex-col min-w-0 max-w-full">
        <header
          className="bar [&_button]:px-1!"
          style={{ gap: 4, paddingInline: 8 }}
        >
          <button disabled={!editReady} onClick={() => edit({})}>
            <Plus size={15} />
            New Shipment
          </button>
          <button
            disabled={!row || !editReady}
            onClick={() => edit({ source: row, copy: true })}
          >
            <Copy size={15} />
            Copy to New
          </button>
          <button disabled={list.isFetching} onClick={() => void refresh()}>
            <RefreshCw size={15} />
            Refresh
          </button>
          <button
            disabled={row?.status !== "DRAFT"}
            onClick={() => decide({ row: row!, action: "ready" })}
          >
            <PackageCheck size={15} />
            Mark Ready
          </button>
          <button
            disabled={row?.status !== "READY"}
            onClick={() => decide({ row: row!, action: "ship" })}
          >
            <Truck size={15} />
            Register Shipment
          </button>
          <button
            disabled={row?.status !== "SHIPPED"}
            onClick={() => decide({ row: row!, action: "deliver" })}
          >
            <Check size={15} />
            Confirm Delivery
          </button>
          <button
            disabled={!editable}
            onClick={() => decide({ row: row!, action: "cancel" })}
          >
            <Ban size={15} />
            Cancel
          </button>
          <button disabled={!canPrint} onClick={() => print("labels")}>
            <Printer size={15} />
            Shipping Label
          </button>
          <button disabled={!canPrint} onClick={() => print("packing-list")}>
            <Printer size={15} />
            Packing List
          </button>
          <button
            disabled={!track || !canPrint}
            title={
              track
                ? "Open carrier website"
                : "Enter a tracking number and a supported carrier"
            }
            onClick={() =>
              track && window.open(track, "_blank", "noopener,noreferrer")
            }
          >
            <ExternalLink size={15} />
            Track Shipment
          </button>
        </header>
        <div className="bar">
          <h1>Shipments</h1>
          {(Object.keys(statuses) as Status[]).map((k) => (
            <button
              key={k}
              aria-pressed={status === k}
              className={
                status === k
                  ? "border-2! border-focus! bg-selected! font-semibold"
                  : ""
              }
              onClick={() => switchTo(k)}
            >
              {statuses[k]}
            </button>
          ))}
          <input
            className="ml-auto w-72 max-w-full"
            type="search"
            aria-label="Search shipments"
            placeholder="Shipment, recipient, sample, PO…"
            maxLength={150}
            value={search}
            onChange={(e) => {
              setSearch(e.target.value);
              if (page !== 1) setPage(1);
              select(undefined);
              notify("");
            }}
          />
        </div>
        {error && (
          <p className="p-2" role="alert">
            {error.message}
          </p>
        )}
        <div className="overflow-auto h-[34dvh] min-h-40">
          <table
            aria-label="Shipments"
            className="w-full border-separate border-spacing-0 [&_th]:px-1.5! [&_td]:px-1.5!"
          >
            <thead>
              <tr>
                {[
                  "Shipment No.",
                  "Company",
                  "Contact",
                  "Country",
                  "Contents",
                  "Carrier",
                  "Tracking No.",
                  "Packages",
                  "Weight",
                  "Created By",
                  "Shipping Date",
                  "Expected",
                  "Status",
                ].map((t) => (
                  <th key={t}>{t}</th>
                ))}
              </tr>
            </thead>
            <tbody>
              {rows.map((r) => (
                <tr
                  key={r.id}
                  aria-selected={r.id === summary?.id}
                  style={
                    r.id === summary?.id
                      ? { background: "var(--color-selected)" }
                      : undefined
                  }
                  onClick={() => select(r.id)}
                  onDoubleClick={() => openShipment(r)}
                >
                  <td>
                    <button
                      disabled={!editReady}
                      className="underline"
                      onClick={() => openShipment(r)}
                    >
                      {r.number}
                    </button>
                  </td>
                  <td>{r.company}</td>
                  <td>{r.contact}</td>
                  <td>{r.country}</td>
                  <td className="truncate max-w-48" title={r.description}>
                    {r.description}
                  </td>
                  <td>{r.carrier}</td>
                  <td className="truncate max-w-36" title={r.tracking}>
                    {r.tracking}
                  </td>
                  <td className="text-right!">{r.packageCount}</td>
                  <td className="text-right!">
                    {r.totalKg ? r.totalKg.replace(".", ",") + " kg" : "—"}
                  </td>
                  <td>{r.creator.username}</td>
                  <td>{date(r.shippingDate)}</td>
                  <td>
                    {date(r.expected)}
                    {r.overdue && " · Overdue"}
                  </td>
                  <td>{r.status === "DRAFT" ? "Draft" : statuses[r.status]}</td>
                </tr>
              ))}
            </tbody>
          </table>
          {list.isPending ? (
            <Spinner placement="table" label="Loading shipments" />
          ) : (
            !rows.length && (
              <p role="status" className="p-3">
                {search
                  ? "No matching shipments."
                  : "No shipments in this view."}
              </p>
            )
          )}
        </div>
        <div className="bar">
          <span role="status">
            {!editor && detail.isFetching && !row ? (
              <Spinner label="Loading shipment" />
            ) : (
              notice
            )}
          </span>
          <span className="ml-auto">
            Page {page} of {Math.max(1, Math.ceil(total / 25))}
          </span>
          <button disabled={page <= 1} onClick={() => setPage(page - 1)}>
            Previous
          </button>
          <button
            disabled={page * 25 >= total}
            onClick={() => setPage(page + 1)}
          >
            Next
          </button>
        </div>
        {row && (
          <>
            <div className="bar border-t border-line">
              <strong>
                {row.number} ·{" "}
                {row.company || row.contact || "Recipient pending"}
              </strong>
              <button
                disabled={!editReady}
                onClick={() => edit({ source: row })}
              >
                {editable ? "Edit Shipment" : "View Details"}
              </button>
              <button
                disabled={row.status === "CANCELLED" || row.files.length >= 5}
                onClick={() => decide({ row, action: "attach" })}
              >
                <Paperclip size={15} />
                Attach PDF
              </button>
              {row.status === "SHIPPED" && (
                <button onClick={() => decide({ row, action: "tracking" })}>
                  {row.tracking ? "Update Tracking" : "Add Tracking"}
                </button>
              )}
              <span className="wrap-anywhere">
                {row.lims && "LIMS · " + row.lims}{" "}
                {row.order &&
                  (["APPROVED", "RECEIVED"].includes(row.order.status) ? (
                    <Link
                      className="underline"
                      to={
                        "/purchase-orders?status=" +
                        row.order.status +
                        "&reference=" +
                        row.order.orderNumber
                      }
                    >
                      {row.order.orderNumber}
                    </Link>
                  ) : (
                    row.order.orderNumber
                  ))}{" "}
                · {row.purpose}
              </span>
              <span className="ml-auto">
                {row.overdue && "Overdue · "}
                {row.delivered
                  ? "Delivered " + date(row.delivered)
                  : row.expected
                    ? "Expected " + date(row.expected)
                    : ""}
              </span>
            </div>
            <div className="grid flex-1 lg:grid-cols-[minmax(0,1fr)_minmax(300px,27%)]">
              <div className="min-w-0 max-h-[32dvh] overflow-auto">
                <div className="overflow-auto max-h-[24dvh]">
                  <table className="w-full" aria-label="Packages">
                    <thead>
                      <tr>
                        {[
                          "Package",
                          "Description",
                          "Sample / Item ID",
                          "Qty",
                          "L × W × H (cm)",
                          "Weight",
                          "Reference",
                        ].map((t) => (
                          <th key={t}>{t}</th>
                        ))}
                      </tr>
                    </thead>
                    <tbody>
                      {row.packages.map((p, i) => (
                        <tr key={i}>
                          <td>{i + 1}</td>
                          <td>{p.description}</td>
                          <td>{p.sampleId}</td>
                          <td>{p.quantity}</td>
                          <td>
                            {[p.length, p.width, p.height]
                              .map((x) => (x ? decimalText(x) : "—"))
                              .join(" × ")}
                          </td>
                          <td>
                            {p.weight
                              ? decimalText(p.weight) + " " + p.unit
                              : "—"}
                          </td>
                          <td>{p.reference}</td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
                <div className="p-3 wrap-anywhere">
                  <strong>Deliver to</strong> ·{" "}
                  {[
                    row.contact,
                    row.company,
                    row.address,
                    row.postalCode,
                    row.city,
                    row.country,
                  ]
                    .filter(Boolean)
                    .join(", ")}
                  {row.handling && <p>Handling · {row.handling}</p>}
                  {row.reason && <p>Cancellation reason · {row.reason}</p>}
                </div>
              </div>
              <aside className="border-l border-line p-2 max-h-[32dvh] overflow-auto wrap-anywhere">
                {row.documents.length > 0 && (
                  <>
                    <h2>Generated Documents</h2>
                    {row.documents.map((d) => (
                      <div className="mb-2" key={d.kind + d.version}>
                        <button
                          type="button"
                          onClick={() =>
                            preview({
                              name: d.name,
                              language: d.language,
                              source:
                                "/api/v1/shipments/" +
                                row.id +
                                "/pdf/" +
                                d.kind +
                                "/" +
                                d.version,
                            })
                          }
                        >
                          {d.kind === "labels"
                            ? "Shipping labels"
                            : "Packing list"}{" "}
                          · v{d.version} · {d.language.toUpperCase()}
                        </button>
                        <p className="text-support">
                          {stamp(d.createdAt)} · {d.generatedBy.username}
                        </p>
                      </div>
                    ))}
                  </>
                )}
                <h2>Attachments</h2>
                {row.files.length ? (
                  row.files.map((f) => (
                    <p key={f.id}>
                      <a
                        className="underline"
                        href={"/api/v1/shipments/" + row.id + "/files/" + f.id}
                      >
                        {f.name}
                      </a>{" "}
                      · {Math.ceil(f.size / 1024)} KB · {f.uploadedBy.username}{" "}
                      · {stamp(f.createdAt)}
                    </p>
                  ))
                ) : (
                  <p>No attachments.</p>
                )}
                <details className="mt-3">
                  <summary className="cursor-pointer font-semibold">
                    View History · Shipment
                  </summary>
                  {row.history.map((h, i) => (
                    <p key={i}>
                      {stamp(h.createdAt)} · {h.actor?.username} ·{" "}
                      {events[h.action.slice(9)]}
                    </p>
                  ))}
                </details>
              </aside>
            </div>
          </>
        )}
      </section>
      {editor && (!options.data || (editor.target && !row)) && (
        <div className="bar">
          <span role="status">
            {options.error || detail.error ? (
              "Unable to load shipment."
            ) : (
              <Spinner label="Loading shipment" />
            )}
          </span>
          <button onClick={() => saved()}>Cancel</button>
        </div>
      )}
      {editor?.fromOrder &&
      options.data &&
      !options.data.orders.some((o) => o.id === editor.fromOrder) ? (
        <p role="alert">
          Order unavailable. Select an approved or received order.{" "}
          <button onClick={() => saved()}>Dismiss</button>
        </p>
      ) : (
        editor &&
        (!editor.target || row?.id === editor.target.id) &&
        options.data &&
        profile.data && (
          <ShipmentDialog
            fromOrder={editor.fromOrder}
            copy={editor.copy}
            source={editor.target ? row : editor.source}
            options={options.data}
            company={profile.data.value}
            close={saved}
          />
        )
      )}
      {task && <Decision {...task} close={saved} />}
      {pdf && (
        <PdfPreview
          file={{ id: pdf.name, name: pdf.name, language: pdf.language }}
          source={pdf.source}
          direct={false}
          close={() => {
            preview(undefined);
            void client.invalidateQueries({ queryKey: [...key, "detail"] });
          }}
        />
      )}
    </>
  );
}
function stamp(value: string) {
  return new Date(value).toLocaleString("nb-NO", {
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
    hour: "2-digit",
    minute: "2-digit",
    timeZone: "Europe/Oslo",
  });
}
function Decision({
  row,
  action,
  close,
}: Task & { close: (s?: Shipment) => void }) {
  const change = useMutation({
    mutationFn: async (form: FormData) => {
      const fields = Object.fromEntries(form);
      const files = form
        .getAll("files")
        .filter((f): f is File => f instanceof File);
      delete fields.files;
      if (
        files.length + row.files.length > 5 ||
        [...files, ...row.files].reduce((sum, f) => sum + f.size, 0) > 5242880
      )
        throw Error("Maximum five PDFs totalling 5 MiB.");
      return request<Shipment>("/" + row.id + "/action", {
        action,
        version: row.version,
        ...fields,
        uploads: files.length
          ? await Promise.all(files.map(encodePdf))
          : undefined,
      });
    },
    onSuccess: close,
  });
  return (
    <dialog
      ref={openDialog}
      aria-labelledby="ship-action"
      onCancel={(e) => {
        e.preventDefault();
        if (!change.isPending) close();
      }}
      className="register supplier-dialog"
      style={{ width: "min(480px,95vw)" }}
    >
      <form
        onSubmit={(e) => {
          e.preventDefault();
          if (!change.isPending) change.mutate(new FormData(e.currentTarget));
        }}
      >
        <header className="bar">
          <h2 id="ship-action">
            {actions[action]} · {row.number}
          </h2>
        </header>
        <div className="grid gap-3 p-3 wrap-anywhere">
          <p>
            {[
              row.company,
              row.contact,
              row.address,
              row.postalCode,
              row.city,
              row.country,
            ]
              .filter(Boolean)
              .join(", ")}{" "}
            · {row.packages.length} package(s)
          </p>
          {action === "ready" && (
            <p>
              Check the address, package contents and handling instructions
              before sharing this shipment with Logistics.
            </p>
          )}
          {action === "ship" && (
            <>
              <p>
                Record physical dispatch by {row.carrier}. This does not book a
                carrier.
              </p>
              <label>
                Shipping Date
                <input
                  required
                  name="shippingDate"
                  type="date"
                  max={today()}
                  defaultValue={row.shippingDate || today()}
                />
              </label>
              <label>
                Tracking Number
                <input
                  name="tracking"
                  maxLength={150}
                  defaultValue={row.tracking}
                />
              </label>
            </>
          )}
          {action === "tracking" && (
            <label>
              Tracking Number
              <input
                required
                name="tracking"
                maxLength={150}
                defaultValue={row.tracking}
              />
            </label>
          )}
          {action === "deliver" && (
            <label>
              Delivery Date
              <input
                required
                type="date"
                name="delivered"
                min={row.shippingDate}
                max={today()}
                defaultValue={today()}
              />
            </label>
          )}
          {action === "cancel" && (
            <label>
              Cancellation Reason
              <textarea name="reason" required maxLength={1000} />
            </label>
          )}
          {action === "attach" && (
            <label>
              Internal PDFs · five files, 5 MiB total
              <input
                name="files"
                type="file"
                accept=".pdf,application/pdf"
                multiple
                required
              />
            </label>
          )}
          {change.error && <p role="alert">{change.error.message}</p>}
        </div>
        <footer className="bar justify-end">
          <button disabled={change.isPending}>Confirm</button>
          <button
            type="button"
            disabled={change.isPending}
            onClick={() => close()}
          >
            Close
          </button>
        </footer>
      </form>
    </dialog>
  );
}
