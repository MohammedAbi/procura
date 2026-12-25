import { confirmAction } from "../../components/ui/confirmAction";
import { useState } from "react";
import { date, type Order } from "./orders";
export type Changes = { added: File[]; removed: string[] };

export function QuotationFiles({
  order,
  changes = { added: [], removed: [] },
  change,
}: {
  order: Order;
  changes?: Changes;
  change?: (next: Changes) => void;
}) {
  const [error, setError] = useState("");
  const { added, removed } = changes;
  const kept = order.files.filter((f) => !f.id || !removed.includes(f.id));
  function stage(files: File[]) {
    const next = [...added, ...files];
    const bytes =
      kept.reduce((n, f) => n + (f.bytes ?? 0), 0) +
      next.reduce((n, f) => n + f.size, 0);
    if (next.length + kept.length > 5 || bytes > 5 * 1024 * 1024)
      return setError("Choose up to five PDFs totalling at most 5 MiB.");
    if (
      files.some(
        (f) => !f.size || !/[.]pdf$/i.test(f.name) || f.name.length > 180,
      )
    )
      return setError(
        "Choose non-empty PDF files with names up to 180 characters.",
      );
    setError("");
    change?.({ added: next, removed });
  }
  return (
    <div className="text-support wrap-anywhere">
      {change && (
        <label className="mt-2">
          Supplier Quotation Attachment · PDF · up to 5 files, 5 MiB total
          <input
            type="file"
            multiple
            accept=".pdf,application/pdf"
            onChange={(e) => {
              stage(Array.from(e.target.files ?? []));
              e.target.value = "";
            }}
          />
        </label>
      )}
      {error && <p role="alert">{error}</p>}
      {!change && !kept.length && "No supplier quotation attached."}
      {kept.map((f) => {
        const url =
          "/api/v1/purchase-orders/" + order.id + "/attachments/" + f.id;
        return (
          <div key={f.id ?? f.name} className="border-b border-line py-1">
            <p>
              {f.name} · {f.size} · {f.user} · {date(f.date)}
            </p>
            {f.id && (
              <div className="flex items-center flex-wrap gap-3">
                <a
                  className="underline"
                  href={url}
                  target="_blank"
                  rel="noopener noreferrer"
                >
                  View Supplier Quotation
                </a>
                <a className="underline" href={url + "?download=1"}>
                  Download
                </a>
                {change && (
                  <button
                    type="button"
                    onClick={async () => {
                      if (
                        await confirmAction(
                          "Remove supplier quotation?",
                          "Remove " + f.name + " when you save this order?",
                          "Remove",
                        )
                      )
                        change({ added, removed: [...removed, f.id!] });
                    }}
                  >
                    Remove
                  </button>
                )}
              </div>
            )}
          </div>
        );
      })}
      {added.map((f, i) => (
        <div key={i} className="py-1">
          {f.name} · Pending save{" "}
          <button
            type="button"
            onClick={() => {
              setError("");
              change?.({ added: added.filter((_, j) => i !== j), removed });
            }}
          >
            Remove
          </button>
        </div>
      ))}
    </div>
  );
}
