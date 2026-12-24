import { useNavigationType } from "react-router";
import { useEffect, useRef } from "react";
import { Search, RotateCcw, RefreshCw } from "lucide-react";
import { fields, type Order } from "./orders";
export function Filters({
  orders,
  params,
  apply,
  refresh,
}: {
  orders: Order[];
  params: URLSearchParams;
  apply: (data: FormData) => void;
  refresh: () => void;
}) {
  const timer = useRef<number | undefined>(undefined);
  const formRef = useRef<HTMLFormElement>(null);
  const navigation = useNavigationType();
  useEffect(() => {
    if (navigation === "POP") {
      clearTimeout(timer.current);
      formRef.current?.reset();
    }
  }, [navigation, params]);
  useEffect(() => () => clearTimeout(timer.current), []);
  return (
    <form
      ref={formRef}
      className="filters"
      onChange={(e) => {
        const form = e.currentTarget;
        clearTimeout(timer.current);
        timer.current = window.setTimeout(() => form.requestSubmit(), 250);
      }}
      onSubmit={(e) => {
        e.preventDefault();
        clearTimeout(timer.current);
        apply(new FormData(e.currentTarget));
      }}
    >
      {fields.map(([key, label]) => (
        <label key={key}>
          {label}
          <input
            name={key}
            type={key === "after" || key === "before" ? "date" : "search"}
            list={key === "supplier" ? "suppliers" : undefined}
            defaultValue={params.get(key) ?? ""}
          />
        </label>
      ))}
      <datalist id="suppliers">
        {[...new Set(orders.map((o) => o.supplier))].sort().map((s) => (
          <option key={s}>{s}</option>
        ))}
      </datalist>
      <div className="flex flex-wrap items-center gap-2">
        <label>
          <input
            type="checkbox"
            name="mine"
            defaultChecked={params.has("mine")}
          />{" "}
          My Orders
        </label>
        <button>
          <Search />
          Search
        </button>
        <button
          type="button"
          onClick={(e) => {
            clearTimeout(timer.current);
            const form = e.currentTarget.form!;
            for (const input of form.querySelectorAll<HTMLInputElement>(
              "input:not(:disabled)",
            )) {
              if (input.type === "checkbox") input.checked = false;
              else input.value = "";
            }
            apply(new FormData());
          }}
        >
          <RotateCcw />
          Reset Filters
        </button>
        <button type="button" onClick={refresh}>
          <RefreshCw />
          Refresh
        </button>
        <label title="Printing is unavailable in demo mode">
          <input type="checkbox" disabled /> Direct Print
        </label>
      </div>
    </form>
  );
}
