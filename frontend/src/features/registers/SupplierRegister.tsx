import { Spinner } from "../../components/ui/Spinner";
import { confirmAction } from "../../components/ui/confirmAction";
import { ApprovalDialog } from "./ApprovalDialog";
import { useState } from "react";
import { useQuery, useMutation } from "@tanstack/react-query";
import { Plus, RefreshCw, ArrowDown, ArrowUp } from "lucide-react";
import { useSession } from "../../app/providers/session";
import {
  approvals,
  vatOptions,
  invoiceFormats,
  lastUpdate,
  list,
  write,
  type Supplier,
} from "./suppliers";
import { SupplierDialog } from "./SupplierDialog";
const columns = [
  ["number", "Supplier No."],
  ["name", "Company Name"],
  ["approvalStatus", "Approval"],
  ["vatRegistered", "VAT Registered"],
  ["vatNumber", "VAT Number"],
  ["organization", "Organization No."],
  ["invoiceFormat", "Invoice Format"],
  ["updatedAt", "Last Updated"],
  ["city", "City"],
  ["country", "Country"],
  ["telephone", "Telephone"],
  ["email", "Email"],
  ["currency", "Currency"],
  ["active", "Status"],
] as const;
type Key = (typeof columns)[number][0];
export default function Suppliers() {
  const { user } = useSession();
  const manage = user.permissions.includes("suppliers.manage");
  const query = useQuery({
    queryKey: ["suppliers", user.id],
    queryFn: ({ signal }) => list(signal),
  });
  const change = useMutation({
    mutationFn: (s: Supplier) =>
      write("/" + s.id + "/status", { version: s.version, active: !s.active }),
    onSuccess: (s) =>
      setNotice(s.name + (s.active ? " reactivated" : " deactivated")),
  });
  const [review, setReview] = useState<Supplier>();
  const [approval, setApproval] = useState("");
  const [dialog, open] = useState<Supplier | "new">();
  const [term, search] = useState("");
  const [status, filter] = useState("Active");
  const [format, setFormat] = useState("");
  const [notice, setNotice] = useState("");
  const [{ key, desc }, sort] = useState<{ key: Key; desc: boolean }>({
    key: "number",
    desc: false,
  });
  const rows = (query.data ?? [])
    .filter(
      (s) =>
        (!approval || approval === s.approvalStatus) &&
        (!format || s.invoiceFormat === format) &&
        (status === "All" || s.active === (status === "Active")) &&
        [
          s.name,
          s.organization,
          s.vatNumber,
          s.number,
          s.city,
          s.country,
          s.email,
          s.invoiceEmail,
          s.electronicAddress,
          s.invoiceReference,
          s.updatedBy?.username,
          invoiceFormats[s.invoiceFormat],
          s.telephone,
          ...s.contacts.map((c) => c.name),
        ]
          .join(" ")
          .toLowerCase()
          .includes(term.trim().toLowerCase()),
    )
    .sort(
      (a, b) =>
        String(a[key] ?? "").localeCompare(String(b[key] ?? ""), "en", {
          numeric: true,
        }) * (desc ? -1 : 1),
    );
  return (
    <section className="register flex flex-col min-w-0">
      <title>Suppliers · Procura</title>
      <header className="bar">
        <h1>Suppliers</h1>
        {manage && (
          <button onClick={() => open("new")}>
            <Plus size={16} />
            New Supplier
          </button>
        )}
        <button
          onClick={() => {
            change.reset();
            void query.refetch();
          }}
        >
          <RefreshCw size={15} />
          Refresh
        </button>
        <label className="sm:ml-auto">
          <input
            type="search"
            aria-label="Search suppliers"
            placeholder="Search suppliers or contacts"
            className="w-60 max-w-full"
            value={term}
            onChange={(e) => search(e.target.value)}
          />
        </label>
        <select
          aria-label="Filter approval status"
          value={approval}
          onChange={(e) => setApproval(e.target.value)}
        >
          <option value="">All approvals</option>
          {Object.entries(approvals).map(([k, v]) => (
            <option value={k} key={k}>
              {v}
            </option>
          ))}
        </select>
        <select
          aria-label="Filter invoice format"
          value={format}
          onChange={(e) => setFormat(e.target.value)}
        >
          <option value="">All invoice formats</option>
          {Object.entries(invoiceFormats).map(([value, label]) => (
            <option key={value} value={value}>
              {label}
            </option>
          ))}
        </select>
        <select
          aria-label="Supplier status"
          value={status}
          onChange={(e) => filter(e.target.value)}
        >
          {["Active", "Inactive", "All"].map((v) => (
            <option key={v}>{v}</option>
          ))}
        </select>
      </header>
      {(query.error || change.error) && (
        <p role="alert" className="p-2">
          {(query.error ?? change.error)?.message}
        </p>
      )}
      <div className="max-h-[calc(100dvh-13rem)] min-h-44 overflow-auto">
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
            {rows.map((s) => (
              <tr key={s.id}>
                {columns.map(([k]) => (
                  <td key={k}>
                    {k === "name" ? (
                      <button className="underline" onClick={() => open(s)}>
                        {s.name}
                      </button>
                    ) : k === "approvalStatus" ? (
                      manage ? (
                        <button
                          className="underline"
                          title="Review supplier approval"
                          onClick={() => setReview(s)}
                        >
                          {approvals[s.approvalStatus]}
                        </button>
                      ) : (
                        approvals[s.approvalStatus]
                      )
                    ) : k === "vatRegistered" ? (
                      vatOptions[s.vatRegistered]
                    ) : k === "invoiceFormat" ? (
                      invoiceFormats[s.invoiceFormat]
                    ) : k === "updatedAt" ? (
                      lastUpdate(s)
                    ) : k === "active" ? (
                      s.active ? (
                        "Active"
                      ) : (
                        "Inactive"
                      )
                    ) : (
                      s[k]
                    )}
                  </td>
                ))}
                {manage && (
                  <td>
                    <button
                      disabled={change.isPending}
                      onClick={async () => {
                        if (
                          await confirmAction(
                            "Confirm changes",
                            (s.active ? "Deactivate " : "Reactivate ") +
                              s.name +
                              "?",
                          )
                        )
                          change.mutate(s);
                      }}
                    >
                      {s.active ? "Deactivate" : "Reactivate"}
                    </button>
                  </td>
                )}
              </tr>
            ))}
          </tbody>
        </table>
        {!rows.length && !query.isFetching && !query.error && (
          <p className="p-3">No matching suppliers.</p>
        )}
      </div>
      <footer className="bar" role="status">
        {query.isFetching ? (
          <Spinner label="Loading suppliers" />
        ) : (
          rows.length + " suppliers"
        )}{" "}
        ·{" "}
        {manage
          ? "Select a company to edit or its approval status to review"
          : "Read only"}{" "}
        {notice}
      </footer>
      {review && (
        <ApprovalDialog
          supplier={review}
          close={(saved) => {
            setReview(undefined);
            if (saved)
              setNotice(saved.name + " · " + approvals[saved.approvalStatus]);
          }}
        />
      )}
      {dialog && (
        <SupplierDialog
          record={dialog === "new" ? undefined : dialog}
          close={(saved) => {
            open(undefined);
            if (saved) {
              setNotice(saved.number + " saved");
              setFormat("");
              setApproval("");
              filter(saved.active ? "Active" : "Inactive");
              search("");
            }
          }}
        />
      )}
    </section>
  );
}
