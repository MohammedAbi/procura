import { useNavigationType } from "react-router";
import { useEffect, useRef } from "react";
import { Search, RotateCcw, RefreshCw } from "lucide-react";
import { fields } from "./orders";
export function Filters({
  readAll,
  direct,
  setDirect,
  orders,
  params,
  apply,
  refresh,
}: {
  readAll: boolean;
  direct: boolean;
  setDirect: (value: boolean) => void;
  orders: { name: string }[];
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
        if (
          e.target instanceof HTMLInputElement &&
          e.target.id === "direct-print"
        )
          return;
        const form = e.currentTarget;
        if (
          e.target instanceof HTMLInputElement &&
          e.target.checked &&
          ["mine", "allDrafts"].includes(e.target.name)
        ) {
          const other = form.elements.namedItem(
            e.target.name === "mine" ? "allDrafts" : "mine",
          );
          if (other instanceof HTMLInputElement) other.checked = false;
        }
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
        {[...new Set(orders.map((o) => o.name))].sort().map((s) => (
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
        {readAll && (
          <label
            hidden={params.get("status") !== "DRAFT"}
            style={
              params.get("status") === "DRAFT" ? undefined : { display: "none" }
            }
          >
            <input
              type="checkbox"
              name="allDrafts"
              defaultChecked={params.has("allDrafts")}
            />{" "}
            Include other drafts
          </label>
        )}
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
              if (input.id === "direct-print") continue;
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
        <label title="Open the print dialog when using the Print toolbar button">
          <input
            type="checkbox"
            id="direct-print"
            checked={direct}
            onChange={(e) => setDirect(e.target.checked)}
          />{" "}
          Direct Print
        </label>
      </div>
    </form>
  );
}
