import { AccessDialog } from "./AccessDialog";
import { Spinner } from "../../components/ui/Spinner";
import { Fragment, useState } from "react";
import { ArrowDown, ArrowUp, Minus, Plus } from "lucide-react";
import { useSearchParams } from "react-router";
import { useQuery } from "@tanstack/react-query";
import { useSession } from "../../app/providers/session";
import { UserDialog, type Account } from "./UserDialog";
import { client, api } from "../../services/http";
type Event = {
  account?: string;
  routing?: { previous: string[]; current: string[] };
  access?: {
    previous: {
      roles: string[];
      grants: string[];
      approvalLimitNok?: string | null;
    };
    current: {
      roles: string[];
      grants: string[];
      approvalLimitNok?: string | null;
    };
  };
  id: number;
  createdAt: string;
  actor: { username: string } | null;
  action: string;
  number: string | null;
  revision: number | null;
  order: { orderNumber: string } | null;
  status: string | null;
};
const osloDate = new Intl.DateTimeFormat("nb-NO", {
  day: "2-digit",
  month: "2-digit",
  year: "numeric",
  timeZone: "Europe/Oslo",
});
const osloTime = new Intl.DateTimeFormat("nb-NO", {
  timeStyle: "medium",
  timeZone: "Europe/Oslo",
});
function AuditRows({ events }: { events: Event[] }) {
  const [expanded, setExpanded] = useState<number | null>(null);
  return events.map((event, index) => {
    const open = expanded === event.id;
    const Icon = open ? Minus : Plus;
    const date = new Date(event.createdAt);
    const day = osloDate.format(date);
    const previous = events[index - 1];
    const firstOfDay =
      !previous || day !== osloDate.format(new Date(previous.createdAt));
    const action = event.action.replaceAll("_", " ");
    return (
      <Fragment key={event.id}>
        <tr>
          <td>
            <button
              type="button"
              aria-expanded={open}
              aria-label={`${open ? "Collapse" : "Expand"} ${action} event ${event.id}`}
              onClick={() => setExpanded(open ? null : event.id)}
            >
              <Icon size={14} aria-hidden="true" />
            </button>
          </td>
          <td className="font-mono">
            <time dateTime={event.createdAt}>
              <span className={firstOfDay ? "font-semibold" : "text-secondary"}>
                {day}
              </span>{" "}
              {osloTime.format(date)}
            </time>
          </td>
          <td>{event.actor?.username ?? "—"}</td>
          <td>
            {action}
            {event.account && " · " + event.account}
          </td>
          <td className="font-mono">
            {event.number ?? "—"}
            {event.revision != null && " · Rev. " + event.revision}
          </td>
          <td>{event.status?.replaceAll("_", " ") ?? "—"}</td>
        </tr>
        {open && (
          <tr>
            <td colSpan={6} className="bg-app">
              <div className="flex flex-wrap gap-x-6 gap-y-1 py-2 pl-8">
                <span>
                  Event ID <code>#{event.id}</code>
                </span>
                <span>
                  Action code <code>{event.action}</code>
                </span>
                <span>
                  UTC <code>{date.toISOString()}</code>
                </span>
                {event.routing && (
                  <div className="basis-full whitespace-normal">
                    Before ·{" "}
                    {event.action.endsWith("INITIALIZED")
                      ? "Initial setup"
                      : event.routing.previous.join(", ") || "By department"}
                    <br />
                    After ·{" "}
                    {event.routing.current.join(", ") || "By department"}
                  </div>
                )}
                {event.access && (
                  <div className="basis-full whitespace-normal">
                    {(["previous", "current"] as const).map((k) => (
                      <div key={k}>
                        <strong>{k === "previous" ? "Before" : "After"}</strong>{" "}
                        · {event.access![k].roles.join(", ")} · Additional
                        permissions:{" "}
                        {event.access![k].grants.join(", ") || "None"}
                        {event.access![k].roles.includes("APPROVER") &&
                          event.access![k].approvalLimitNok !== undefined &&
                          " · PO approval limit: " +
                            (event.access![k].approvalLimitNok
                              ? event.access![k].approvalLimitNok?.replace(
                                  ".",
                                  ",",
                                ) + " NOK"
                              : "Unlimited")}
                      </div>
                    ))}
                  </div>
                )}
                {event.status && (
                  <span>
                    Status code <code>{event.status}</code>
                  </span>
                )}
              </div>
            </td>
          </tr>
        )}
      </Fragment>
    );
  });
}
function userRow(
  user: Account,
  access: (user: Account) => void,
  canAssign: boolean,
  edit?: (user: Account) => void,
) {
  return (
    <tr key={user.id}>
      <td>
        {edit ? (
          <button className="underline" onClick={() => edit(user)}>
            {user.username}
          </button>
        ) : (
          user.username
        )}
      </td>
      <td>{user.displayName}</td>
      <td>{user.department.name}</td>
      <td>{user.active ? "Active" : "Inactive"}</td>
      <td>
        {user.roles?.map((r) => r.role.name.replaceAll("_", " ")).join(", ") ||
          "—"}
      </td>
      <td>
        {user.roles ? (
          <button className="underline" onClick={() => access(user)}>
            {canAssign ? "Manage permissions" : "View permissions"}
          </button>
        ) : (
          "—"
        )}
      </td>
    </tr>
  );
}
export function Records({ audit }: { audit: boolean }) {
  const [params, setParams] = useSearchParams();
  const { user } = useSession();
  const manage = !audit && user.permissions.includes("users.manage");
  const [access, setAccess] = useState<Account>();
  const [editor, setEditor] = useState<Account | "new">();
  const [notice, setNotice] = useState("");
  const keys = !audit
    ? ["search", "status"]
    : ["document", "module", "actor", "department", "action", "from", "to"];
  const filters = new URLSearchParams();
  for (const key of keys) {
    const value =
      params.get(key) ??
      (key === "document" ? params.get("orderNumber") : null);
    if (value) filters.set(key, value);
  }
  const ascending = audit && params.get("direction") === "asc";
  const SortIcon = ascending ? ArrowUp : ArrowDown;
  if (ascending) filters.set("direction", "asc");
  function toggleDateSort() {
    const next = new URLSearchParams(params);
    next.delete("page");
    if (ascending) next.delete("direction");
    else next.set("direction", "asc");
    setParams(next);
  }
  const queryString = filters.toString();
  function filter(form?: FormData) {
    const next = new URLSearchParams(params);
    next.delete("page");
    next.delete("orderNumber");
    for (const key of keys) {
      const value = String(form?.get(key) ?? "").trim();
      if (value) next.set(key, value);
      else next.delete(key);
    }
    setParams(next);
  }
  const requestedPage = Number(params.get("page"));
  const page =
    Number.isInteger(requestedPage) &&
    requestedPage > 0 &&
    requestedPage <= 100000
      ? requestedPage
      : 1;
  function setPage(n: number) {
    const next = new URLSearchParams(params);
    next.set("page", String(n));
    setParams(next);
  }
  const title = audit ? "Audit Log" : "Users & Permissions";
  const headings = audit
    ? ["User", "Action", "Document", "Status"]
    : ["Username", "Name", "Department", "Status", "Roles", "Permissions"];
  const query = useQuery({
    queryKey: ["administration", audit, page, queryString],
    queryFn: async ({ signal }) => {
      const suffix = "?page=" + page + "&pageSize=25";
      if (audit) {
        const result = await api<{ data: Event[]; meta: { total: number } }>(
          "/audit-log" + suffix + "&" + queryString,
          undefined,
          signal,
        );
        return { events: result.data, total: result.meta.total };
      }
      const result = await api<{ data: Account[]; meta: { total: number } }>(
        "/users" + suffix + "&" + queryString,
        undefined,
        signal,
      );
      return { users: result.data, total: result.meta.total };
    },
  });
  const data = query.data;
  return (
    <section className="register min-w-0">
      <title>{title + " · Procura"}</title>
      <header className="bar">
        <h1>{title}</h1>
        {!audit && (
          <>
            {manage && (
              <button
                onClick={() => {
                  setNotice("");
                  setEditor("new");
                }}
              >
                New User
              </button>
            )}
            <form
              key={queryString}
              role="search"
              className="user-filters flex flex-wrap items-center gap-2"
              onSubmit={(e) => {
                e.preventDefault();
                setNotice("");
                filter(new FormData(e.currentTarget));
              }}
            >
              <label>
                Search users
                <input
                  name="search"
                  maxLength={120}
                  placeholder="Username, name or department"
                  className="w-64 max-w-full"
                  defaultValue={filters.get("search") ?? ""}
                />
              </label>
              <label>
                Status
                <select
                  name="status"
                  defaultValue={filters.get("status") ?? ""}
                >
                  <option value="">All users</option>
                  <option value="active">Active</option>
                  <option value="inactive">Inactive</option>
                </select>
              </label>
              <button>Search</button>
              <button
                type="button"
                onClick={(e) => {
                  e.currentTarget.form?.reset();
                  setNotice("");
                  filter();
                }}
              >
                Clear
              </button>
            </form>
          </>
        )}
        {audit && (
          <form
            key={queryString}
            role="search"
            className="flex flex-wrap items-end gap-2"
            onSubmit={(e) => {
              e.preventDefault();
              filter(new FormData(e.currentTarget));
            }}
          >
            <label>
              Document
              <input
                name="document"
                placeholder="PO, QT or SH number"
                defaultValue={filters.get("document") ?? ""}
                maxLength={12}
                pattern="([Pp][Oo]|[Qq][Tt]|[Ss][Hh])?[0-9]{1,10}"
              />
            </label>
            <label>
              Module
              <select name="module" defaultValue={filters.get("module") ?? ""}>
                <option value="">All</option>
                <option value="PO">Purchase Orders</option>
                <option value="QT">Quotations</option>
                <option value="SH">Shipments</option>
              </select>
            </label>
            {(
              [
                ["actor", "Username"],
                ["department", "User department"],
                ["action", "Action"],
                ["from", "From (Oslo)"],
                ["to", "Through (Oslo)"],
              ] as const
            ).map(([key, title]) => (
              <label key={key}>
                {title}
                <input
                  className="w-36"
                  name={key}
                  type={key === "from" || key === "to" ? "date" : "search"}
                  defaultValue={filters.get(key) ?? ""}
                />
              </label>
            ))}
            <button>Search</button>
            <button
              type="button"
              onClick={(e) => {
                e.currentTarget.form?.reset();
                filter();
              }}
            >
              Clear
            </button>
          </form>
        )}
        <button
          className={audit ? "self-end" : undefined}
          onClick={() => void query.refetch()}
        >
          Refresh
        </button>
        <span role="status" className="ml-auto text-support">
          {manage ? notice || "Select a username to edit" : "Read only"}
        </span>
      </header>
      {query.error ? (
        <p role="alert">{query.error.message}</p>
      ) : !data ? (
        <Spinner placement="center" label="Loading" />
      ) : (
        <>
          <div className="overflow-auto max-h-[65dvh]">
            <table className={audit ? "audit-log w-full" : "w-full"}>
              <thead>
                <tr>
                  {audit && (
                    <>
                      <th scope="col">
                        <span className="sr-only">Details</span>
                      </th>
                      <th
                        scope="col"
                        aria-sort={ascending ? "ascending" : "descending"}
                      >
                        <button
                          type="button"
                          onClick={toggleDateSort}
                          title={
                            ascending
                              ? "Show newest first"
                              : "Show oldest first"
                          }
                        >
                          Date and time (Oslo){" "}
                          <SortIcon size={14} aria-hidden="true" />
                        </button>
                      </th>
                    </>
                  )}
                  {headings.map((h) => (
                    <th key={h}>{h}</th>
                  ))}
                </tr>
              </thead>
              <tbody>
                {data.events ? (
                  <AuditRows
                    key={page + ":" + queryString}
                    events={data.events}
                  />
                ) : (
                  data.users?.map((u) =>
                    userRow(
                      u,
                      setAccess,
                      user.id !== u.id &&
                        user.permissions.includes("roles.manage"),
                      manage ? setEditor : undefined,
                    ),
                  )
                )}
              </tbody>
            </table>
            {!data.total && <p className="p-2">No records found.</p>}
          </div>
          <footer className="bar">
            <button disabled={page === 1} onClick={() => setPage(page - 1)}>
              Previous
            </button>
            {audit && (
              <span role="status">
                {data.total} {data.total === 1 ? "event" : "events"}
              </span>
            )}
            Page {page} of {Math.max(1, Math.ceil(data.total / 25))}
            <button
              disabled={page * 25 >= data.total}
              onClick={() => setPage(page + 1)}
            >
              Next
            </button>
          </footer>
        </>
      )}
      {!audit && access && (
        <AccessDialog
          account={access}
          close={(saved) => {
            setAccess(undefined);
            if (saved) setNotice("Access updated for " + access.username);
            for (const key of ["administration", "departments", "orders"])
              void client.invalidateQueries({ queryKey: [key] });
          }}
        />
      )}
      {manage && editor && (
        <UserDialog
          account={editor === "new" ? undefined : editor}
          close={(saved) => {
            setEditor(undefined);
            if (!saved) return;
            setNotice(
              saved.username +
                " saved · " +
                (saved.active ? "Active" : "Inactive"),
            );
            if (editor === "new") {
              setParams({ view: "users", search: saved.username });
            } else if (
              data?.users?.length === 1 &&
              page > 1 &&
              filters.has("status") &&
              editor.active !== saved.active
            )
              setPage(page - 1);
            for (const key of [
              "administration",
              "departments",
              "orders",
              "session",
            ])
              void client.invalidateQueries({ queryKey: [key] });
          }}
        />
      )}
    </section>
  );
}
