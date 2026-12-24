import { History } from "./History";

import {
  eligible,
  itemActions,
  permitted,
  type Actor,
  type Action,
} from "./workflow";
import { PurchaseOrderDialog } from "./PurchaseOrderDialog";
import { newDraft } from "./drafts";
import { orderColumns } from "./columns";
import { useOrdersTable, usePreference } from "./useOrdersTable";
import {
  lazy,
  Suspense,
  useEffect,
  useLayoutEffect,
  useRef,
  useSyncExternalStore,
  useMemo,
  useState,
  type ReactNode,
} from "react";
import { useNavigate, useSearchParams } from "react-router";
import { Group, Panel, Separator, type Layout } from "react-resizable-panels";
import { statuses, receiving, matches, type Order } from "./orders";
import { mockOrders as service } from "./mockOrders";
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
  const [orders, setOrders] = useState<Order[]>([]);
  const [selection, select] = useState("");
  const [details, show] = usePreference("details", true);
  const [version, reset] = useState(0);
  const [info, setInfo] = useState("");
  const [dialog, setDialog] = useState<{ initial: Order; copy: boolean }>();
  const [storageError, setStorageError] = useState(false);
  const [actor, setActor] = useState<Actor>("DEMO01");
  const [task, setTask] = useState<{ order: Order; action: Action }>();
  const [lineSelection, setLineSelection] = useState<{
    scope: string;
    rows: Record<string, boolean>;
  }>();
  const [notice, setNotice] = useState("");
  const pendingSelection = useRef<Order | undefined>(undefined);
  function update(saved: Order) {
    refresh(saved);
    setLineSelection(undefined);
    const next = new URLSearchParams(params);
    next.set("status", saved.status);
    change(next);
    setNotice(
      saved.reference +
        " · " +
        (saved.status === "DRAFT" && saved.creator !== actor
          ? "Draft for " + saved.creator + " in My New"
          : statuses.find(([key]) => key === saved.status)?.[1]),
    );
  }
  function save(order: Order, submit = false) {
    const saved = service.save(order, actor, submit);
    if (submit) {
      update(saved);
      return saved;
    }
    refresh(saved);
    return saved;
  }
  function refresh(saved?: Order) {
    void service
      .list()
      .then((data) => {
        pendingSelection.current = saved;
        setOrders(data);
        setStorageError(false);
      })
      .catch(() => setStorageError(true));
  }
  useEffect(() => {
    refresh();
  }, []);
  useEffect(() => {
    if (params.get("status") !== status) {
      const next = new URLSearchParams(params);
      next.set("status", status);
      setParams(next, { replace: true });
    }
  }, [params, status, setParams]);
  const data = useMemo(
    () =>
      orders.filter(
        (o) =>
          o.status === status &&
          (status !== "DRAFT" || o.creator === actor) &&
          matches(o, params, actor),
      ),
    [orders, status, params, actor],
  );
  const table = useOrdersTable(data, orderColumns);
  // Locate the saved order after filtering and sorting, before pagination.
  useLayoutEffect(() => {
    const saved = pendingSelection.current;
    if (!saved || saved.status !== status) return;
    const reference = saved.reference;
    const index = table
      .getPrePaginationRowModel()
      .rows.findIndex((row) => row.id === reference);
    pendingSelection.current = undefined;
    if (index < 0) return;
    table.setPageIndex(
      Math.floor(index / table.getState().pagination.pageSize),
    );
    select(reference);
  }, [data, status, table]);
  const rows = table.getRowModel().rows;
  const order = (rows.find((r) => r.id === selection) ?? rows[0])?.original;
  const scope = JSON.stringify([actor, order?.reference, order?.modified]);
  if (lineSelection && lineSelection.scope !== scope)
    setLineSelection(undefined);
  const checkedLines = lineSelection?.scope === scope ? lineSelection.rows : {};
  const selectedItems = Object.keys(checkedLines).filter(
    (id) => checkedLines[id],
  );
  function open(id: string) {
    const initial = orders.find((o) => o.reference === id);
    if (initial) {
      select(id);
      setDialog({ initial, copy: false });
    }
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
    return order && permitted(order, actor, action)
      ? () => setTask({ order, action })
      : undefined;
  }
  const lineActions: Record<string, (() => void) | undefined> =
    Object.fromEntries(receiving.map((action) => [action, handler(action)]));
  const actions: Record<string, (() => void) | undefined> = {
    "Submit for Approval": handler("Submit for Approval"),
    Approve: handler("Approve"),
    "Return for Correction": handler("Return for Correction"),
    Cancel: handler("Cancel Order"),
    "Cancel Order": handler("Cancel Order"),
    Reactivate: handler("Reactivate"),
    ...lineActions,
    Close: () => navigate("/"),
    "New Order": () =>
      setDialog({ initial: newDraft(undefined, actor), copy: false }),
    "Copy to New": order
      ? () => setDialog({ initial: newDraft(order, actor), copy: true })
      : undefined,
    Refresh: () => refresh(),
    "Open Order": order ? () => open(order.reference) : undefined,
    "Show Details": details ? undefined : () => show(true),
    "Hide Details": details ? () => show(false) : undefined,
    "Reset Table Layout": resetLayout,
    "Select Columns": () => setInfo("Select Columns"),
    "User Manual": () => navigate("/help"),
    "Keyboard Shortcuts": () => setInfo("Keyboard Shortcuts"),
    About: () => setInfo("About"),
  };
  return (
    <div className="po">
      <title>Purchase Orders · Procura</title>
      <Toolbar
        actions={actions}
        actor={actor}
        switchUser={(id) => {
          setActor(id);
          table.setPageIndex(0);
          setNotice("");
        }}
      />
      {task && (
        <Suspense fallback={<span role="status">Loading action…</span>}>
          <WorkflowDialog
            {...task}
            initialItems={selectedItems}
            actor={actor}
            close={() => setTask(undefined)}
            apply={(request) => {
              const saved = service.act(task.order, actor, request);
              update(saved);
              setTask(undefined);
            }}
          />
        </Suspense>
      )}
      {storageError && (
        <p role="alert">
          Unable to load demo orders. Check browser storage and refresh.
        </p>
      )}
      {dialog && (
        <PurchaseOrderDialog
          {...dialog}
          save={save}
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
              ? "Procura · Fictional purchase order records"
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
        <span role="status">{notice}</span>
      </div>
      <Filters
        orders={orders}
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
                    table={table}
                    label="Purchase orders"
                    selected={order?.reference}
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
                            : "Unavailable in this demo"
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
                details && <Attachments key={order?.reference} order={order} />
              }
            />
          }
        />
      </div>
    </div>
  );
}
