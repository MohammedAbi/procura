import { useSearchParams } from "react-router";
import { useQuery } from "@tanstack/react-query";
import { api } from "../../services/http";

type Account = {
  id: number;
  username: string;
  displayName: string;
  active: boolean;
  department: { name: string };
  roles?: {
    role: { name: string; permissions: { permission: { code: string } }[] };
  }[];
};
type Event = {
  id: number;
  createdAt: string;
  actor: { username: string } | null;
  action: string;
  order: { orderNumber: string } | null;
  status: string | null;
};
const timestamp = new Intl.DateTimeFormat("nb-NO", {
  dateStyle: "short",
  timeStyle: "medium",
  timeZone: "Europe/Oslo",
});
function userRow(user: Account) {
  const permissions = [
    ...new Set(
      user.roles?.flatMap((r) =>
        r.role.permissions.map((p) => p.permission.code),
      ),
    ),
  ].sort();
  return (
    <tr key={user.id}>
      <td>{user.username}</td>
      <td>{user.displayName}</td>
      <td>{user.department.name}</td>
      <td>{user.active ? "Active" : "Inactive"}</td>
      <td>
        {user.roles?.map((r) => r.role.name.replaceAll("_", " ")).join(", ") ||
          "—"}
      </td>
      <td>
        {permissions.length ? (
          <details>
            <summary className="cursor-pointer underline">
              View permissions
            </summary>
            {permissions.map((code) => (
              <div key={code}>{code}</div>
            ))}
          </details>
        ) : (
          "—"
        )}
      </td>
    </tr>
  );
}
export function Records({ audit }: { audit: boolean }) {
  const [params, setParams] = useSearchParams();
  const orderNumber = audit ? (params.get("orderNumber") ?? "") : "";
  function filter(value: string) {
    const next = new URLSearchParams(params);
    if (value.trim()) next.set("orderNumber", value.trim().toUpperCase());
    else next.delete("orderNumber");
    next.delete("page");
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
    ? ["Date and time (Oslo)", "User", "Action", "Order", "Status"]
    : ["Username", "Name", "Department", "Status", "Roles", "Permissions"];
  const query = useQuery({
    queryKey: ["administration", audit, page, orderNumber],
    queryFn: async ({ signal }) => {
      const suffix = "?page=" + page + "&pageSize=25";
      if (audit) {
        const result = await api<{ data: Event[]; meta: { total: number } }>(
          "/audit-log" +
            suffix +
            (orderNumber
              ? "&orderNumber=" + encodeURIComponent(orderNumber)
              : ""),
          undefined,
          signal,
        );
        return { events: result.data, total: result.meta.total };
      }
      const result = await api<{ data: Account[]; meta: { total: number } }>(
        "/users" + suffix,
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
        {audit && (
          <form
            key={orderNumber}
            role="search"
            className="flex flex-wrap items-center gap-2"
            onSubmit={(e) => {
              e.preventDefault();
              filter(
                String(new FormData(e.currentTarget).get("orderNumber") ?? ""),
              );
            }}
          >
            <input
              type="text"
              name="orderNumber"
              aria-label="Purchase order number"
              placeholder="PO number, e.g. PO00013"
              defaultValue={orderNumber}
              maxLength={12}
              pattern="([Pp][Oo])?[0-9]{1,10}"
              title="Enter a PO number such as PO00013 or 13"
            />
            <button type="submit">Search</button>
            <button
              type="button"
              onClick={(e) => {
                e.currentTarget.form?.reset();
                filter("");
              }}
            >
              Clear
            </button>
          </form>
        )}
        <button onClick={() => void query.refetch()}>Refresh</button>
        <span className="ml-auto text-support">Read only</span>
      </header>
      {query.error ? (
        <p role="alert">{query.error.message}</p>
      ) : !data ? (
        <p role="status">Loading…</p>
      ) : (
        <>
          <div className="overflow-auto max-h-[65dvh]">
            <table className="w-full">
              <thead>
                <tr>
                  {headings.map((h) => (
                    <th key={h}>{h}</th>
                  ))}
                </tr>
              </thead>
              <tbody>
                {data.users?.map(userRow) ??
                  data.events?.map((e) => (
                    <tr key={e.id}>
                      <td>{timestamp.format(new Date(e.createdAt))}</td>
                      <td>{e.actor?.username ?? "—"}</td>
                      <td>{e.action.replaceAll("_", " ")}</td>
                      <td>{e.order?.orderNumber ?? "—"}</td>
                      <td>{e.status?.replaceAll("_", " ") ?? "—"}</td>
                    </tr>
                  ))}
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
    </section>
  );
}
