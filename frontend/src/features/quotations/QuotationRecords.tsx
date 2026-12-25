import { Spinner } from "../../components/ui/Spinner";
import { useQuery } from "@tanstack/react-query";
import { useSession } from "../../app/providers/session";
import { date, request, type Quote } from "./model";

const events: Record<string, string> = {
  CREATE: "Draft created",
  EDIT: "Draft edited",
  REVISE: "Revision created",
  PDF: "PDF generated",
  SEND_PREVIEW: "Marked sent (local preview)",
  REVIEW: "Under review",
  ACCEPT: "Acceptance recorded",
  REJECT: "Rejection recorded",
  CANCEL: "Cancelled",
  LIMS_UPDATE: "LIMS numbers updated",
  EVIDENCE_ATTACHED: "Supporting PDF attached",
};
const timestamp = (value: string) =>
  new Intl.DateTimeFormat("nb-NO", {
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
    hour: "2-digit",
    minute: "2-digit",

    timeZone: "Europe/Oslo",
  }).format(new Date(value));
type Event = {
  action: string;
  createdAt: string;
  actor: { username: string } | null;
};
export function QuotationRecords({ quote }: { quote: Quote }) {
  const { user } = useSession();
  const history = useQuery({
    queryKey: ["quotations", user.id, "history", quote.id, quote.version],
    queryFn: ({ signal }) =>
      request<Event[]>("/" + quote.id + "/history", undefined, signal),
    gcTime: 0,
  });
  return (
    <section
      className="mt-3 grid gap-2 text-table"
      aria-label="Internal quotation records"
    >
      <h2 className="font-semibold">
        Internal records · Revision {quote.revision}
      </h2>
      {quote.status === "ACCEPTED" && (
        <p>
          Customer acceptance date ·{" "}
          {quote.acceptanceDate ? date(quote.acceptanceDate) : "Not recorded"}
          <br />
          Confirmation or customer PO no. ·{" "}
          {quote.confirmationReference || "Not recorded"}
        </p>
      )}
      {quote.reason && (
        <p className="whitespace-pre-wrap wrap-anywhere">
          Decision reason · {quote.reason}
        </p>
      )}
      <h3 className="font-semibold">
        Supporting PDFs ({quote.attachments.length})
      </h3>
      {quote.attachments.length === 0 && <p>No supporting PDFs attached.</p>}
      <ul>
        {quote.attachments.map((file) => (
          <li className="wrap-anywhere" key={file.id}>
            <a
              className="underline"
              href={
                "/api/v1/quotations/" + quote.id + "/attachments/" + file.id
              }
              download={file.name}
            >
              Download {file.name}
            </a>{" "}
            · {Math.ceil(file.size / 1024)} KB · {file.uploadedBy.username} ·{" "}
            {timestamp(file.createdAt)}
          </li>
        ))}
      </ul>
      <details>
        <summary className="cursor-pointer font-semibold">
          View History · Revision (Oslo time)
        </summary>
        {history.isPending ? (
          <Spinner placement="center" label="Loading history" />
        ) : history.isError ? (
          <p role="alert">Could not load quotation history.</p>
        ) : (
          <ol className="max-h-40 overflow-auto">
            {history.data.map((event, index) => (
              <li key={index}>
                {timestamp(event.createdAt)} ·{" "}
                {event.actor?.username ?? "System"} ·{" "}
                {events[event.action.replace(/^QUOTATION_/, "")] ??
                  event.action}
              </li>
            ))}
          </ol>
        )}
      </details>
    </section>
  );
}
