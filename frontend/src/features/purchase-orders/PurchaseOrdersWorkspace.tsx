import { Spinner } from "../../components/ui/Spinner";
import { workspaceCache } from "../../services/http";
import { EmailPreview } from "./EmailPreview";
import { confirmDisclosure } from "./supplierReview";
import { PdfPreview } from "./PdfPreview";
import { useSettings } from "../../app/config/company";
import { History } from "./History";

import {
  eligible,
  itemActions,
  permitted,
  type Request,
  type Action,
} from "./workflow";
import { PurchaseOrderDialog } from "./PurchaseOrderDialog";
import { newDraft } from "./drafts";
import { useQuery, useMutation, useQueryClient } from "@tanstack/react-query";
import { useSession } from "../../app/providers/session";
import { useOrdersTable, usePreference } from "./useOrdersTable";
import {
  lazy,
  Suspense,
  useEffect,
  useSyncExternalStore,
  useState,
  type ReactNode,
} from "react";
import { useNavigate, useSearchParams } from "react-router";
import { Group, Panel, Separator, type Layout } from "react-resizable-panels";
import { statuses, receiving, type Order, type OrderPdf } from "./orders";
import * as service from "./api";
import { Filters } from "./Filters";
import { DataTable, Pagination, Lines } from "./tables";
import { Summary, Attachments } from "./Details";
import { Toolbar } from "./Toolbar";
import "./workspace.css";

const WorkflowDialog = lazy(() => import("./WorkflowDialog"));
const narrow = window.matchMedia("(max-width: 640px)");
function watchWidth(update: () => void) {
  narrow.addEventListener("change", update);
  return () => narrow.removeEventListener("change", update);
}
function Split({
  id,
  first,
  second,
  vertical = false,
}: {
  id: string;
  first: ReactNode;
  second: ReactNode;
  vertical?: boolean;
}) {
  const stacked = useSyncExternalStore(watchWidth, () => narrow.matches);
  const [layout, save] = usePreference<Layout | undefined>(id, undefined);
  if (stacked && !vertical && second)
    return (
      <div className="grid h-full grid-rows-2 divide-y divide-strong">
        <section className="pane">{first}</section>
        <section className="pane">{second}</section>
      </div>
    );
  if (!second) return <section className="pane">{first}</section>;
  return (
    <Group
      orientation={vertical ? "vertical" : "horizontal"}
      defaultLayout={layout}
      onLayoutChanged={save}
    >
      <Panel
        id={id + "-a"}
        defaultSize={vertical ? "55%" : "77%"}
        minSize="25%"
      >
        <section className="pane">{first}</section>
      </Panel>
      <Separator className={vertical ? "h-1" : "w-1"} />
      <Panel id={id + "-b"} minSize="16%">
        <section className="pane">{second}</section>
      </Panel>
    </Group>
  );
}

export function PurchaseOrdersWorkspace() {
  const [params, setParams] = useSearchParams();
  const navigate = useNavigate();
  const status =
    statuses.find(([s]) => s === params.get("status"))?.[0] ?? "DRAFT";
  const { user: actor } = useSession();
  const client = useQueryClient();
  const readAll = actor.permissions.includes("orders.read.all");
  const personalDrafts =
    readAll && status === "DRAFT" && !params.has("allDrafts");
  const { table, listing, focus } = useOrdersTable(
    params,
    status,
    actor.id,
    personalDrafts,
  );
  const options = useQuery({
    queryKey: ["orders", actor.id, "lookups"],
    queryFn: ({ signal }) => service.lookups(signal),
  });
  const documents = useSettings("documents");
  const canCreate =
    !!documents.data &&
    !!options.data &&
    actor.permissions.includes("orders.create");
  const [selection, select] = useState("");
  const [details, show] = usePreference("details", true);
  const [version, reset] = useState(0);
  const [info, setInfo] = useState("");
  const [dialog, setDialog] = useState<{
    initial: Order;
    source?: Order;
    requestId: string;
  }>();
  const [task, setTask] = useState<{ order: Order; action: Action }>();
  const [lineSelection, setLineSelection] = useState<{
    scope: string;
    rows: Record<string, boolean>;
  }>();
  const [preview, showPdf] = useState<{
    orderId: number;
    file: OrderPdf;
    direct: boolean;
  }>();
  const [direct, setDirect] = useState<boolean>();
  const generation = useMutation({
    mutationFn: ({ target }: { target: Order; print: boolean }) =>
      service.generatePdf(target),
    onSuccess: (file, { target, print }) => {
      showPdf({ orderId: target.id, file, direct: print });
      void client.invalidateQueries({
        queryKey: ["orders", actor.id, "detail", target.id],
      });
    },
  });
  const [notice, setNotice] = useState("");
  function refresh(includeLookups = true) {
    void client.invalidateQueries({
      queryKey: ["orders", actor.id],
      predicate: (query) => includeLookups || query.queryKey[2] !== "lookups",
    });
  }
  function update(saved: Order) {
    setLineSelection(undefined);
    select(saved.reference);
    const next = new URLSearchParams(params);
    next.set("status", saved.status);
    change(next);
    focus(saved.id);
    refresh(false);
    void client.invalidateQueries({
      queryKey: ["shipments", actor.id, "lookups"],
    });
    setNotice(
      saved.reference +
        " · " +
        (saved.status === "DRAFT" && saved.creator !== actor.username
          ? "Draft for " + saved.creator
          : statuses.find(([key]) => key === saved.status)?.[1]),
    );
  }
  const action = useMutation({
    mutationFn: ({ order, request }: { order: Order; request: Request }) =>
      service.act(order, request),
    onSuccess: update,
  });
  const save = useMutation({
    mutationFn: ({ order, submit }: { order: Order; submit: boolean }) =>
      service.save(
        order,
        submit,
        options.data!,
        dialog!.requestId,
        dialog!.source,
      ),
    onSuccess: update,
  });
  useEffect(() => {
    if (params.get("status") !== status) {
      const next = new URLSearchParams(params);
      next.set("status", status);
      setParams(next, { replace: true });
    }
  }, [params, status, setParams]);
  const rows = table.getRowModel().rows;
  const row = (rows.find((r) => r.id === selection) ?? rows[0])?.original;
  function detailsQuery(o?: Order) {
    return {
      ...workspaceCache,
      queryKey: ["orders", actor.id, "detail", o?.id, o?.version],
      queryFn: ({ signal }: { signal: AbortSignal }) =>
        service.detail(o!.id, signal),
    };
  }
  const detail = useQuery({ ...detailsQuery(row), enabled: !!row });
  const order = detail.data;
  const opening = useMutation({
    mutationFn: (o: Order) => client.fetchQuery(detailsQuery(o)),
  });
  const error =
    listing.error ??
    documents.error ??
    options.error ??
    detail.error ??
    opening.error;
  const scope = JSON.stringify([actor, order?.reference, order?.modified]);
  if (lineSelection && lineSelection.scope !== scope)
    setLineSelection(undefined);
  const checkedLines = lineSelection?.scope === scope ? lineSelection.rows : {};
  const selectedItems = Object.keys(checkedLines).filter(
    (id) => checkedLines[id],
  );
  function open(id: string) {
    const target = rows.find((r) => r.id === id)?.original;
    if (!target || !options.data) return;
    select(id);
    opening.mutate(target, {
      onSuccess: (initial) =>
        setDialog({ initial, requestId: crypto.randomUUID() }),
    });
  }
  function change(next: URLSearchParams, replace = false) {
    table.setPageIndex(0);
    setParams(next, { replace });
  }
  function resetLayout() {
    table.resetColumnSizing(true);
    table.resetColumnVisibility(true);
    table.resetSorting();
    table.resetPagination();
    try {
      for (const id of ["upper", "lower", "vertical"])
        localStorage.removeItem("procura." + id);
    } catch {
      /* Preferences are session-only if storage is blocked. */
    }
    show(true);
    reset((v) => v + 1);
  }
  function handler(action: Action) {
    const itemAction = itemActions.find((a) => a === action);
    if (
      itemAction &&
      selectedItems.length &&
      !order?.lines.some(
        (l) =>
          selectedItems.includes(l.internal) &&
          eligible(order, actor, l, itemAction),
      )
    )
      return undefined;
    return order && !order.readOnly && permitted(order, actor, action)
      ? () => setTask({ order, action })
      : undefined;
  }
  const lineActions: Record<string, (() => void) | undefined> =
    Object.fromEntries(receiving.map((action) => [action, handler(action)]));
  function generate(print: boolean) {
    if (
      !order ||
      generation.isPending ||
      !["APPROVED", "RECEIVED"].includes(order.status)
    )
      return;
    if (order.readOnly) {
      const file = order.pdfs?.[0];
      return file
        ? async () => {
            if (await confirmDisclosure(order))
              showPdf({ orderId: order.id, file, direct: print });
          }
        : undefined;
    }
    return async () => {
      if (await confirmDisclosure(order))
        generation.mutate({ target: order, print });
    };
  }
  const [email, setEmail] = useState<Order>();
  const directPrint = direct ?? order?.direct ?? false;
  const actions: Record<string, (() => void) | undefined> = {
    "Preview Email":
      order &&
      !order.readOnly &&
      ["APPROVED", "RECEIVED"].includes(order.status) &&
      (order.creator === actor.username ||
        actor.permissions.includes("orders.manage"))
        ? async () => {
            if (await confirmDisclosure(order)) setEmail(order);
          }
        : undefined,
    Print: generate(directPrint),
    "Print Purchase Order": generate(true),
    "Preview PDF": generate(false),
    "Submit for Approval": handler("Submit for Approval"),
    Approve: handler("Approve"),
    "Return for Correction": handler("Return for Correction"),
    Cancel: handler("Cancel Order"),
    "Cancel Order": handler("Cancel Order"),
    Reactivate: handler("Reactivate"),
    ...lineActions,
    Close: () => navigate("/"),
    "New Order": canCreate
      ? () =>
          setDialog({
            initial: {
              ...newDraft(undefined, actor.username),
              english: documents.data?.value.language === "en",
              department: actor.department.name,
            },
            requestId: crypto.randomUUID(),
          })
      : undefined,
    "Copy to New":
      canCreate && order && !order.readOnly
        ? () =>
            setDialog({
              initial: {
                ...newDraft(order, actor.username),
                centre: options.data?.departments.some(
                  (d) =>
                    d.name === order.department &&
                    d.costCentres.some((c) => c.code === order.centre),
                )
                  ? order.centre
                  : "",
                department: options.data?.departments.some(
                  (d) => d.name === order.department,
                )
                  ? order.department
                  : "",
              },
              source: order,
              requestId: crypto.randomUUID(),
            })
        : undefined,
    Refresh: () => refresh(),
    "Open Order": order ? () => open(order.reference) : undefined,
    "Show Details": details ? undefined : () => show(true),
    "Hide Details": details ? () => show(false) : undefined,
    "Reset Table Layout": resetLayout,
    "Select Columns": () => setInfo("Select Columns"),
    "User Manual": () => navigate("/help?topic=purchase-orders"),
    "Keyboard Shortcuts": () => setInfo("Keyboard Shortcuts"),
    About: () => setInfo("About"),
  };
  return (
    <div className="po">
      <title>Purchase Orders · Procura</title>
      <Toolbar actions={actions} />
      {email && (
        <EmailPreview
          order={email}
          close={() => {
            void client.invalidateQueries({
              queryKey: ["orders", actor.id, "detail", email.id],
            });
            setEmail(undefined);
          }}
        />
      )}
      {preview && <PdfPreview {...preview} close={() => showPdf(undefined)} />}
      {generation.error && (
        <div className="flex items-center gap-2 px-2" role="alert">
          {generation.error.message}
          <button
            onClick={() => {
              generation.reset();
              refresh();
            }}
          >
            Refresh
          </button>
        </div>
      )}
      {task && (
        <Suspense fallback={<Spinner label="Loading action" />}>
          <WorkflowDialog
            {...task}
            initialItems={selectedItems}
            actor={actor}
            close={() => setTask(undefined)}
            apply={async (request) => {
              await action.mutateAsync({ order: task.order, request });
              setTask(undefined);
            }}
          />
        </Suspense>
      )}
      {error && (
        <p role="alert">
          {error.message}{" "}
          <button
            onClick={() => {
              opening.reset();
              refresh();
            }}
          >
            Refresh
          </button>
        </p>
      )}
      {dialog && options.data && (
        <PurchaseOrderDialog
          initial={dialog.initial}
          copy={!!dialog.source}
          options={options.data}
          save={(order, submit) => save.mutateAsync({ order, submit })}
          close={() => setDialog(undefined)}
        />
      )}
      {info && (
        <div className="flex flex-wrap items-center gap-3 border-b border-line p-2">
          <strong>{info}</strong>
          {info === "Select Columns"
            ? table.getAllLeafColumns().map((c) => (
                <label key={c.id}>
                  <input
                    type="checkbox"
                    checked={c.getIsVisible()}
                    disabled={c.id === "reference"}
                    onChange={c.getToggleVisibilityHandler()}
                  />{" "}
                  {String(c.columnDef.header)}
                </label>
              ))
            : info === "About"
              ? "Procura · Purchase Orders"
              : "Use ↑ and ↓ to select rows, Enter to open the order, and Ctrl+C or ⌘C to copy selected text."}
          <button onClick={() => setInfo("")}>Close</button>
        </div>
      )}
      <div className="statusbar">
        <h1>PURCHASE ORDERS</h1>
        {statuses.map(([key, label]) => (
          <button
            key={key}
            data-status={key}
            aria-pressed={key === status}
            onClick={() => {
              setNotice("");
              const next = new URLSearchParams(params);
              next.set("status", key);
              change(next);
            }}
          >
            {label}
          </button>
        ))}
        <span role="status">
          {generation.isPending ? (
            <Spinner label="Preparing PDF" />
          ) : opening.isPending || detail.isFetching ? (
            <Spinner label="Loading" />
          ) : (
            notice || (order?.readOnly ? "Read-only" : "")
          )}
        </span>
      </div>
      <Filters
        readAll={readAll}
        direct={directPrint}
        setDirect={setDirect}
        orders={options.data?.suppliers ?? []}
        params={params}
        refresh={() => refresh()}
        apply={(form) => {
          const next = new URLSearchParams({ status });
          for (const [key, value] of form)
            if (value) next.set(key, String(value));
          change(next, true);
        }}
      />
      <div className="min-h-96 flex-1">
        <Split
          key={version}
          id="vertical"
          vertical
          first={
            <Split
              id="upper"
              first={
                <>
                  <DataTable
                    loading={listing.isPending}
                    table={table}
                    label="Purchase orders"
                    selected={row?.reference}
                    select={select}
                    open={open}
                  />
                  <Pagination table={table} />
                </>
              }
              second={
                details && (
                  <>
                    <h2>Order Summary</h2>
                    {order && (
                      <History key={"log" + order.reference} order={order} />
                    )}
                    <Summary key={order?.reference} order={order} />
                  </>
                )
              }
            />
          }
          second={
            <Split
              id="lower"
              first={
                <>
                  <div className="tools">
                    <h2>Order Lines</h2>
                    {selectedItems.length > 0 && (
                      <span role="status" className="whitespace-nowrap px-2">
                        {selectedItems.length} selected
                      </span>
                    )}
                    {receiving.map((r) => (
                      <button
                        key={r}
                        title={
                          lineActions[r]
                            ? r + " · authorized users only"
                            : "Unavailable for this selection or account"
                        }
                        disabled={!lineActions[r]}
                        onClick={lineActions[r]}
                      >
                        {r}
                      </button>
                    ))}
                  </div>
                  <Lines
                    key={order?.reference}
                    data={order?.lines ?? []}
                    canSelect={(line) =>
                      !!order &&
                      itemActions.some((a) => eligible(order, actor, line, a))
                    }
                    checked={checkedLines}
                    onChange={(rows) => setLineSelection({ scope, rows })}
                  />
                </>
              }
              second={
                details && (
                  <Attachments
                    key={order?.reference}
                    order={order}
                    preview={async (file) => {
                      if (order && (await confirmDisclosure(order)))
                        showPdf({ orderId: order.id, file, direct: false });
                    }}
                  />
                )
              }
            />
          }
        />
      </div>
    </div>
  );
}
