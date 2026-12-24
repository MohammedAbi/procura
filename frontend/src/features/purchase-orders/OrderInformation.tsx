import { useState } from "react";
import { useFormContext, useWatch } from "react-hook-form";
import { Search } from "lucide-react";
import { directory, departments, categories } from "./mockOrders";
import { rates } from "./pricing";
import type { Order } from "./orders";

const addresses = {
  "Main laboratory": "Prøveveien 12, 4021 Stavanger, Norway",
  "Receiving dock": "Prøveveien 12, Gate B, 4021 Stavanger, Norway",
};
const flags = {
  rechargeable: "Recharge to Customer",
  beforeApproval: "Ordered Before Approval",
  recurring: "Recurring Order",
  english: "English Recipient",
  investment: "Investment (Requires CAR)",
  direct: "Direct Print",
} as const;

function Jobs() {
  const { setValue, control } = useFormContext<Order>();
  const jobs = useWatch({ control, name: "job" }).split(", ").filter(Boolean);
  const [input, set] = useState("");
  function add() {
    if (input.trim()) {
      setValue("job", [...new Set([...jobs, input.trim()])].join(", "), {
        shouldDirty: true,
      });
      set("");
    }
  }
  return (
    <div className="wide">
      <label htmlFor="job-entry">LIMS Job Numbers</label>
      <div className="flex flex-wrap gap-1">
        {jobs.map((j) => (
          <button
            key={j}
            type="button"
            aria-label={"Remove " + j}
            onClick={() =>
              setValue("job", jobs.filter((v) => v !== j).join(", "), {
                shouldDirty: true,
              })
            }
          >
            {j} ×
          </button>
        ))}
        <input
          id="job-entry"
          className="flex-1"
          value={input}
          onChange={(e) => set(e.target.value)}
          onKeyDown={(e) => {
            if (e.key === "Enter") {
              e.preventDefault();
              add();
            }
          }}
        />
        <button type="button" onClick={add}>
          Add Job
        </button>
      </div>
    </div>
  );
}
export function OrderInformation() {
  const { register, setValue, getValues, control } = useFormContext<Order>();
  const [lookup, toggle] = useState(false);
  const [recharge, recurring, investment, before] = useWatch({
    control,
    name: ["rechargeable", "recurring", "investment", "beforeApproval"],
  });
  function choose(name: string) {
    const item = directory.find((d) =>
      [d.name, d.number, d.organization].includes(name),
    );
    if (!item) return;
    setValue("supplier", item.name, { shouldDirty: true });
    setValue("supplierRef", item.contact);
    setValue("contact", item.contact);
    setValue("email", item.email);
    if (!getValues("lines").length) setValue("currency", item.currency);
    toggle(false);
  }
  function field(key: keyof Order, label: string, type = "text") {
    return (
      <label>
        {label}
        <input type={type} {...register(key)} />
      </label>
    );
  }
  return (
    <div className="information">
      <div>
        <fieldset>
          <legend>Supplier Information</legend>
          <div className="fields">
            <div className="wide">
              <label htmlFor="company">Company</label>
              <div className="flex gap-1">
                <input
                  id="company"
                  list="directory"
                  placeholder="Name, supplier number or organization number"
                  {...register("supplier", {
                    onChange: (e) => choose(e.target.value),
                  })}
                />
                <datalist id="directory">
                  {directory.map((d) => (
                    <option key={d.number} value={d.name}>
                      {d.number} · {d.organization}
                    </option>
                  ))}
                </datalist>
                <button
                  type="button"
                  aria-label="Supplier lookup"
                  aria-expanded={lookup}
                  onClick={() => toggle(!lookup)}
                >
                  <Search size={16} />
                </button>
              </div>
              {lookup && (
                <select
                  aria-label="Select supplier"
                  size={4}
                  onChange={(e) => choose(e.target.value)}
                  defaultValue=""
                >
                  {directory.map((d) => (
                    <option key={d.name} value={d.name}>
                      {d.name} · {d.number} · {d.organization}
                    </option>
                  ))}
                </select>
              )}
              <details>
                <summary>Cannot find the supplier?</summary>Enter a supplier
                name for this draft. Supplier registration is unavailable in
                demo mode.
              </details>
            </div>
            <label>
              Delivery Location
              <select
                {...register("location", {
                  onChange: (e) => {
                    const address = Object.entries(addresses).find(
                      ([key]) => key === e.target.value,
                    );
                    if (address) setValue("address", address[1]);
                  },
                })}
              >
                <option value="">Select location</option>
                {Object.keys(addresses).map((a) => (
                  <option key={a}>{a}</option>
                ))}
              </select>
            </label>
            {field("address", "Delivery Address")}
            {field("shipping", "Shipping Method")}
            {field("supplierRef", "Supplier Reference")}
            {field("contact", "Contact Person")}
            {field("delivery", "Expected Delivery Date", "date")}
            {field("email", "Email", "email")}
            <label>
              Currency
              <select {...register("currency")}>
                {Object.keys(rates).map((c) => (
                  <option key={c}>{c}</option>
                ))}
              </select>
            </label>
          </div>
        </fieldset>
        <fieldset>
          <legend>Internal Information</legend>
          <div className="fields">
            <label>
              Department
              <input list="departments" {...register("department")} />
            </label>
            <datalist id="departments">
              {departments.map((d) => (
                <option key={d}>{d}</option>
              ))}
            </datalist>
            {field("centre", "Cost Centre")}
            <label>
              Product Category
              <select {...register("category")}>
                <option value="">Select category</option>
                {categories.map((c) => (
                  <option key={c}>{c}</option>
                ))}
              </select>
            </label>
            {field("requested", "Requested By")}
            <Jobs />
            {field("project", "Project Number")}
            {field("description", "Order Description")}
          </div>
        </fieldset>
      </div>
      <div>
        <fieldset>
          <legend>Message to Supplier (External)</legend>
          <label>
            Visible to the supplier
            <textarea rows={4} {...register("message")} />
          </label>
          <div className="flex flex-wrap gap-1">
            {Object.entries({
              "English template":
                "Please confirm receipt and expected delivery date.",
              "Norwegian template":
                "Vennligst bekreft mottak og forventet leveringsdato.",
            }).map(([name, text]) => (
              <button
                key={name}
                type="button"
                onClick={() =>
                  setValue(
                    "message",
                    [getValues("message"), text].filter(Boolean).join("\n"),
                    { shouldDirty: true },
                  )
                }
              >
                {name}
              </button>
            ))}
          </div>
        </fieldset>
        <div className="flags">
          <fieldset>
            <legend>Justification (Internal)</legend>
            <label>
              Internal use only{before ? " (required)" : ""}
              <textarea
                rows={8}
                required={before}
                {...register("justification")}
              />
            </label>
          </fieldset>
          <fieldset>
            <legend>Control Flags</legend>
            {Object.entries(flags).map(([key, label]) => (
              <label className="flag" key={key}>
                <input
                  type="checkbox"
                  {...register(key as keyof typeof flags)}
                />
                {label}
              </label>
            ))}
          </fieldset>
        </div>
        {(recharge || recurring || investment) && (
          <fieldset>
            <legend>Additional Information</legend>
            <div className="fields">
              {recharge && (
                <>
                  {field("customer", "Customer")}
                  {field("customerReference", "Customer Reference")}
                </>
              )}
              {recurring && (
                <>
                  {field("frequency", "Frequency")}
                  {field("start", "Start Date", "date")}
                  {field("end", "End Date", "date")}
                </>
              )}
              {investment && field("car", "CAR Reference")}
            </div>
          </fieldset>
        )}
        <div className="flex gap-2">
          {["Shipping Label", "Package Definition"].map((a) => (
            <button
              type="button"
              disabled
              key={a}
              title="Available with shipment management"
            >
              {a}
            </button>
          ))}
        </div>
      </div>
    </div>
  );
}
