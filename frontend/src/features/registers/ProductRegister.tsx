import { Spinner } from "../../components/ui/Spinner";
import { confirmAction } from "../../components/ui/confirmAction";
import { useState } from "react";
import { useMutation } from "@tanstack/react-query";
import { Plus, RefreshCw, ArrowUp, ArrowDown } from "lucide-react";
import { useSession } from "../../app/providers/session";
import { categories } from "../purchase-orders/catalogue";
import { ProductDialog } from "./ProductDialog";
import {
  types,
  useProducts,
  writeProduct,
  matches,
  type Product,
} from "./products";
const columns = [
  ["id", "ID"],
  ["code", "Product Code"],
  ["name", "Product Name"],
  ["type", "Type"],
  ["category", "Category"],
  ["unit", "Unit"],
  ["method", "Analysis Method"],
  ["vendors", "Suppliers"],
  ["status", "Status"],
] as const;
type Key = (typeof columns)[number][0];
export default function ProductRegister() {
  const manage = useSession().user.permissions.includes("products.manage");
  const query = useProducts();
  const [dialog, open] = useState<Product | "new">();
  const [notice, setNotice] = useState("");
  const [search, setSearch] = useState("");
  const [category, setCategory] = useState("");
  const [type, setType] = useState("");
  const [status, setStatus] = useState("Active");
  const [sort, setSort] = useState<{ key: Key; desc: boolean }>({
    key: "code",
    desc: false,
  });
  const toggle = useMutation({
    mutationFn: (p: Product) =>
      writeProduct("/" + p.id + "/status", {
        active: !p.active,
        version: p.version,
      }),
    onSuccess: (p) =>
      setNotice(p.code + (p.active ? " reactivated" : " deactivated")),
  });
  const data = query.data ?? [];
  const choices = [...new Set(data.map((p) => p.category))].sort();
  const rows = data
    .filter(
      (p) =>
        (status === "All" || p.active === (status === "Active")) &&
        (!type || p.type === type) &&
        (!category || p.category === category) &&
        matches(p, search),
    )
    .map((p) => ({
      ...p,
      vendors: p.suppliers.map((s) => s.supplier.name).join(", "),
      status: p.active ? "Active" : "Inactive",
    }))
    .sort(
      (a, b) =>
        String(a[sort.key]).localeCompare(String(b[sort.key]), "en", {
          numeric: true,
        }) * (sort.desc ? -1 : 1),
    );
  return (
    <section className="register min-w-0">
      <title>Products · Procura</title>
      <header className="bar">
        <h1>Registers · Products</h1>
        {manage && (
          <button onClick={() => open("new")}>
            <Plus size={16} />
            New Product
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
          aria-label="Search products"
          placeholder="Search products or suppliers"
          className="sm:ml-auto w-60 max-w-full"
          value={search}
          onChange={(e) => setSearch(e.target.value)}
        />
        <select
          aria-label="Filter product type"
          value={type}
          onChange={(e) => setType(e.target.value)}
        >
          <option value="">All types</option>
          {Object.entries(types).map(([k, v]) => (
            <option value={k} key={k}>
              {v}
            </option>
          ))}
        </select>
        <select
          aria-label="Filter category"
          className="max-w-full"
          value={category}
          onChange={(e) => setCategory(e.target.value)}
        >
          <option value="">All categories</option>
          {choices.map((c) => (
            <option key={c}>{c}</option>
          ))}
        </select>
        <select
          aria-label="Product status"
          value={status}
          onChange={(e) => setStatus(e.target.value)}
        >
          {["Active", "Inactive", "All"].map((s) => (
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
                    sort.key !== k
                      ? "none"
                      : sort.desc
                        ? "descending"
                        : "ascending"
                  }
                >
                  <button
                    onClick={() =>
                      setSort({ key: k, desc: k === sort.key && !sort.desc })
                    }
                  >
                    {label}
                    {k === sort.key &&
                      (sort.desc ? (
                        <ArrowDown size={14} />
                      ) : (
                        <ArrowUp size={14} />
                      ))}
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
                  <td key={k} className={k === "id" ? "text-right!" : ""}>
                    {k === "code" ? (
                      <button className="underline" onClick={() => open(p)}>
                        {p.code}
                      </button>
                    ) : k === "type" ? (
                      types[p.type]
                    ) : k === "vendors" ? (
                      <span
                        className="block truncate max-w-56"
                        title={p.vendors}
                      >
                        {p.vendors}
                      </span>
                    ) : (
                      p[k]
                    )}
                  </td>
                ))}
                {manage && (
                  <td>
                    <button
                      disabled={toggle.isPending}
                      onClick={async () => {
                        if (
                          await confirmAction(
                            "Confirm changes",
                            (p.active ? "Deactivate " : "Reactivate ") +
                              p.code +
                              "?",
                          )
                        )
                          toggle.mutate(p);
                      }}
                    >
                      {p.active ? "Deactivate" : "Reactivate"}
                    </button>
                  </td>
                )}
              </tr>
            ))}
          </tbody>
        </table>
        {!rows.length && !query.isFetching && !query.error && (
          <p className="p-3">No matching products.</p>
        )}
      </div>
      <footer className="bar" role="status">
        {query.isFetching ? (
          <Spinner label="Loading" />
        ) : (
          rows.length + " products"
        )}{" "}
        · {manage ? "Select a code to edit" : "Read only"}
        <span className="ml-auto">{notice}</span>
      </footer>
      {dialog && (
        <ProductDialog
          product={dialog === "new" ? undefined : dialog}
          categories={[...new Set([...categories, ...choices])].sort()}
          close={(saved) => {
            open(undefined);
            if (saved) {
              setNotice(saved.code + " saved");
              setCategory("");
              setSearch("");
              setType("");
              setStatus(saved.active ? "Active" : "Inactive");
            }
          }}
        />
      )}
    </section>
  );
}
