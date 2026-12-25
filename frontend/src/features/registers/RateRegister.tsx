import { Spinner } from "../../components/ui/Spinner";
import { confirmAction } from "../../components/ui/confirmAction";
import { VatSettings } from "./VatSettings";
import { useSearchParams } from "react-router";
import { useState } from "react";
import { useMutation } from "@tanstack/react-query";
import { useSession } from "../../app/providers/session";
import { api, client } from "../../services/http";
import {
  currencies,
  formatRate,
  readRates,
  useRates,
  type Period,
} from "./exchangeRates";
function offset(month: string, n: number) {
  const d = new Date(month + "-01");
  d.setUTCMonth(d.getUTCMonth() + n);
  return d.toISOString().slice(0, 7);
}
const timestamp = new Intl.DateTimeFormat("nb-NO", {
  dateStyle: "short",
  timeStyle: "short",
  timeZone: "Europe/Oslo",
});
export default function ExchangeRates() {
  const [params, setParams] = useSearchParams();
  const raw = params.get("month") ?? "";
  const month = /^[1-9]\d{3}-(0[1-9]|1[0-2])$/.test(raw) ? raw : "";
  function select(next: string) {
    setParams({ view: "financial", month: next });
  }
  const query = useRates(month);
  return (
    <section className="register min-w-0 overflow-auto">
      <title>Financial Settings · Procura</title>
      <VatSettings />
      {query.error ? (
        <p role="alert">
          {query.error.message}{" "}
          <button onClick={() => void query.refetch()}>Retry</button>
        </p>
      ) : query.data ? (
        <RateForm key={query.data.month} period={query.data} select={select} />
      ) : (
        <Spinner placement="center" label="Loading rates" />
      )}
    </section>
  );
}
function RateForm({
  period,
  select,
}: {
  period: Period;
  select: (month: string) => void;
}) {
  const { current, month, rates } = period;
  const manage = useSession().user.permissions.includes("rates.manage");
  const editable = (code: string) =>
    manage && code !== "NOK" && month >= current;
  const [changes, set] = useState<
    Record<string, { value: string; version: number }>
  >({});
  const [notice, notify] = useState("");
  const edits = Object.entries(changes);
  const task = useMutation({
    mutationFn: async (action: "save" | "copy") => {
      notify("");
      if (action === "copy") {
        const previous = await readRates(offset(month, -1));
        const copied = previous.rates.filter((r) => editable(r.currency));
        if (!copied.length)
          throw Error("No eligible rates in the previous month.");
        set(
          Object.fromEntries(
            copied.map((r) => [
              r.currency,
              {
                value: r.rate,
                version:
                  rates.find((v) => v.currency === r.currency)?.version ?? 0,
              },
            ]),
          ),
        );
        notify("Copied previous rates. Review and save to apply.");
        return;
      }
      await api("/exchange-rates", {
        month,
        rates: edits.map(([currency, { value, version }]) => ({
          currency,
          version,
          rate: value.replace(",", "."),
        })),
      });
      await Promise.all(
        ["exchange-rates", "orders"].map((key) =>
          client.invalidateQueries({ queryKey: [key] }),
        ),
      );
      set({});
      notify("Rates saved.");
    },
  });
  async function move(next: string) {
    if (
      next &&
      /^\d{4}-(0[1-9]|1[0-2])$/.test(next) &&
      next !== month &&
      (!edits.length ||
        (await confirmAction(
          "Confirm changes",
          "Discard unsaved rate changes?",
        )))
    )
      select(next);
  }
  const canEdit = Object.keys(currencies).some(editable);
  return (
    <form
      onSubmit={(e) => {
        e.preventDefault();
        task.mutate("save");
      }}
    >
      <fieldset disabled={task.isPending} className="min-w-0">
        <header className="bar">
          <h1>Exchange Rates</h1>
          <span>Base currency · NOK</span>
          <button type="button" onClick={() => move(offset(month, -1))}>
            Previous
          </button>
          <input
            type="month"
            aria-label="Rate month"
            value={month}
            onChange={(e) => move(e.target.value)}
          />
          <button type="button" onClick={() => move(offset(month, 1))}>
            Next
          </button>
          <button type="button" onClick={() => move(current)}>
            Current month
          </button>
          {canEdit && (
            <>
              <button
                className="sm:ml-auto"
                type="button"
                onClick={async () => {
                  if (
                    !edits.length ||
                    (await confirmAction(
                      "Confirm changes",
                      "Replace your edits with previous rates?",
                    ))
                  )
                    task.mutate("copy");
                }}
              >
                Copy previous month
              </button>
              <button disabled={!edits.length}>Save rates</button>
            </>
          )}
        </header>
        <p className="p-2">
          NOK per unit of foreign currency ·{" "}
          {month === current
            ? "Current month"
            : month < current
              ? "Historical rates"
              : "Future rates"}{" "}
          ·{" "}
          {canEdit
            ? "Enter up to six decimal places. Changes apply to new purchases. Existing orders keep their saved rate."
            : "Read only"}
        </p>
        {task.error && (
          <p className="p-2 font-semibold" role="alert">
            {task.error.message}
          </p>
        )}
        {notice && (
          <p className="p-2" role="status">
            {notice}
          </p>
        )}
        <div className="overflow-auto">
          <table className="w-full">
            <thead>
              <tr>
                {[
                  "Currency",
                  "Description",
                  "Rate to NOK",
                  "Status",
                  "Updated by",
                  "Updated (Oslo)",
                ].map((h) => (
                  <th key={h}>{h}</th>
                ))}
              </tr>
            </thead>
            <tbody>
              {Object.entries(currencies).map(([code, name]) => {
                const row = rates.find((r) => r.currency === code);
                return (
                  <tr key={code}>
                    <td>{code}</td>
                    <td>{name}</td>
                    <td className="text-right!">
                      {editable(code) ? (
                        <input
                          aria-label={code + " rate"}
                          className="text-right w-36"
                          inputMode="decimal"
                          pattern="[0-9]{1,6}([.,][0-9]{1,6})?"
                          required={!!changes[code]}
                          placeholder="Missing"
                          value={
                            changes[code]?.value ??
                            row?.rate.replace(".", ",") ??
                            ""
                          }
                          onChange={(e) => {
                            const next = { ...changes };
                            const value = e.target.value;
                            if (value === (row?.rate.replace(".", ",") ?? ""))
                              delete next[code];
                            else
                              next[code] = {
                                value,
                                version:
                                  changes[code]?.version ?? row?.version ?? 0,
                              };
                            set(next);
                            notify("");
                            task.reset();
                          }}
                        />
                      ) : row ? (
                        formatRate(Number(row.rate))
                      ) : (
                        "—"
                      )}
                    </td>
                    <td>
                      {code === "NOK"
                        ? "Fixed"
                        : changes[code]
                          ? "Unsaved"
                          : !row
                            ? "Missing"
                            : month > current
                              ? "Scheduled"
                              : month === current
                                ? "Active"
                                : "Locked"}
                    </td>
                    <td>{row?.updatedBy?.username ?? "—"}</td>
                    <td>
                      {row?.updatedAt
                        ? timestamp.format(new Date(row.updatedAt))
                        : "—"}
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      </fieldset>
    </form>
  );
}
