import { Spinner } from "../../components/ui/Spinner";
import { useEffect, useRef, useState } from "react";
import { createPortal } from "react-dom";
import { useMutation, useQuery } from "@tanstack/react-query";
import { api } from "../../services/http";
import type { Order, OrderPdf } from "./orders";
import { PdfPreview } from "./PdfPreview";
import "../registers/registers.css";

type Preview = {
  file: OrderPdf;
  recipient: string;
  subject: string;
  body: string;
  templateVersion: number;
};
export function EmailPreview({
  order,
  close,
}: {
  order: Order;
  close: () => void;
}) {
  const ref = useRef<HTMLDialogElement>(null);
  useEffect(() => {
    const dialog = ref.current!;
    dialog.showModal();
    return () => dialog.close();
  }, []);
  const [open, setOpen] = useState(false);
  const path = "/purchase-orders/" + order.id + "/send-email";
  const version = order.version;
  const { data, error } = useQuery({
    queryKey: ["orders", "email", order.id, version],
    gcTime: 0,
    refetchOnWindowFocus: false,
    retry: false,
    queryFn: async () => (await api<{ data: Preview }>(path, { version })).data,
  });
  const save = useMutation({
    mutationFn: (recipient: string) =>
      api(path, {
        version,
        pdfId: data!.file.id,
        templateVersion: data!.templateVersion,
        recipient,
      }),
    onSuccess: close,
  });
  return createPortal(
    <>
      <dialog
        className="register supplier-dialog"
        ref={ref}
        aria-labelledby="emailTitle"
        style={{ width: "min(580px,95vw)" }}
        onCancel={(e) => {
          e.preventDefault();
          if (!save.isPending) close();
        }}
      >
        <form
          className="flex flex-col max-h-[94dvh]"
          onSubmit={(e) => {
            e.preventDefault();
            save.mutate(String(new FormData(e.currentTarget).get("recipient")));
          }}
        >
          <header className="bar">
            <h2 id="emailTitle">Purchase Order Email Preview</h2>
          </header>
          <div className="p-3 grid gap-3 overflow-auto wrap-anywhere">
            <p>Local preview only. No email will be delivered.</p>
            {data ? (
              <>
                <label>
                  To
                  <input
                    name="recipient"
                    type="email"
                    required
                    maxLength={254}
                    defaultValue={data.recipient}
                  />
                </label>
                <strong>{data.subject}</strong>
                <p className="whitespace-pre-wrap">{data.body}</p>
                <button type="button" onClick={() => setOpen(true)}>
                  Preview PDF · {data.file.name} · v{data.file.revision}
                </button>
              </>
            ) : (
              !error && <Spinner placement="center" label="Preparing PDF" />
            )}
            {(error || save.error) && (
              <p role="alert">{(error ?? save.error)?.message}</p>
            )}
          </div>
          <footer className="bar justify-end">
            <button disabled={!data || save.isPending}>
              Save Local Preview
            </button>
            <button type="button" disabled={save.isPending} onClick={close}>
              Close
            </button>
          </footer>
        </form>
      </dialog>
      {open && data && (
        <PdfPreview
          orderId={order.id}
          file={data.file}
          direct={false}
          close={() => setOpen(false)}
        />
      )}
    </>,
    document.body,
  );
}
