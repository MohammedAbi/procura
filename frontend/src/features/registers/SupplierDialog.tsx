import { Spinner } from "../../components/ui/Spinner";
import { confirmDiscard } from "../../components/ui/confirmAction";
import { useEffect, useRef } from "react";
import { createPortal } from "react-dom";
import { useFieldArray, useForm, useWatch } from "react-hook-form";
import { useMutation } from "@tanstack/react-query";
import {
  invoiceFormats,
  vatOptions,
  decisionText,
  lastUpdate,
  empty,
  write,
  type Company,
  type Supplier,
} from "./suppliers";
import { useSession } from "../../app/providers/session";
import "./registers.css";

import { saveCustomer, type Customer, type CustomerFields } from "./customers";
type DialogProps<T> = { record?: T; close: (saved?: T) => void };
export function SupplierDialog(props: DialogProps<Supplier>) {
  return <CompanyDialog {...props} kind="Supplier" />;
}
export function CustomerDialog(props: DialogProps<Customer>) {
  return <CompanyDialog {...props} kind="Customer" />;
}
type FormFields = Company &
  Pick<CustomerFields, "limsReference" | "invoiceAddress">;
function CompanyDialog(
  props:
    | (DialogProps<Supplier> & { kind: "Supplier" })
    | (DialogProps<Customer> & { kind: "Customer" }),
) {
  const { record, close, kind } = props;
  const customer = kind === "Customer";
  const ref = useRef<HTMLDialogElement>(null);
  const canEdit = useSession().user.permissions.includes(
    customer ? "customers.manage" : "suppliers.manage",
  );
  const initial: FormFields = {
    ...empty,
    invoiceAddress: "",
    limsReference: "",
  };
  const defaults = record
    ? Object.fromEntries(
        Object.keys(initial).map((k) => [
          k,
          k in record
            ? record[k as keyof typeof record]
            : initial[k as keyof FormFields],
        ]),
      )
    : initial;
  const {
    register,
    control,
    handleSubmit,
    formState: { isDirty },
  } = useForm<FormFields>({ defaultValues: defaults });
  const [vat, country, org] = useWatch({
    control,
    name: ["vatRegistered", "country", "organization"],
  });
  const norway = /^(NO|NOR|Norway|Norge|Noreg)$/i.test(country?.trim());
  const digits = org?.replace(/\s/g, "");
  const contacts = useFieldArray({ control, name: "contacts" });
  const addresses = useFieldArray({ control, name: "addresses" });
  const save = useMutation({
    mutationFn: async ({
      invoiceAddress,
      limsReference,
      deliveryDays,
      ...common
    }: FormFields) => {
      const version = record ? { version: record.version } : {};
      if (props.kind === "Customer") {
        const saved = await saveCustomer(record?.id, {
          ...common,
          invoiceAddress,
          limsReference,
          ...version,
        });
        props.close(saved);
      } else {
        const saved = await write(record ? "/" + record.id : "", {
          ...common,
          deliveryDays,
          ...version,
        });
        props.close(saved);
      }
    },
  });
  useEffect(() => {
    const el = ref.current!;
    el.showModal();
    return () => el.close();
  }, []);
  async function dismiss() {
    if (
      !save.isPending &&
      (!isDirty || (await confirmDiscard(kind.toLowerCase())))
    )
      close();
  }
  return createPortal(
    <dialog
      ref={ref}
      className="supplier-dialog register"
      aria-labelledby="company-dialog-title"
      onCancel={(e) => {
        e.preventDefault();
        dismiss();
      }}
      onKeyDown={(e) => {
        e.stopPropagation();
        if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === "s") {
          e.preventDefault();
          if (canEdit && !save.isPending)
            ref.current?.querySelector("form")?.requestSubmit();
        }
      }}
    >
      <form
        className="flex max-h-[94dvh] flex-col"
        onSubmit={(e) => {
          e.stopPropagation();
          if (canEdit && !save.isPending)
            void handleSubmit((data) => save.mutate(data))(e);
          else e.preventDefault();
        }}
      >
        <header className="bar">
          <h1 id="company-dialog-title">
            {record
              ? (canEdit ? "Edit" : "View") + " " + kind + " · " + record.number
              : "New " + kind}
          </h1>
          {record && (
            <span className="text-support">
              {record && "createdAt" in record && (
                <>
                  Created ·{" "}
                  {lastUpdate({
                    updatedAt: record.createdAt,
                    updatedBy: record.createdBy,
                  })}{" "}
                  ·{" "}
                </>
              )}
              Last updated · {lastUpdate(record)}
            </span>
          )}
          <span className="ml-auto">
            {record
              ? record.active
                ? "Active"
                : "Inactive"
              : "Number assigned on save"}
          </span>
        </header>
        <div className="overflow-auto p-3">
          <fieldset
            disabled={!canEdit || save.isPending}
            className="grid gap-3"
          >
            <div className="entry">
              <label>
                Company Name *
                <input
                  required
                  maxLength={150}
                  pattern=".*\S.*"
                  {...register("name")}
                />
              </label>
              <label>
                Organization Number
                <input maxLength={50} {...register("organization")} />
              </label>
              <label>
                Address
                <input maxLength={300} {...register("address")} />
              </label>
              <label>
                Postal Code
                <input maxLength={20} {...register("postalCode")} />
              </label>
              <label>
                City
                <input maxLength={100} {...register("city")} />
              </label>
              <label>
                Country
                <input
                  required={vat === "YES"}
                  maxLength={100}
                  {...register("country")}
                />
              </label>
              <label>
                Telephone
                <input type="tel" maxLength={40} {...register("telephone")} />
              </label>
              <label>
                Email
                <input type="email" maxLength={254} {...register("email")} />
              </label>
              <label>
                Website
                <input
                  type="url"
                  placeholder="https://"
                  pattern="https?://.+"
                  maxLength={500}
                  {...register("website")}
                />
              </label>
              <label>
                Default Currency
                <select {...register("currency")}>
                  {["NOK", "EUR", "USD", "GBP", "SEK", "DKK"].map((c) => (
                    <option key={c}>{c}</option>
                  ))}
                </select>
              </label>
              <label>
                Payment Terms
                <input maxLength={120} {...register("paymentTerms")} />
              </label>
              {customer ? (
                <label>
                  LIMS Reference
                  <input maxLength={100} {...register("limsReference")} />
                </label>
              ) : (
                <label>
                  Delivery Time (days)
                  <input
                    type="number"
                    min={0}
                    max={3650}
                    {...register("deliveryDays", {
                      setValueAs: (v) =>
                        v === "" || v == null ? null : Number(v),
                    })}
                  />
                </label>
              )}
            </div>
            <section>
              <h2>{customer ? "VAT" : "VAT and supplier approval"}</h2>
              <div className="entry">
                <label>
                  VAT Registered
                  <select {...register("vatRegistered")}>
                    {Object.entries(vatOptions).map(([k, v]) => (
                      <option key={k} value={k}>
                        {v}
                      </option>
                    ))}
                  </select>
                </label>
                <label>
                  VAT Registration Number
                  {vat === "YES" && !norway ? (
                    <input
                      key="manual"
                      required
                      maxLength={50}
                      {...register("vatNumber")}
                    />
                  ) : (
                    <input
                      key="auto"
                      readOnly
                      placeholder={
                        vat === "YES" ? "Enter 9 organization digits" : "—"
                      }
                      value={
                        vat === "YES" && /^\d{9}$/.test(digits)
                          ? "NO" + digits + "MVA"
                          : ""
                      }
                    />
                  )}
                </label>
                {props.kind === "Supplier" && (
                  <div className="break-words sm:col-span-2">
                    Approval ·{" "}
                    {props.record
                      ? decisionText(props.record)
                      : "Pending Approval"}
                  </div>
                )}
              </div>
            </section>
            <section>
              <h2>Invoicing</h2>
              {customer && (
                <label className="mb-2">
                  Invoice Address
                  <textarea
                    rows={2}
                    maxLength={500}
                    {...register("invoiceAddress")}
                  />
                </label>
              )}
              <div className="entry">
                <label>
                  Preferred Invoice Format
                  <select {...register("invoiceFormat")}>
                    {Object.entries(invoiceFormats).map(([value, label]) => (
                      <option key={value} value={value}>
                        {label}
                      </option>
                    ))}
                  </select>
                </label>
                <label>
                  PDF Invoice Email
                  <input
                    type="email"
                    maxLength={254}
                    {...register("invoiceEmail")}
                  />
                </label>
                <label>
                  Electronic Address (e.g. Peppol ID)
                  <input maxLength={150} {...register("electronicAddress")} />
                </label>
                <label>
                  Invoice Reference
                  <input maxLength={150} {...register("invoiceReference")} />
                </label>
              </div>
              <label className="mt-2 flex! items-center gap-2!">
                <input
                  className="h-4! w-4 accent-ink"
                  type="checkbox"
                  {...register("requiresPoNumber")}
                />
                PO number required on invoices
              </label>
            </section>
            <section>
              <h2>Contacts</h2>
              {contacts.fields.map((c, i) => (
                <div key={c.id} className="entry mb-2">
                  <label>
                    Contact Name
                    <input
                      required
                      maxLength={150}
                      {...register(`contacts.${i}.name`)}
                    />
                  </label>
                  <label>
                    Contact Email
                    <input
                      type="email"
                      maxLength={254}
                      {...register(`contacts.${i}.email`)}
                    />
                  </label>
                  <label>
                    Contact Telephone
                    <input
                      maxLength={40}
                      {...register(`contacts.${i}.telephone`)}
                    />
                  </label>
                  {canEdit && (
                    <button type="button" onClick={() => contacts.remove(i)}>
                      Remove Contact
                    </button>
                  )}
                </div>
              ))}
              {canEdit ? (
                <button
                  type="button"
                  disabled={contacts.fields.length >= 30}
                  onClick={() =>
                    contacts.append({ name: "", email: "", telephone: "" })
                  }
                >
                  Add Contact
                </button>
              ) : (
                !contacts.fields.length && "None"
              )}
            </section>
            <section>
              <h2>Delivery Addresses</h2>
              {addresses.fields.map((a, i) => (
                <div className="entry mb-2" key={a.id}>
                  <label>
                    Location
                    <input
                      required
                      maxLength={100}
                      {...register(`addresses.${i}.label`)}
                    />
                  </label>
                  <label className="sm:col-span-2">
                    Delivery Address
                    <input
                      required
                      maxLength={500}
                      {...register(`addresses.${i}.address`)}
                    />
                  </label>
                  {canEdit && (
                    <button type="button" onClick={() => addresses.remove(i)}>
                      Remove Address
                    </button>
                  )}
                </div>
              ))}
              {canEdit ? (
                <button
                  type="button"
                  disabled={addresses.fields.length >= 30}
                  onClick={() => addresses.append({ label: "", address: "" })}
                >
                  Add Address
                </button>
              ) : (
                !addresses.fields.length && "None"
              )}
            </section>
            <label>
              Comments
              <textarea rows={2} maxLength={4000} {...register("comments")} />
            </label>
          </fieldset>
        </div>
        <footer className="bar justify-end">
          {save.error && (
            <span role="alert" className="mr-auto">
              {save.error.message}
            </span>
          )}
          {canEdit && (
            <button disabled={save.isPending} className="font-semibold">
              {save.isPending ? <Spinner label="Saving" /> : "Save " + kind}
            </button>
          )}
          <button type="button" disabled={save.isPending} onClick={dismiss}>
            Close
          </button>
        </footer>
      </form>
    </dialog>,
    document.body,
  );
}
