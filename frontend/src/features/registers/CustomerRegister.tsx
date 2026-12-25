import { Spinner } from "../../components/ui/Spinner";
import { confirmAction } from "../../components/ui/confirmAction";
import { useState } from "react";
import { useMutation, useQuery } from "@tanstack/react-query";
import { Plus, RefreshCw, ArrowDown, ArrowUp } from "lucide-react";
import { useSession } from "../../app/providers/session";
import { CustomerDialog } from "./SupplierDialog";
import { customers, saveCustomer, type Customer } from "./customers";
import { invoiceFormats, lastUpdate } from "./suppliers";

const columns = [
  ["number", "Customer No."],
  ["name", "Company Name"],
  ["organization", "Organization No."],
  ["city", "City"],
  ["country", "Country"],
  ["email", "Email"],
  ["telephone", "Telephone"],
  ["currency", "Currency"],
  ["invoiceFormat", "Invoice Format"],
  ["limsReference", "LIMS Reference"],
  ["updatedAt", "Last Updated"],
  ["active", "Status"],
] as const;
type Key = (typeof columns)[number][0];
function display(c: Customer, key: Key) {
  if (key === "active") return c.active ? "Active" : "Inactive";
  if (key === "updatedAt") return lastUpdate(c);
  if (key === "invoiceFormat") return invoiceFormats[c.invoiceFormat];
  return c[key];
}
export default function Customers() {
  const { user } = useSession();
  const query = useQuery({
    queryKey: ["customers", user.id],
    queryFn: ({ signal }) => customers(signal),
  });
  const [dialog, open] = useState<Customer | "new">();
  const [term, search] = useState("");
  const [status, filter] = useState("Active");
  const [notice, notify] = useState("");
  const [{ key, desc }, sort] = useState<{ key: Key; desc: boolean }>({
    key: "number",
    desc: false,
  });
  const change = useMutation({
    mutationFn: (c: Customer) =>
      saveCustomer(c.id, { version: c.version, active: !c.active }),
    onSuccess: (c) =>
      notify(c.number + (c.active ? " reactivated" : " deactivated")),
  });
  const rows = (query.data ?? [])
    .filter(
      (c) =>
        (status === "All" || display(c, "active") === status) &&
        [
          c.name,
          c.number,
          c.organization,
          c.limsReference,
          c.email,
          c.city,
          c.vatNumber,
          ...c.contacts.map((v) => v.name),
        ]
          .join(" ")
          .toLowerCase()
          .includes(term.trim().toLowerCase()),
    )
    .sort(
      (a, b) =>
        String(a[key]).localeCompare(String(b[key]), "en", { numeric: true }) *
        (desc ? -1 : 1),
    );
  return (
    <section className="register flex flex-col min-w-0 min-h-0">
      <title>Customers · Procura</title>
      <header className="bar">
        <h1>Customers</h1>
        <button onClick={() => open("new")}>
          <Plus size={16} />
          New Customer
        </button>
        <button
          disabled={query.isFetching}
          onClick={() => {
            change.reset();
            notify("");
            void query.refetch();
          }}
        >
          <RefreshCw size={16} />
          Refresh
        </button>
        <input
          type="search"
          value={term}
          onChange={(e) => search(e.target.value)}
          aria-label="Search customers"
          placeholder="Name, number, contact or LIMS"
          className="w-64 max-w-full"
        />
        <select
          aria-label="Customer status"
          value={status}
          onChange={(e) => filter(e.target.value)}
        >
          <option>Active</option>
          <option>Inactive</option>
          <option>All</option>
        </select>
        <span role="status">
          {query.isPending ? <Spinner label="Loading customers" /> : notice}
        </span>
      </header>
      {(query.error || change.error) && (
        <p role="alert" className="p-2">
          {(query.error ?? change.error)?.message}
        </p>
      )}
      <div className="min-h-0 overflow-auto">
        <table
          className="w-full border-separate border-spacing-0"
          aria-label="Customers"
        >
          <thead>
            <tr>
              {columns.map(([k, label]) => (
                <th
                  key={k}
                  aria-sort={
                    k === key ? (desc ? "descending" : "ascending") : undefined
                  }
                >
                  <button
                    onClick={() => sort({ key: k, desc: k === key && !desc })}
                  >
                    {label}
                    {key === k &&
                      (desc ? <ArrowDown size={14} /> : <ArrowUp size={14} />)}
                  </button>
                </th>
              ))}
              <th>Action</th>
            </tr>
          </thead>
          <tbody>
            {rows.map((c) => (
              <tr key={c.id} onDoubleClick={() => open(c)}>
                {columns.map(([k]) => (
                  <td key={k}>
                    {k === "number" ? (
                      <button className="underline" onClick={() => open(c)}>
                        {c.number}
                      </button>
                    ) : (
                      display(c, k)
                    )}
                  </td>
                ))}
                <td>
                  <button
                    disabled={change.isPending}
                    onDoubleClick={(e) => e.stopPropagation()}
                    onClick={async () => {
                      if (
                        await confirmAction(
                          "Confirm changes",
                          (c.active ? "Deactivate " : "Reactivate ") +
                            c.name +
                            "?",
                        )
                      ) {
                        notify("");
                        change.mutate(c);
                      }
                    }}
                  >
                    {c.active ? "Deactivate" : "Reactivate"}
                  </button>
                </td>
              </tr>
            ))}
          </tbody>
        </table>
        {query.isSuccess && !rows.length && (
          <p className="p-3">No matching customers.</p>
        )}
      </div>
      {dialog && (
        <CustomerDialog
          record={dialog === "new" ? undefined : dialog}
          close={(saved) => {
            open(undefined);
            if (saved) {
              change.reset();
              notify(saved.number + " saved");
            }
          }}
        />
      )}
    </section>
  );
}
