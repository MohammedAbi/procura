import { Spinner } from "../../components/ui/Spinner";
import { confirmAction } from "../../components/ui/confirmAction";
import { useState } from "react";
import { useMutation } from "@tanstack/react-query";
import { Plus, RefreshCw, ArrowDown, ArrowUp } from "lucide-react";
import { useSession } from "../../app/providers/session";
import { money, date } from "../purchase-orders/orders";
import { rates } from "../purchase-orders/pricing";
import { type Price, states, usePrices, writePrice } from "./prices";
import { PriceDialog } from "./PriceDialog";
const columns = [
  ["supplier", "Supplier"],
  ["code", "Code"],
  ["product", "Product"],
  ["price", "Unit Price"],
  ["currency", "Currency"],
  ["discount", "Discount %"],
  ["unit", "Unit"],
  ["validFrom", "Valid From"],
  ["validUntil", "Valid Until"],
  ["state", "Status"],
  ["supplierCode", "Supplier Code"],
  ["id", "ID"],
  ["replacesId", "Replaces"],
] as const;
type Key = (typeof columns)[number][0];
function value(p: Price, k: Key) {
  if (k === "price" || k === "discount") return money.format(Number(p[k]));
  if (k === "validFrom" || k === "validUntil") return date(p[k] ?? "");
  return p[k] ?? "—";
}
export default function PriceRegister() {
  const manage = useSession().user.permissions.includes("prices.manage");
  const query = usePrices();
  const [editor, open] = useState<Price | "new">();
  const [term, search] = useState("");
  const [currency, setCurrency] = useState("");
  const [state, setState] = useState("");
  const [notice, setNotice] = useState("");
  const [{ key, desc }, sort] = useState<{ key: Key; desc: boolean }>({
    key: "code",
    desc: false,
  });
  const toggle = useMutation({
    mutationFn: (p: Price) =>
      writePrice("/" + p.id + "/status", {
        version: p.version,
        active: !p.active,
      }),
    onSuccess: ({ id }) => setNotice("Updated price #" + id),
  });
  const rows = (query.data ?? [])
    .filter(
      (p) =>
        (!currency || currency === p.currency) &&
        (!state || state === p.state) &&
        [p.supplier, p.product, p.code, p.supplierCode]
          .join(" ")
          .toLowerCase()
          .includes(term.trim().toLowerCase()),
    )
    .sort(
      (a, b) =>
        (key === "price" || key === "discount"
          ? Number(a[key]) - Number(b[key])
          : String(a[key] ?? "").localeCompare(String(b[key] ?? ""), "en", {
              numeric: true,
            })) * (desc ? -1 : 1),
    );
  return (
    <section className="register min-w-0">
      <title>Purchase Prices · Procura</title>
      <header className="bar">
        <h1>Registers · Purchase Prices</h1>
        {manage && (
          <button
            onClick={() => {
              toggle.reset();
              open("new");
            }}
          >
            <Plus size={16} />
            New Price
          </button>
        )}
        <button
          onClick={() => {
            toggle.reset();
            void query.refetch();
          }}
        >
          <RefreshCw size={15} />
          Refresh
        </button>
        <input
          type="search"
          aria-label="Search prices"
          className="sm:ml-auto max-w-full w-64"
          placeholder="Search supplier, product or code"
          value={term}
          onChange={(e) => search(e.target.value)}
        />
        <select
          aria-label="Filter currency"
          value={currency}
          onChange={(e) => setCurrency(e.target.value)}
        >
          <option value="">All currencies</option>
          {Object.keys(rates).map((c) => (
            <option key={c}>{c}</option>
          ))}
        </select>
        <select
          aria-label="Filter price status"
          value={state}
          onChange={(e) => setState(e.target.value)}
        >
          <option value="">All periods and history</option>
          {states.map((s) => (
            <option key={s}>{s}</option>
          ))}
        </select>
      </header>
      {(query.error || toggle.error) && (
        <p role="alert" className="p-2">
          {(query.error ?? toggle.error)?.message}
        </p>
      )}
      <div className="min-h-44 max-h-[calc(100dvh-15rem)] overflow-auto">
        <table className="w-full">
          <thead>
            <tr>
              {columns.map(([k, label]) => (
                <th
                  key={k}
                  aria-sort={
                    key === k ? (desc ? "descending" : "ascending") : "none"
                  }
                >
                  <button
                    onClick={() => sort({ key: k, desc: key === k && !desc })}
                  >
                    {label}
                    {key === k &&
                      (desc ? <ArrowDown size={14} /> : <ArrowUp size={14} />)}
                  </button>
                </th>
              ))}
              {manage && <th>Action</th>}
            </tr>
          </thead>
          <tbody>
            {rows.map((p) => (
              <tr key={p.id}>
                {columns.map(([k]) => (
                  <td
                    key={k}
                    className={
                      k === "price" || k === "discount" ? "text-right!" : ""
                    }
                  >
                    {manage && k === "price" && p.active ? (
                      <button
                        className="underline"
                        onClick={() => {
                          toggle.reset();
                          open(p);
                        }}
                      >
                        {value(p, k)}
                      </button>
                    ) : (
                      value(p, k)
                    )}
                  </td>
                ))}
                {manage && (
                  <td>
                    {p.state !== "Replaced" && (
                      <button
                        disabled={toggle.isPending}
                        onClick={async () => {
                          if (
                            await confirmAction(
                              "Confirm changes",
                              (p.active ? "Deactivate" : "Reactivate") +
                                " price #" +
                                p.id +
                                " for " +
                                p.code +
                                "?",
                            )
                          )
                            toggle.mutate(p);
                        }}
                      >
                        {p.active ? "Deactivate" : "Reactivate"}
                      </button>
                    )}
                  </td>
                )}
              </tr>
            ))}
          </tbody>
        </table>
        {!rows.length && !query.isFetching && !query.error && (
          <p className="p-3">No matching prices.</p>
        )}
      </div>
      <footer className="bar" role="status">
        {query.isFetching ? (
          <Spinner label="Loading" />
        ) : (
          rows.length + " prices"
        )}{" "}
        · {manage ? "Select a unit price to revise it" : "Read only"}
        <span className="ml-auto">{notice}</span>
      </footer>
      {editor && (
        <PriceDialog
          record={editor === "new" ? undefined : editor}
          close={(id) => {
            open(undefined);
            if (id) {
              setNotice("Saved price #" + id);
              setState("");
              setCurrency("");
              search("");
            }
          }}
        />
      )}
    </section>
  );
}
