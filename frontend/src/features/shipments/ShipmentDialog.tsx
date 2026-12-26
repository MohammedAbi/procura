import { lineSummary } from "../../utils/registration";
import { DecimalInput } from "../../components/ui/DecimalInput";
import { confirmDiscard } from "../../components/ui/confirmAction";
import { FieldHint } from "../../components/ui/FieldHint";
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
  repeatPackage,
  linkOrder,
  request,
  trackingSites,
  type Lookups,
  type Shipment,
  type Parcel,
  type Draft,
} from "./model";

export type Editor = { fromOrder?: number; source?: Shipment; copy?: boolean };
const hints: Partial<Record<keyof Draft, string>> = {
  carrier: "Enter the transport company, e.g. Bring.",
  method: "Enter the service, e.g. express or standard.",
  tracking: "Use the tracking code from the carrier.",
  description: "Describe what is in the shipment, e.g. six oil samples.",
  handling: "Include instructions for the carrier, e.g. keep upright.",
};
export function ShipmentDialog({
  source,
  fromOrder,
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
  const linked = options.orders.find((o) => o.id === fromOrder);
  const initialSupplier =
    linked && options.suppliers.find((s) => s.id === linked.supplierId);
  const [data, set] = useState<Draft>(() =>
    source
      ? fromRecord(source, !!copy)
      : {
          ...blank(),
          orderId: linked?.id ?? null,
          ...(initialSupplier ? recipient(initialSupplier) : {}),
          sender: company.name,
          senderAddress: mainAddress(company),
          departmentId: user.department.id,
        },
  );
  const contents = lineSummary(
    data.packages.map((p) => p.description),
    500,
  );
  const [showTracking, setShowTracking] = useState(
    () => !!(!copy && (source?.tracking || source?.shippingDate)),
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
  async function dismiss() {
    if (!save.isPending && (!dirty || (await confirmDiscard("shipment"))))
      close();
  }
  function field(
    key: Exclude<keyof Draft, "departmentId" | "orderId" | "packages">,
    label: string,
    max: number,
    type = "text",
  ) {
    const hint = hints[key];
    const hintId = hint ? "sh-hint-" + key : undefined;
    return (
      <label className="content-start">
        {label}
        {key === "cost" ? (
          <DecimalInput
            name={key}
            max={999999999999.99}
            value={data.cost}
            onValue={(cost) => update({ cost })}
          />
        ) : (
          <input
            aria-describedby={hintId}
            type={type}
            name={key}
            maxLength={max}
            value={data[key]}
            list={key === "carrier" ? "carriers" : undefined}

            onChange={(e) => update({ [key]: e.target.value })}
          />
        )}
        {hint && hintId && <FieldHint id={hintId}>{hint}</FieldHint>}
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
  const supplierRecipient = supplier && recipient(supplier);
  const recipientChanged =
    supplierRecipient &&
    (Object.keys(supplierRecipient) as (keyof typeof supplierRecipient)[]).some(
      (key) => data[key] !== supplierRecipient[key],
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
            {linked && (
              <p className="text-support">
                {linked.orderNumber} ·{" "}
                {initialSupplier
                  ? "Check the supplier address before dispatch."
                  : "Enter the recipient address."}{" "}
                Delivery does not record a PO receipt.
              </p>
            )}
            <div className="grid lg:grid-cols-2 gap-x-3 gap-y-2">
              <section className="min-w-0 border border-line p-3 lg:grid lg:row-span-6 lg:grid-rows-subgrid">
                <h2 className="lg:mb-0!">Recipient</h2>
                <div className="grid sm:grid-cols-2 gap-2 lg:row-span-5 lg:grid-rows-subgrid">
                  <div className="grid sm:col-span-2 sm:grid-cols-2 gap-x-2 gap-y-1 items-start">
                    <div
                      className={locked ? "sm:col-span-2 min-w-0" : "min-w-0"}
                    >
                      <label>
                        Purchase Order (optional)
                        <select
                          name="orderId"
                          value={data.orderId ?? ""}
                          onChange={(e) =>
                            update(
                              linkOrder(
                                data,
                                Number(e.target.value) || null,
                                options,
                              ),
                            )
                          }
                        >
                          <option value="">No purchase order</option>
                          {options.orders.map((o) => (
                            <option key={o.id} value={o.id}>
                              {o.orderNumber} ·{" "}
                              {
                                options.suppliers.find(
                                  (s) => s.id === o.supplierId,
                                )?.name
                              }
                            </option>
                          ))}
                          {source?.order &&
                            !options.orders.some(
                              (o) => o.id === source.orderId,
                            ) && (
                              <option value={source.orderId ?? ""}>
                                {source.order.orderNumber} (unavailable)
                              </option>
                            )}
                        </select>
                      </label>
                      {supplierRecipient && recipientChanged && !locked && (
                        <button
                          type="button"
                          className="mt-2"
                          onClick={() => update(supplierRecipient)}
                        >
                          Use PO supplier as recipient
                        </button>
                      )}
                    </div>
                    {!locked && (
                      <>
                        <label>
                          Recipient lookup
                          <select
                            value=""
                            onChange={(e) => {
                              const [group, id] = e.target.value.split(":");
                              const records =
                                group === "customer"
                                  ? options.customers
                                  : options.suppliers;
                              const found = records.find(
                                (r) => r.id === Number(id),
                              );
                              if (found) update(recipient(found));
                            }}
                          >
                            <option value="">Customer or supplier</option>
                            <optgroup label="Customers">
                              {options.customers.map((r) => (
                                <option key={r.id} value={"customer:" + r.id}>
                                  {r.name}
                                </option>
                              ))}
                            </optgroup>
                            <optgroup label="Suppliers and laboratories">
                              {options.suppliers.map((r) => (
                                <option key={r.id} value={"supplier:" + r.id}>
                                  {r.name}
                                </option>
                              ))}
                            </optgroup>
                          </select>
                        </label>
                        <p className="sm:col-span-2 text-support">
                          {supplier && data.company !== supplier.name
                            ? "Recipient differs from the PO supplier. Check the delivery address."
                            : "Select a saved recipient or enter a one-off address below."}
                        </p>
                      </>
                    )}
                  </div>
                  <div className="grid min-w-0 items-start content-start gap-2 sm:grid-rows-subgrid sm:row-span-4">
                    {field("company", "Company", 150)}
                    {field("contact", "Contact Person", 150)}
                    {field("telephone", "Telephone", 50)}
                    {field("email", "Email", 254, "email")}
                  </div>
                  <div className="grid min-w-0 items-start content-start gap-2 sm:grid-rows-subgrid sm:row-span-4">
                    {field("address", "Street Address", 300)}
                    {field("postalCode", "Postal Code", 24)}
                    {field("city", "City", 100)}
                    {field("country", "Country", 100)}
                  </div>
                </div>
              </section>
              <section className="min-w-0 border border-line p-3 lg:grid lg:row-span-6 lg:grid-rows-subgrid">
                <h2 className="flex flex-wrap items-center justify-between gap-1 lg:mb-0!">
                  Sender and Transport
                  {!locked && (
                    <button
                      type="button"
                      className="h-auto! border-0! px-0! text-support font-normal underline"
                      aria-expanded={showTracking}
                      onClick={() => setShowTracking(!showTracking)}
                    >
                      {showTracking
                        ? "Hide tracking and shipping date"
                        : "Show tracking and shipping date"}
                    </button>
                  )}
                </h2>
                <div className="grid sm:grid-cols-2 gap-2 lg:row-span-5 lg:grid-rows-subgrid">
                  <div className="grid min-w-0 items-start content-start gap-2 sm:grid-rows-subgrid sm:row-span-5">
                    <label>
                      Shipment Purpose
                      <select
                        name="purpose"
                        value={data.purpose}
                        onChange={(e) => update({ purpose: e.target.value })}
                      >
                        {[
                          "External Analysis",
                          "Sample Return",
                          "Equipment Calibration",
                          "Supplier Return",
                          "Customer Delivery",
                          "Documents",
                          "Other",
                        ].map((p) => (
                          <option key={p}>{p}</option>
                        ))}
                      </select>
                    </label>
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
                    {field("senderAddress", "Return Address", 600)}
                  </div>
                  <div className="grid min-w-0 items-start content-start gap-2 sm:grid-rows-subgrid sm:row-span-5">
                    {field("carrier", "Carrier", 100)}
                    <datalist id="carriers">
                      {[...trackingSites.keys()].map((name) => (
                        <option key={name}>{name}</option>
                      ))}
                    </datalist>
                    {field("method", "Shipping Method", 100)}
                    {field("expected", "Expected Delivery", 10, "date")}
                    {showTracking ? (
                      <>
                        {field("tracking", "Tracking Number", 150)}
                        {field("shippingDate", "Shipping Date", 10, "date")}
                      </>
                    ) : (
                      <p className="sm:row-span-2 text-support text-secondary">
                        You can enter tracking and the shipping date at
                        dispatch.
                      </p>
                    )}
                  </div>
                </div>
              </section>
            </div>
            <div className="grid items-start sm:grid-cols-2 gap-2">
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
              {!locked && (
                <>
                  <button
                    type="button"
                    disabled={
                      !data.packages.length || data.packages.length >= 50
                    }
                    onClick={() =>
                      update({
                        packages: [
                          ...data.packages,
                          repeatPackage(
                            data.packages[data.packages.length - 1]!,
                          ),
                        ],
                      })
                    }
                  >
                    Duplicate Last Package
                  </button>
                  <button
                    type="button"
                    disabled={!!data.description.trim() || !contents}
                    onClick={() => update({ description: contents })}
                  >
                    Use packages as contents
                  </button>
                </>
              )}
              <strong className="ml-auto">
                Total weight · {kg(data.packages)}
              </strong>
            </div>
            <p className="text-support">
              One row per package. Enter the item quantity and packed weight.
              All package fields appear on the packing list. Verify each weight.
              Duplicates start with blank IDs and references.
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
                            ) : numeric ? (
                              <DecimalInput
                                className="w-full text-right"
                                aria-label={label}
                                required={key === "quantity"}
                                places={
                                  key === "quantity"
                                    ? 0
                                    : key === "weight"
                                      ? 3
                                      : 2
                                }
                                min={
                                  key === "quantity"
                                    ? 1
                                    : key === "weight"
                                      ? 0.001
                                      : 0.01
                                }
                                max={
                                  key === "quantity"
                                    ? 1000000
                                    : key === "weight"
                                      ? 9999999.999
                                      : 999999.99
                                }
                                value={p[key] || ""}
                                onValue={(v) =>
                                  row(i, {
                                    [key]: key === "quantity" ? Number(v) : v,
                                  })
                                }
                              />
                            ) : (
                              <input
                                className="w-full"
                                aria-label={label}
                                maxLength={
                                  key === "description"
                                    ? 300
                                    : key === "sampleId"
                                      ? 150
                                      : 100
                                }
                                value={p[key]}
                                onChange={(e) =>
                                  row(i, { [key]: e.target.value })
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
            <details
              className="border border-line p-2"
              open={
                !!(!copy && (source?.cost || source?.comments || source?.lims))
              }
            >
              <summary className="cursor-pointer font-medium">
                Internal shipping cost, LIMS job numbers and comments
              </summary>
              <div className="grid items-start sm:grid-cols-2 gap-2">
                {field("cost", "Shipping Cost (internal)", 16)}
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
              <div className="grid items-start sm:grid-cols-2 gap-2">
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
            </details>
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
