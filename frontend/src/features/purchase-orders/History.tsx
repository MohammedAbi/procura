import { decimalText } from "../../utils/decimal";
import { date, type Order } from "./orders";
function time(value: string) {
  return new Date(value).toLocaleString("nb-NO", {
    timeZone: "Europe/Oslo",
    dateStyle: "short",
    timeStyle: "medium",
  });
}
export function History({ order }: { order: Order }) {
  return (
    <details className="shrink-0 border-b border-line">
      <summary>View History · Purchase Order</summary>
      <div className="max-h-32 overflow-auto px-2 text-support">
        {!order.history?.length && !order.movements?.length && (
          <p>No recorded actions.</p>
        )}
        {order.history
          ?.slice()
          .reverse()
          .map((event, i) => (
            <p className="border-b border-line py-1" key={i}>
              {time(event.stamp)} · {event.actor} · {event.action} {event.note}
            </p>
          ))}
        {order.movements?.map((m, i) => (
          <p key={m.id} className="py-1">
            #{i + 1} · {date(m.date)} · {m.user} ·{" "}
            {order.lines.find((l) => l.internal === m.line)?.description ??
              m.line}{" "}
            ·{" "}
            {m.reverses
              ? "Reversed " +
                decimalText(m.quantity) +
                " from #" +
                ((order.movements?.findIndex((r) => r.id === m.reverses) ??
                  -1) +
                  1)
              : "Received " + decimalText(m.quantity)}{" "}
            {m.comment}
          </p>
        ))}
      </div>
    </details>
  );
}
