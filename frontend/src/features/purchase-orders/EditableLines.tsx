import { lineSummary } from "../../utils/registration";
import { Spinner } from "../../components/ui/Spinner";
import { DecimalInput } from "../../components/ui/DecimalInput";
import { confirmAction } from "../../components/ui/confirmAction";
import { useState } from "react";
import {
  Controller,
  useFieldArray,
  useFormContext,
  useWatch,
} from "react-hook-form";
import { blankLine } from "./drafts";
import { date, money, type Order } from "./orders";
import { useRates, formatRate } from "../registers/exchangeRates";
import { useSettings } from "../../app/config/company";
import { totals, vatOptions } from "./pricing";

export function EditableLines({ readonly }: { readonly: boolean }) {
  const { control, register, getValues, setValue, formState } =
    useFormContext<Order>();
  const { fields, append, remove } = useFieldArray({ control, name: "lines" });
  const [lines, currency] = useWatch({ control, name: ["lines", "currency"] });
  const description = useWatch({ control, name: "description" });
  const summary = lineSummary(
    lines.filter((l) => !l.cancelled).map((l) => l.description),
  );
  const [selected, select] = useState<string[]>([]);
  const vat = useSettings("vat");
  const [discount, showDiscount] = useState(false);
  const hasDiscount = lines.some((l) => l.discount > 0);
  const visible = discount || hasDiscount;
  const packages = lines.some((l) => l.package);
  const last = Math.max(
    0,
    ...(formState.defaultValues?.lines ?? []).map((l) => l?.number ?? 0),
  );
  const firstNew = fields.findIndex((l) => !l.number);
  const indexes = fields.flatMap((f, i) =>
    selected.includes(f.id) ? [i] : [],
  );
  const saved = formState.defaultValues;
  const live =
    getValues("status") === "DRAFT" &&
    (!saved?.id || saved.currency !== currency || saved.rate == null);
  const query = useRates("", live);
  const rate = live
    ? Number(query.data?.rates.find((r) => r.currency === currency)?.rate) ||
      null
    : (saved?.rate ?? null);
  const period = live ? query.data?.month + "-01" : (saved?.rateDate ?? "");
  const sums = totals(lines, rate ?? 0);
  async function erase(all: boolean) {
    if (
      all &&
      !(await confirmAction(
        "Delete all order lines?",
        "This will clear every line in the order.",
        "Delete All",
      ))
    )
      return;
    remove(all ? undefined : indexes);
    select([]);
  }
  return (
    <section className="editor">
      <div className="line-tools">
        <button
          type="button"
          disabled={!indexes.length}
          onClick={() => erase(false)}
        >
          Delete Line
        </button>
        <button
          type="button"
          disabled={!fields.length}
          onClick={() => erase(true)}
        >
          Delete All
        </button>
        <button
          type="button"
          disabled={!vat.data}
          onClick={() =>
            append({
              ...blankLine(currency),
              vatCode: vat.data?.value.defaultCode,
            })
          }
        >
          Add Line
        </button>
        <button
          type="button"
          disabled={!indexes.length}
          onClick={() => {
            append(
              indexes.map((i) => ({
                ...getValues("lines")[i]!,
                internal: "",
                number: 0,
              })),
            );
            select([]);
          }}
        >
          Duplicate Line
        </button>
        {!readonly && (
          <label>
            <input
              type="checkbox"
              checked={visible}
              disabled={hasDiscount}
              onChange={(e) => showDiscount(e.target.checked)}
            />{" "}
            Show Discount
          </label>
        )}
        {!readonly && (
          <button
            type="button"
            disabled={!!description.trim() || !summary}
            onClick={() =>
              setValue("description", summary, { shouldDirty: true })
            }
          >
            Use lines as order description
          </button>
        )}
        <strong className="ml-auto">
          {sums.grossTotal === null ? "Total excl. VAT" : "Total incl. VAT"}{" "}
          {money.format(sums.grossTotal ?? sums.total)} {currency}
        </strong>
      </div>
      {vat.error && <p role="alert">{vat.error.message}</p>}
      {!readonly && fields.length > 0 && (
        <p className="px-2 text-support">
          Changing supplier or currency keeps entered prices and discounts.
          Review prices and VAT, especially for foreign suppliers. Reverse
          charge is accounted for by the buyer.
        </p>
      )}
      <div className="line-scroll">
        <table aria-label="Purchase order lines">
          <thead>
            <tr>
              {[
                "Select",
                "Line",
                "Supplier Item No.",
                "Description",
                "Quantity",
                "Unit",
                "Unit Price",
                ...(visible ? ["Discount %"] : []),
                "VAT",
                "Total excl. VAT",
                ...(packages ? ["Package Number"] : []),
              ].map((h) => (
                <th key={h}>{h}</th>
              ))}
            </tr>
          </thead>
          <tbody>
            {fields.map((f, i) => {
              const label = (s: string) => s + " " + (i + 1);
              return (
                <tr key={f.id} aria-selected={selected.includes(f.id)}>
                  <td>
                    <input
                      type="checkbox"
                      aria-label={label("Select line")}
                      checked={selected.includes(f.id)}
                      onChange={(e) =>
                        select(
                          e.target.checked
                            ? [...selected, f.id]
                            : selected.filter((id) => id !== f.id),
                        )
                      }
                    />
                  </td>
                  <td>
                    {f.cancelled
                      ? "Cancelled"
                      : f.number || last + i - firstNew + 1}
                  </td>
                  <td>
                    <input
                      aria-label={label("Supplier Item No.")}
                      maxLength={80}
                      {...register(`lines.${i}.code`)}
                    />
                  </td>
                  <td className="item-description">
                    <textarea
                      rows={1}
                      maxLength={1000}
                      aria-label={label("Description")}
                      {...register(`lines.${i}.description`)}
                    />
                  </td>
                  <td>
                    <Controller
                      control={control}
                      name={`lines.${i}.quantity`}
                      render={({ field }) => (
                        <DecimalInput
                          name={field.name}
                          ref={field.ref}
                          value={field.value}
                          onBlur={field.onBlur}
                          onValue={(v) =>
                            field.onChange(v === "" ? NaN : Number(v))
                          }
                          required
                          aria-label={label("Quantity")}
                          min={1}
                          max={999999}
                          places={0}
                        />
                      )}
                    />
                  </td>
                  <td>
                    <input
                      aria-label={label("Unit")}
                      maxLength={40}
                      {...register(`lines.${i}.unit`)}
                    />
                  </td>
                  <td>
                    <Controller
                      control={control}
                      name={`lines.${i}.price`}
                      render={({ field }) => (
                        <DecimalInput
                          name={field.name}
                          ref={field.ref}
                          value={field.value}
                          onBlur={field.onBlur}
                          onValue={(v) =>
                            field.onChange(v === "" ? NaN : Number(v))
                          }
                          required
                          aria-label={label("Unit Price")}
                          max={9999999999.99}
                        />
                      )}
                    />
                  </td>
                  {visible && (
                    <td>
                      <Controller
                        control={control}
                        name={`lines.${i}.discount`}
                        render={({ field }) => (
                          <DecimalInput
                            name={field.name}
                            ref={field.ref}
                            value={field.value}
                            onBlur={field.onBlur}
                            onValue={(v) =>
                              field.onChange(v === "" ? NaN : Number(v))
                            }
                            required
                            aria-label={label("Discount")}
                            max={100}
                          />
                        )}
                      />
                    </td>
                  )}
                  <td>
                    <select
                      className="min-w-[176px]!"
                      defaultValue={f.vatCode ?? ""}
                      aria-label={label("VAT")}
                      {...register(`lines.${i}.vatCode`)}
                    >
                      <option value="" disabled>
                        {readonly ? "Not recorded" : "Select VAT"}
                      </option>
                      {Object.entries(vatOptions).map(([key, label]) => (
                        <option key={key} value={key}>
                          {label}
                        </option>
                      ))}
                    </select>
                  </td>
                  <td className="text-right">
                    {money.format(sums.values[i] ?? 0)}
                  </td>
                  {packages && (
                    <td>
                      <input
                        aria-label={label("Package Number")}
                        {...register(`lines.${i}.package`)}
                      />
                    </td>
                  )}
                </tr>
              );
            })}
          </tbody>
        </table>
        {!fields.length && <p className="p-2">No order lines.</p>}
      </div>
      <div className="line-tools justify-end">
        <span>Subtotal {money.format(sums.subtotal)}</span>
        <span>Discount {money.format(sums.discount)}</span>
        <span>Total excl. VAT {money.format(sums.total)}</span>
        <span>
          VAT{" "}
          {sums.vatTotal === null
            ? "Not recorded"
            : money.format(sums.vatTotal)}
        </span>
        {!!sums.reverseVat && (
          <span>Reverse charge (buyer) {money.format(sums.reverseVat)}</span>
        )}
        {rate ? (
          <>
            <span>
              Rate {formatRate(rate)} · {date(period)}
            </span>
            <strong>{money.format(sums.nok)} NOK excl. VAT</strong>
          </>
        ) : (
          <span role="status">
            {live && query.isPending ? (
              <Spinner label="Loading rate" />
            ) : live && query.error ? (
              "Could not load exchange rates."
            ) : live ? (
              "Missing " +
              currency +
              " rate · Save as draft until a rate is entered."
            ) : (
              "No recorded rate"
            )}
          </span>
        )}
      </div>
    </section>
  );
}
