import { DocumentLanguage } from "../../components/ui/DocumentLanguage";
import { useRef, useState } from "react";
import { Plus, Trash2 } from "lucide-react";
import { useMutation } from "@tanstack/react-query";
import { mainAddress, type Company } from "../../app/config/company";
import { useSession } from "../../app/providers/session";
import { currencies } from "../registers/exchangeRates";
import {
  openDialog,
  blank,
  blankPackage,
  fromRecord,
  kg,
  recipient,
  request,
  trackingSites,
  type Lookups,
  type Shipment,
  type Parcel,
  type Draft,
  type Recipient,
} from "./model";

export type Editor = { source?: Shipment; copy?: boolean };
export function ShipmentDialog({
  source,
  copy,
  options,
  company,
  close,
}: {
  options: Lookups;
  company: Company;
  close: (s?: Shipment) => void;
} & Editor) {
  const { user } = useSession();
  const edit = copy ? undefined : source;
  const locked = !!edit && !["DRAFT", "READY"].includes(edit.status);
  const [requestId] = useState(() => crypto.randomUUID());
  const [data, set] = useState<Draft>(() =>
    source
      ? fromRecord(source, !!copy)
      : {
          ...blank(),
          sender: company.name,
          senderAddress: mainAddress(company),
          departmentId: user.department.id,
        },
  );
  const [dirty, mark] = useState(false);
  const form = useRef<HTMLFormElement>(null);
  const save = useMutation({
    mutationFn: () =>
      edit
        ? request<Shipment>("/" + edit.id + "/action", {
            version: edit.version,
            action: "save",
            data,
          })
        : request<Shipment>("", { requestId, sourceId: source?.id, data }),
    onSuccess: close,
  });
  function update(patch: Partial<Draft>) {
    set({ ...data, ...patch });
    mark(true);
  }
  function dismiss() {
    if (
      !save.isPending &&
      (!dirty || window.confirm("Discard unsaved shipment changes?"))
    )
      close();
  }
  function field(
    key: Exclude<keyof Draft, "departmentId" | "orderId" | "packages">,
    label: string,
    max: number,
    type = "text",
  ) {
    return (
      <label>
        {label}
        <input
          type={type}
          name={key}
          maxLength={max}
          value={data[key]}
          list={key === "carrier" ? "carriers" : undefined}
          min={type === "number" ? 0 : undefined}
          step={type === "number" ? "0.01" : undefined}
          onChange={(e) => update({ [key]: e.target.value })}
        />
      </label>
    );
  }
  function lookup(records: Recipient[], label: string) {
    return (
      <label>
        {label}
        <select
          value=""
          onChange={(e) => {
            const match = records.find((r) => r.id === Number(e.target.value));
            if (match) update(recipient(match));
          }}
        >
          <option value="">Select to fill recipient</option>
          {records.map((r) => (
            <option key={r.id} value={r.id}>
              {r.name}
            </option>
          ))}
        </select>
      </label>
    );
  }
  function row(i: number, patch: Partial<Parcel>) {
    update({
      packages: data.packages.map((p, j) => (i === j ? { ...p, ...patch } : p)),
    });
  }
  const supplier = options.suppliers.find(
    (s) =>
      s.id === options.orders.find((o) => o.id === data.orderId)?.supplierId,
  );
  return (
    <dialog
      ref={openDialog}
      aria-labelledby="shipment-title"
      className="register supplier-dialog"
      style={{ width: "min(1540px,96vw)" }}
      onCancel={(e) => {
        e.preventDefault();
        dismiss();
      }}
      onKeyDown={(e) => {
        if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === "s") {
          e.preventDefault();
          if (!locked) form.current?.requestSubmit();
        }
      }}
    >
      <form
        ref={form}
        className="flex flex-col max-h-[94dvh]"
        onSubmit={(e) => {
          e.preventDefault();
          if (!locked && !save.isPending) save.mutate();
        }}
      >
        <header className="bar">
          <h1 id="shipment-title">
            {edit
              ? (locked ? "View Shipment" : "Edit Shipment") +
                " · " +
                edit.number
              : "New Shipment"}
          </h1>
          <span>{edit?.creator.username ?? user.username}</span>
          {copy && (
            <span>
              Copied from {source?.number} · Review recipient, contents and
              handling instructions.
            </span>
          )}
        </header>
        <div className="overflow-auto p-3">
          <fieldset
            className="min-w-0 grid gap-3"
            disabled={locked || save.isPending}
          >
            <div className="grid lg:grid-cols-2 gap-3">
              <section className="border border-line p-3">
                <h2>Recipient</h2>
                <div className="grid sm:grid-cols-2 gap-2">
                  {!locked && (
                    <>
                      {lookup(options.customers, "Customer lookup")}
                      {lookup(
                        options.suppliers,
                        "Supplier / laboratory lookup",
                      )}
                      <p className="sm:col-span-2 text-support">
                        Select a record above or enter a one-off address below.
                        Check details before dispatch.
                      </p>
                    </>
                  )}
                  {field("company", "Company", 150)}
                  {field("contact", "Contact Person", 150)}
                  <div className="sm:col-span-2">
                    {field("address", "Street Address", 300)}
                  </div>
                  {field("postalCode", "Postal Code", 24)}
                  {field("city", "City", 100)}
                  {field("country", "Country", 100)}
                  {field("telephone", "Telephone", 50)}
                  {field("email", "Email", 254, "email")}
                </div>
              </section>
              <section className="border border-line p-3">
                <h2>Sender and Transport</h2>
                <div className="grid sm:grid-cols-2 gap-2">
                  {field("sender", "Sender", 200)}
                  <DocumentLanguage
                    value={data.language}
                    change={(language) => update({ language })}
                  />
                  <label>
                    Department
                    <select
                      value={data.departmentId}
                      onChange={(e) =>
                        update({ departmentId: Number(e.target.value) })
                      }
                    >
                      {options.departments.map((d) => (
                        <option key={d.id} value={d.id}>
                          {d.name}
                        </option>
                      ))}
                      {edit &&
                        !options.departments.some(
                          (d) => d.id === edit.departmentId,
                        ) && (
                          <option value={edit.departmentId}>
                            {edit.department.name} (inactive)
                          </option>
                        )}
                    </select>
                  </label>
                  <div className="sm:col-span-2">
                    {field("senderAddress", "Return Address", 600)}
                  </div>
                  {field("carrier", "Carrier", 100)}
                  <datalist id="carriers">
                    {[...trackingSites.keys()].map((name) => (
                      <option key={name}>{name}</option>
                    ))}
                  </datalist>
                  {field("method", "Shipping Method", 100)}
                  {field("tracking", "Tracking Number", 150)}
                  {field("shippingDate", "Shipping Date", 10, "date")}
                  {field("expected", "Expected Delivery", 10, "date")}
                  {field("cost", "Shipping Cost (internal)", 16, "number")}
                  <label>
                    Currency
                    <select
                      value={data.currency}
                      onChange={(e) => update({ currency: e.target.value })}
                    >
                      {Object.keys(currencies).map((c) => (
                        <option key={c}>{c}</option>
                      ))}
                    </select>
                  </label>
                </div>
              </section>
            </div>
            <section className="border border-line p-3">
              <h2>Internal Information</h2>
              <div className="grid sm:grid-cols-2 lg:grid-cols-3 gap-2">
                <label>
                  Purchase Order (optional)
                  <select
                    name="orderId"
                    value={data.orderId ?? ""}
                    onChange={(e) =>
                      update({ orderId: Number(e.target.value) || null })
                    }
                  >
                    <option value="">No purchase order</option>
                    {options.orders.map((o) => (
                      <option key={o.id} value={o.id}>
                        {o.orderNumber} ·{" "}
                        {
                          options.suppliers.find((s) => s.id === o.supplierId)
                            ?.name
                        }
                      </option>
                    ))}
                    {source?.order &&
                      !options.orders.some((o) => o.id === source.orderId) && (
                        <option value={source.orderId ?? ""}>
                          {source.order.orderNumber} (unavailable)
                        </option>
                      )}
                  </select>
                </label>
                {field("lims", "LIMS Job Numbers (optional)", 300)}
                <label>
                  Internal Comments
                  <textarea
                    rows={2}
                    maxLength={4000}
                    name="comments"
                    value={data.comments}
                    onChange={(e) => update({ comments: e.target.value })}
                  />
                </label>
              </div>
              {supplier && !locked && (
                <button
                  type="button"
                  className="mt-2"
                  onClick={() => update(recipient(supplier))}
                >
                  Use PO supplier as recipient
                </button>
              )}
            </section>
            <div className="grid sm:grid-cols-2 gap-2">
              {field("description", "Contents (packing list)", 500)}
              {field(
                "handling",
                "Special Handling (label and packing list)",
                500,
              )}
            </div>
            <div className="bar">
              <strong>Packages · {data.packages.length}</strong>
              <button
                type="button"
                disabled={data.packages.length >= 50}
                onClick={() =>
                  update({ packages: [...data.packages, blankPackage()] })
                }
              >
                <Plus size={15} />
                Add Package
              </button>
              <strong className="ml-auto">
                Total weight · {kg(data.packages)}
              </strong>
            </div>
            <p className="text-support">
              One row per package. Enter the item quantity and packed weight.
              All package fields appear on the packing list.
            </p>
            <div className="overflow-auto">
              <table className="w-full">
                <thead>
                  <tr>
                    <th>No.</th>
                    {columns.map(([key, title]) => (
                      <th key={key}>{title}</th>
                    ))}
                    {!locked && <th>Remove</th>}
                  </tr>
                </thead>
                <tbody>
                  {data.packages.map((p, i) => (
                    <tr key={i}>
                      <td>{i + 1}</td>
                      {columns.map(([key, title, width]) => {
                        const label = title + " " + (i + 1);
                        const numeric = [
                          "quantity",
                          "length",
                          "width",
                          "height",
                          "weight",
                        ].includes(key);
                        return (
                          <td key={key} style={{ minWidth: width, padding: 3 }}>
                            {key === "unit" ? (
                              <select
                                aria-label={label}
                                value={p.unit}
                                onChange={(e) =>
                                  row(i, { unit: e.target.value })
                                }
                              >
                                <option>kg</option>
                                <option>g</option>
                              </select>
                            ) : (
                              <input
                                className="w-full"
                                aria-label={label}
                                type={numeric ? "number" : "text"}
                                min={
                                  key === "quantity"
                                    ? 1
                                    : key === "weight"
                                      ? 0.001
                                      : 0.01
                                }
                                step={
                                  key === "quantity"
                                    ? 1
                                    : key === "weight"
                                      ? 0.001
                                      : 0.01
                                }
                                maxLength={
                                  key === "description"
                                    ? 300
                                    : key === "sampleId"
                                      ? 150
                                      : 100
                                }
                                required={key === "quantity"}
                                value={p[key] || ""}
                                onChange={(e) =>
                                  row(i, {
                                    [key]:
                                      key === "quantity"
                                        ? Number(e.target.value)
                                        : e.target.value,
                                  })
                                }
                              />
                            )}
                          </td>
                        );
                      })}
                      {!locked && (
                        <td>
                          <button
                            type="button"
                            aria-label={"Remove package " + (i + 1)}
                            onClick={() =>
                              update({
                                packages: data.packages.filter(
                                  (_, j) => j !== i,
                                ),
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
        </div>
        <footer className="bar justify-end">
          {save.error && <span role="alert">{save.error.message}</span>}
          {!locked && (
            <button disabled={save.isPending}>
              {edit?.status === "READY" ? "Save Changes" : "Save Draft"}
            </button>
          )}
          <button type="button" disabled={save.isPending} onClick={dismiss}>
            Close
          </button>
        </footer>
      </form>
    </dialog>
  );
}
const columns: [keyof Parcel, string, number][] = [
  ["description", "Description", 220],
  ["sampleId", "Sample / Item ID", 155],
  ["quantity", "Qty", 70],
  ["length", "Length (cm)", 100],
  ["width", "Width (cm)", 100],
  ["height", "Height (cm)", 100],
  ["weight", "Weight", 96],
  ["unit", "Unit", 68],
  ["reference", "Reference", 130],
];
