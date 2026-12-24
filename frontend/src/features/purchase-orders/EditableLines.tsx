import { useState } from "react";
import { useFieldArray, useFormContext, useWatch } from "react-hook-form";
import { blankLine } from "./drafts";
import { products } from "./mockOrders";
import { date, money, type Order } from "./orders";
import { rates, rateDate, totals } from "./pricing";

export function EditableLines({ readonly }: { readonly: boolean }) {
  const { control, register, getValues } = useFormContext<Order>();
  const { fields, append, remove } = useFieldArray({ control, name: "lines" });
  const [lines, currency] = useWatch({ control, name: ["lines", "currency"] });
  const [selected, select] = useState<string[]>([]);
  const [picker, pick] = useState("");
  const [query, search] = useState("");
  const indexes = fields.flatMap((f, i) =>
    selected.includes(f.id) ? [i] : [],
  );
  const rate = readonly ? getValues("rate") : (rates[currency] ?? 1);
  const sums = totals(lines, rate);
  function erase(all: boolean) {
    if (all && !window.confirm("Delete all order lines?")) return;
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
        <button type="button" onClick={() => append(blankLine(currency))}>
          Add Line
        </button>
        {["Search Price List", "View Product List"].map((label) => (
          <button
            type="button"
            key={label}
            aria-expanded={picker === label}
            onClick={() => {
              pick(picker === label ? "" : label);
              search("");
            }}
          >
            {label}
          </button>
        ))}
        <button
          type="button"
          disabled={!indexes.length}
          onClick={() => {
            append(
              indexes.map((i) => ({ ...getValues("lines")[i]!, internal: "" })),
            );
            select([]);
          }}
        >
          Duplicate Line
        </button>
        <strong className="ml-auto">
          Total {money.format(sums.total)} {currency}
        </strong>
      </div>
      {picker && (
        <div className="p-2">
          <label>
            {picker}
            <input
              type="search"
              placeholder="Product code, description or category"
              value={query}
              onChange={(e) => search(e.target.value)}
            />
          </label>
          <div className="max-h-36 overflow-auto">
            {products
              .filter((p) =>
                [p.code, p.category, p.description]
                  .join(" ")
                  .toLowerCase()
                  .includes(query.toLowerCase()),
              )
              .map((p) => (
                <button
                  type="button"
                  className="block w-full text-left"
                  key={p.code}
                  onClick={() => {
                    append({
                      ...blankLine(currency),
                      description: p.description,
                      unit: p.unit,
                      code: p.code,
                      price: p.price,
                    });
                    pick("");
                  }}
                >
                  {p.code} · {p.description} · {p.unit} ·{" "}
                  {money.format(p.price)} {currency}
                </button>
              ))}
          </div>
        </div>
      )}
      <div className="line-scroll">
        <table aria-label="Purchase order lines">
          <thead>
            <tr>
              {[
                "Select",
                "Internal ID",
                "Product Code",
                "Quantity",
                "Unit",
                "Product Description",
                "Purchase Price",
                "Currency",
                "Discount %",
                "Line Total",
                "Package Number",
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
                  <td>{f.cancelled ? "Cancelled" : f.internal || "New"}</td>
                  <td>
                    <input
                      aria-label={label("Product Code")}
                      {...register(`lines.${i}.code`)}
                    />
                  </td>
                  <td>
                    <input
                      aria-label={label("Quantity")}
                      required
                      type="number"
                      min="0.001"
                      max="999999"
                      step="0.001"
                      {...register(`lines.${i}.quantity`, {
                        valueAsNumber: true,
                      })}
                    />
                  </td>
                  <td>
                    <input
                      aria-label={label("Unit")}
                      {...register(`lines.${i}.unit`)}
                    />
                  </td>
                  <td>
                    <input
                      aria-label={label("Product Description")}
                      {...register(`lines.${i}.description`)}
                    />
                  </td>
                  <td>
                    <input
                      aria-label={label("Purchase Price")}
                      required
                      type="number"
                      min="0"
                      max="99999999"
                      step="0.01"
                      {...register(`lines.${i}.price`, { valueAsNumber: true })}
                    />
                  </td>
                  <td>{currency}</td>
                  <td>
                    <input
                      aria-label={label("Discount")}
                      required
                      type="number"
                      min="0"
                      max="100"
                      step="0.01"
                      {...register(`lines.${i}.discount`, {
                        valueAsNumber: true,
                      })}
                    />
                  </td>
                  <td className="text-right">
                    {money.format(sums.values[i] ?? 0)}
                  </td>
                  <td>
                    <input
                      aria-label={label("Package Number")}
                      {...register(`lines.${i}.package`)}
                    />
                  </td>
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
        <span>
          Demo rate {rate.toLocaleString("nb-NO")} ·{" "}
          {date(getValues("rateDate") || rateDate)}
        </span>
        <strong>{money.format(sums.nok)} NOK</strong>
      </div>
    </section>
  );
}
