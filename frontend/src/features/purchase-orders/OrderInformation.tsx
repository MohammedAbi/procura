import { confirmAction } from "../../components/ui/confirmAction";
import { FieldHint } from "../../components/ui/FieldHint";
import { DocumentLanguage } from "../../components/ui/DocumentLanguage";
import { useMutation } from "@tanstack/react-query";
import { api } from "../../services/http";
import { useSettings, mainAddress } from "../../app/config/company";
import type { ReactNode } from "react";
import { approvals, type Supplier } from "../registers/suppliers";
import { SupplierDialog } from "../registers/SupplierDialog";
import { useSession } from "../../app/providers/session";
import type { SupplierOption } from "../registers/suppliers";
import type { Lookups } from "./api";
import { useState } from "react";
import { useFormContext, useWatch } from "react-hook-form";
import { Search } from "lucide-react";
import { categories } from "./catalogue";
import { currencies } from "../registers/exchangeRates";
import { money, type Order } from "./orders";

const flags = {
  beforeApproval: "Already Ordered",
  recurring: "Recurring Order",

  investment: "Investment (Requires CAR)",
  direct: "Direct Print",
} as const;

export function OrderInformation({
  options,
  children,
  hasQuoteFiles,
}: {
  options: Lookups;
  children: ReactNode;
  hasQuoteFiles: boolean;
}) {
  const departments = options.departments.map((d) => d.name);
  const directory = options.suppliers;
  const [editor, openSupplier] = useState<Supplier | "new">();
  const details = useMutation({
    mutationFn: async (id: number) =>
      (await api<{ data: Supplier }>("/suppliers/" + id)).data,
    onSuccess: (record) => openSupplier(record),
  });
  const { user } = useSession();
  const manage = user.permissions.includes("suppliers.manage");
  const { register, setValue, getValues, control } = useFormContext<Order>();
  const [showOffer] = useState(() =>
    Boolean(
      hasQuoteFiles ||
      getValues("quotationReference") ||
      getValues("quotationDate"),
    ),
  );
  const [showExtra] = useState(() =>
    getValues(["beforeApproval", "recurring", "investment", "direct"]).some(
      Boolean,
    ),
  );
  const chosen = useWatch({ control, name: "requestedApproverId" });
  const available = options.approvers.filter(
    (a) => a.username !== getValues("creator"),
  );
  const [lookup, toggle] = useState(false);
  const [recharge, recurring, investment, before] = useWatch({
    control,
    name: ["rechargeable", "recurring", "investment", "beforeApproval"],
  });
  const [customerId, customer] = useWatch({
    control,
    name: ["customerId", "customer"],
  });
  const [quotationId, storedQuotation] = useWatch({
    control,
    name: ["customerQuotationId", "customerQuotation"],
  });
  const quotations = options.customerQuotations.filter(
    (q) => !customerId || q.customerId === customerId,
  );
  const english = useWatch({ control, name: "english" });
  const ourReference = useWatch({ control, name: "ourReference" });
  const category = useWatch({ control, name: "category" });
  const department = useWatch({ control, name: "department" });
  const centre = useWatch({ control, name: "centre" });
  const centres =
    options.departments.find(
      (d) => d.name.toLowerCase() === department.trim().toLowerCase(),
    )?.costCentres ?? [];
  const [messageError, setMessageError] = useState(false);
  const company = useWatch({ control, name: "supplier" });
  const selected = directory.find((s) => s.name === company);
  const companyQuery = useSettings("company");
  const docsQuery = useSettings("documents");
  const profile = companyQuery.data?.value;
  const docs = docsQuery.data?.value;
  const supplierMessages = docs
    ? {
        "English template": docs.en.message,
        "Norwegian template": docs.nb.message,
      }
    : {};
  const addresses: Record<string, string> = {
    ...(profile
      ? {
          "Main laboratory": mainAddress(profile),
          ...Object.fromEntries(
            profile.locations.map((row) => [row.label, row.address]),
          ),
        }
      : {}),
    ...Object.fromEntries(
      (selected?.addresses ?? []).map((a) => [a.label, a.address]),
    ),
  };
  const location = useWatch({ control, name: "location" });
  const [previousSupplier, rememberSupplier] = useState(() =>
    getValues("supplier"),
  );
  async function applySupplier(item: SupplierOption) {
    const old = previousSupplier;
    if (
      old &&
      old !== item.name &&
      (hasQuoteFiles ||
        getValues("quotationReference") ||
        getValues("quotationDate")) &&
      !(await confirmAction(
        "Change supplier?",
        "Change supplier from " +
          old +
          " to " +
          item.name +
          "? Existing supplier quote details and attachments will be kept. Review or replace them before submitting.",
        "Change Supplier",
      ))
    ) {
      setValue("supplier", old, { shouldDirty: true });
      toggle(false);
      return;
    }
    rememberSupplier(item.name);
    setValue("supplier", item.name, { shouldDirty: true });
    const contact = item.contacts[0];
    setValue("supplierRef", contact?.name ?? "");
    setValue("contact", contact?.name ?? "");
    setValue("email", contact?.email || item.email);
    if (!getValues("lines").length) setValue("currency", item.currency);
    if (item.deliveryDays !== null && !getValues("delivery")) {
      const date = new Date();
      date.setDate(date.getDate() + item.deliveryDays);
      setValue(
        "delivery",
        new Intl.DateTimeFormat("sv-SE", { timeZone: "Europe/Oslo" }).format(
          date,
        ),
      );
    }
    toggle(false);
  }
  function choose(name: string) {
    if (!name.trim()) return;
    const item =
      directory.find(
        (s) => s.name.toLowerCase() === name.trim().toLowerCase(),
      ) ??
      directory.find((s) =>
        [s.number, s.organization].some(
          (v) => v.toLowerCase() === name.trim().toLowerCase(),
        ),
      );
    if (item) applySupplier(item);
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
          {companyQuery.error && (
            <p role="alert">{companyQuery.error.message}</p>
          )}
          <div className="fields">
            <div className="wide">
              <label htmlFor="company">Company (required for approval)</label>
              <div className="flex flex-wrap gap-1">
                <input
                  className="flex-[1_1_8rem]"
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
                {selected && (
                  <button
                    type="button"
                    className="shrink-0 whitespace-nowrap"
                    disabled={details.isPending}
                    onClick={() => details.mutate(selected.id)}
                  >
                    Supplier Details
                  </button>
                )}
              </div>
              {details.error && <p role="alert">{details.error.message}</p>}
              {selected && selected.approvalStatus !== "APPROVED" && (
                <p role="status">
                  {approvals[selected.approvalStatus]} · Supplier approval
                  required before submission.
                </p>
              )}
              {lookup && (
                <select
                  aria-label="Select supplier"
                  size={4}
                  onChange={(e) => choose(e.target.value)}
                  defaultValue=""
                >
                  {directory.map((d) => (
                    <option key={d.name} value={d.name}>
                      {d.name} · {d.number} · {d.organization} ·{" "}
                      {approvals[d.approvalStatus]}
                    </option>
                  ))}
                </select>
              )}
              <details>
                <summary>Cannot find the supplier?</summary>
                {manage ? (
                  <button type="button" onClick={() => openSupplier("new")}>
                    New Supplier
                  </button>
                ) : (
                  "Contact purchasing to register a supplier."
                )}{" "}
                Leave the company blank to save an incomplete draft.
              </details>
              {editor && (
                <SupplierDialog
                  record={editor === "new" ? undefined : editor}
                  close={(saved) => {
                    openSupplier(undefined);
                    if (!saved) return;
                    if (editor === "new") applySupplier(saved);
                    else if (company === editor.name)
                      setValue("supplier", saved.name, { shouldDirty: true });
                  }}
                />
              )}
            </div>
            <div className="grid min-w-0 items-start gap-2 min-[571px]:row-span-3 min-[571px]:grid-rows-subgrid">
              <label>
                Supplier Contact Person
                <input
                  list="supplier-contacts"
                  {...register("contact", {
                    onChange: (e) => {
                      const contact = selected?.contacts.find(
                        (c) => c.name === e.target.value,
                      );
                      if (contact)
                        setValue(
                          "email",
                          contact.email || selected?.email || "",
                        );
                    },
                  })}
                />
                <datalist id="supplier-contacts">
                  {selected?.contacts.map((c, i) => (
                    <option key={i} value={c.name}>
                      {c.email}
                    </option>
                  ))}
                </datalist>
              </label>
              {field("email", "Email", "email")}
              {field("supplierRef", "Supplier Reference")}
            </div>
            <div className="grid min-w-0 items-start gap-2 min-[571px]:row-span-5 min-[571px]:grid-rows-subgrid">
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
                  {location && !Object.hasOwn(addresses, location) && (
                    <option>{location}</option>
                  )}
                  {Object.keys(addresses).map((a) => (
                    <option key={a}>{a}</option>
                  ))}
                </select>
              </label>
              {field("address", "Delivery Address")}
              {field("shipping", "Shipping Method")}
              {field("delivery", "Expected Delivery Date", "date")}
              <label>
                Currency
                <select {...register("currency")}>
                  {Object.keys(currencies).map((c) => (
                    <option key={c}>{c}</option>
                  ))}
                </select>
              </label>
            </div>
          </div>
          <details open={showOffer} className="mt-2">
            <summary>
              Supplier quotation number, date and PDF (optional)
            </summary>
            <div className="fields mt-2">
              <label>
                Supplier Quotation Number
                <input
                  maxLength={150}
                  aria-describedby="po-hint-quotationReference"
                  {...register("quotationReference")}
                />
                <FieldHint id="po-hint-quotationReference">
                  Copy the number from the supplier’s offer.
                </FieldHint>
              </label>
              {field("quotationDate", "Supplier Quotation Date", "date")}
            </div>
            <p className="text-support">
              The number and date appear on the supplier PDF.
            </p>
            {children}
          </details>
        </fieldset>
        <fieldset>
          <legend>Internal Information</legend>
          <div className="fields">
            <div className="grid min-w-0 items-start gap-2 min-[571px]:row-span-3 min-[571px]:grid-rows-subgrid">
              <label>
                Department
                <input
                  list="departments"
                  {...register("department", {
                    onChange: () =>
                      setValue("centre", "", { shouldDirty: true }),
                  })}
                />
              </label>
              <datalist id="departments">
                {departments.map((d) => (
                  <option key={d}>{d}</option>
                ))}
              </datalist>
              {(!!user.generalApprovers?.length || !!chosen) && (
                <label>
                  Approver (optional)
                  <select
                    {...register("requestedApproverId", {
                      setValueAs: (v) => (v ? Number(v) : null),
                    })}
                  >
                    <option value="">
                      {user.generalApprovers?.length
                        ? "Any general approver"
                        : "Department approval"}
                    </option>
                    {chosen && !available.some((a) => a.id === chosen) && (
                      <option value={chosen}>
                        {getValues("requestedApprover")} (unavailable)
                      </option>
                    )}
                    {available.map((a) => (
                      <option key={a.id} value={a.id}>
                        {a.displayName} · {a.username} ·{" "}
                        {a.approvalLimitNok
                          ? money.format(Number(a.approvalLimitNok)) +
                            " NOK excl. VAT"
                          : "Unlimited"}
                      </option>
                    ))}
                  </select>
                  <span className="text-support text-secondary">
                    {chosen && !available.some((a) => a.id === chosen)
                      ? "This reviewer is unavailable. Clear the selection or choose an eligible reviewer."
                      : chosen
                        ? "Only this person can approve. Other general approvers can return it for correction."
                        : "Any independent reviewer with a sufficient NOK limit can approve."}
                  </span>
                </label>
              )}
              <label>
                Cost Centre
                <select {...register("centre")}>
                  <option value="">No cost centre</option>
                  {centre && !centres.some((c) => c.code === centre) && (
                    <option value={centre}>{centre} (unavailable)</option>
                  )}
                  {centres.map((c) => (
                    <option key={c.code} value={c.code}>
                      {c.name === c.code ? c.code : c.code + " · " + c.name}
                    </option>
                  ))}
                </select>
              </label>
            </div>
            <div className="grid min-w-0 items-start gap-2 min-[571px]:row-span-3 min-[571px]:grid-rows-subgrid">
              <label>
                Product Category (required for approval)
                <select {...register("category")}>
                  <option value="">Select category</option>
                  {[...new Set([...categories, category])]
                    .filter(Boolean)
                    .map((c) => (
                      <option key={c}>{c}</option>
                    ))}
                </select>
              </label>
              {field("requested", "Requested By")}
              {!recharge && field("project", "Project Number")}
            </div>
            <label className="wide">
              Internal LIMS Job Numbers
              <textarea
                rows={1}
                id="job-entry"
                aria-describedby="po-jobs-help"
                placeholder="2026-07956, 2026-07957"
                {...register("job")}
              />
              <FieldHint id="po-jobs-help">
                Separate numbers with commas or new lines. Internal only.
              </FieldHint>
            </label>
          </div>
        </fieldset>
      </div>
      <div>
        <fieldset>
          <legend>Order References (visible to supplier)</legend>
          <div className="fields">
            <div className="grid min-w-0 content-start gap-2">
              <DocumentLanguage
                value={english ? "en" : "nb"}
                change={(lang) =>
                  setValue("english", lang === "en", { shouldDirty: true })
                }
              />
              <div>
                <label htmlFor="our-contact">Our Contact Person</label>
                <div className="flex gap-1">
                  <input
                    id="our-contact"
                    maxLength={150}
                    placeholder="Contact name"
                    aria-describedby="po-hint-ourReference"
                    {...register("ourReference")}
                  />
                  {getValues("status") === "DRAFT" && (
                    <button
                      type="button"
                      disabled={!!ourReference}
                      className="shrink-0 whitespace-nowrap"
                      onClick={() =>
                        setValue("ourReference", user.displayName, {
                          shouldDirty: true,
                        })
                      }
                    >
                      Use my name
                    </button>
                  )}
                </div>
                <FieldHint id="po-hint-ourReference">
                  Who should the supplier contact here?
                </FieldHint>
              </div>
            </div>
            <label>
              Supplier-visible LIMS Number (optional)
              <input
                maxLength={80}
                placeholder="2026-07956"
                aria-describedby="po-hint-supplierLimsNumber"
                {...register("supplierLimsNumber")}
              />
              <FieldHint id="po-hint-supplierLimsNumber">
                Enter only a job number the supplier may see.
              </FieldHint>
            </label>
          </div>
        </fieldset>
        <fieldset>
          <legend>Order Description and Message (visible to supplier)</legend>
          <label>
            Order Description (required for approval, visible to supplier)
            <textarea
              rows={2}
              maxLength={4000}
              aria-describedby="po-hint-description"
              {...register("description")}
            />
            <FieldHint id="po-hint-description">
              Describe what you need. Leave confidential customer names out of
              this field and the order lines.
            </FieldHint>
          </label>
          <label>
            Visible to the supplier
            <textarea
              rows={2}
              maxLength={4000}
              {...register("message", {
                onChange: () => setMessageError(false),
              })}
            />
            {messageError && (
              <span role="alert">
                The combined message would exceed 4,000 characters. Shorten the
                message before inserting the template.
              </span>
            )}
          </label>
          <div className="flex flex-wrap gap-1">
            {docsQuery.error && <p role="alert">{docsQuery.error.message}</p>}
            {Object.entries(supplierMessages).map(([name, text]) => (
              <button
                key={name}
                type="button"
                onClick={() => {
                  const combined = [getValues("message"), text]
                    .filter(Boolean)
                    .join("\n");
                  setMessageError(combined.length > 4000);
                  if (combined.length <= 4000)
                    setValue("message", combined, { shouldDirty: true });
                }}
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
                rows={4}
                required={before}
                aria-describedby="po-hint-justification"
                {...register("justification")}
              />
              <FieldHint id="po-hint-justification">
                Explain why the purchase is needed and any urgency or
                exceptions.
              </FieldHint>
            </label>
          </fieldset>
          <fieldset>
            <legend>Control Flags</legend>
            <label className="flag">
              <input type="checkbox" {...register("rechargeable")} />
              Recharge to Customer
            </label>
            <details open={showExtra}>
              <summary>
                Already ordered, recurring, investment and print
              </summary>
              {Object.entries(flags).map(([key, label]) => (
                <label className="flag" key={key}>
                  <input
                    type="checkbox"
                    {...register(key as keyof typeof flags)}
                  />
                  {label}
                </label>
              ))}
            </details>
          </fieldset>
        </div>
        {recharge && (
          <fieldset>
            <legend>Customer Recharge</legend>
            <p className="text-support">
              Internal only. Choose an accepted quotation to fill the customer
              and reference.
            </p>
            <div className="fields">
              <label className="wide">
                Accepted Customer Quotation (internal, optional)
                <select
                  value={quotationId ?? ""}
                  onChange={async (e) => {
                    const quote = quotations.find(
                      (q) => q.id === Number(e.target.value),
                    );
                    const previous = quotations.find(
                      (q) => q.id === quotationId,
                    );
                    const reference = getValues("customerReference");
                    const target = options.customers.find(
                      (c) => c.id === quote?.customerId,
                    );
                    if (quote && !target) return;
                    if (
                      quote &&
                      reference &&
                      reference !== previous?.reference &&
                      reference !== quote.reference &&
                      !(await confirmAction(
                        "Replace customer reference?",
                        "Replace the customer reference with the one from this quotation?",
                        "Replace Reference",
                      ))
                    )
                      return;
                    setValue("customerQuotationId", quote?.id ?? null, {
                      shouldDirty: true,
                    });
                    setValue(
                      "customerQuotation",
                      quote
                        ? { number: quote.number, revision: quote.revision }
                        : null,
                    );
                    if (quote && target) {
                      setValue("customerId", target.id, { shouldDirty: true });
                      setValue("customer", target.name, { shouldDirty: true });
                      setValue("customerReference", quote.reference, {
                        shouldDirty: true,
                      });
                    } else if (reference === previous?.reference) {
                      setValue("customerReference", "", { shouldDirty: true });
                    }
                  }}
                >
                  <option value="">
                    {quotations.length
                      ? "No quotation linked"
                      : "No accepted quotations"}
                  </option>
                  {quotationId &&
                    storedQuotation &&
                    !quotations.some((q) => q.id === quotationId) && (
                      <option value={quotationId}>
                        {storedQuotation.number} · Rev.{" "}
                        {storedQuotation.revision}
                      </option>
                    )}
                  {quotations.map((q) => (
                    <option key={q.id} value={q.id}>
                      {q.number} · Rev. {q.revision} ·{" "}
                      {
                        options.customers.find((c) => c.id === q.customerId)
                          ?.name
                      }
                    </option>
                  ))}
                </select>
              </label>
              <label className="wide">
                Customer (required for approval)
                <select
                  value={customerId ?? ""}
                  onChange={(e) => {
                    const selected = options.customers.find(
                      (c) => c.id === Number(e.target.value),
                    );
                    setValue("customerQuotation", null);
                    setValue("customerQuotationId", null, {
                      shouldDirty: true,
                    });
                    setValue("customerReference", "", {
                      shouldDirty: true,
                    });
                    setValue("customerId", selected?.id ?? null, {
                      shouldDirty: true,
                    });
                    setValue("customer", selected?.name ?? "", {
                      shouldDirty: true,
                    });
                  }}
                >
                  <option value="">
                    {!customerId && customer
                      ? customer + " (saved name)"
                      : "Select customer"}
                  </option>
                  {customerId &&
                    !options.customers.some((c) => c.id === customerId) && (
                      <option value={customerId}>{customer} (inactive)</option>
                    )}
                  {options.customers.map((c) => (
                    <option key={c.id} value={c.id}>
                      {c.number} ·{" "}
                      {c.id === customerId && customer ? customer : c.name}
                    </option>
                  ))}
                </select>
              </label>
              {field("customerReference", "Customer Reference")}
              {field("project", "Project Number")}
            </div>
          </fieldset>
        )}
        {recurring && (
          <fieldset>
            <legend>Recurring Order</legend>
            <div className="fields">
              {field("frequency", "Frequency")}
              <div className="grid min-w-0 content-start gap-2">
                {field("start", "Start Date", "date")}
                {field("end", "End Date", "date")}
              </div>
            </div>
          </fieldset>
        )}
        {investment && (
          <fieldset>
            <legend>Investment</legend>
            <div className="fields">
              {field("car", "CAR Reference (required for approval)")}
            </div>
          </fieldset>
        )}
      </div>
    </div>
  );
}
