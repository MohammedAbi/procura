import { Spinner } from "../../components/ui/Spinner";
import { useEffect, useRef, useState } from "react";
import type {
  PDFDocumentLoadingTask,
  PDFDocumentProxy,
  RenderTask,
} from "pdfjs-dist/legacy/build/pdf.mjs";
import worker from "pdfjs-dist/legacy/build/pdf.worker.min.mjs?url";
import { ChevronLeft, ChevronRight, Download, Printer, X } from "lucide-react";
import type { OrderPdf } from "./orders";
import { pdfUrl } from "./api";

export function PdfPreview({
  orderId,
  source,
  file,
  direct,
  close,
}: {
  orderId?: number;
  source?: string;
  file: Pick<OrderPdf, "id" | "name" | "language">;
  direct: boolean;
  close: () => void;
}) {
  const dialog = useRef<HTMLDialogElement>(null);
  const canvas = useRef<HTMLCanvasElement>(null);
  const frame = useRef<HTMLIFrameElement>(null);
  const [pdf, setPdf] = useState<PDFDocumentProxy>();
  const [page, go] = useState(1);
  const [zoom, scale] = useState(100);
  const [accessibleText, setText] = useState("");
  const [error, report] = useState("");
  const [printing, print] = useState(direct);
  const url = source ?? pdfUrl(orderId!, file.id);
  useEffect(() => {
    const el = dialog.current!;
    el.showModal();
    let task: PDFDocumentLoadingTask | undefined;
    let active = true;
    import("pdfjs-dist/legacy/build/pdf.mjs")
      .then(({ getDocument, GlobalWorkerOptions }) => {
        if (!active) return;
        GlobalWorkerOptions.workerSrc = worker;
        task = getDocument({ url });
        return task.promise;
      })
      .then((doc) => {
        if (active && doc) setPdf(doc);
      })
      .catch(() => {
        if (active)
          report("Could not load the PDF. Refresh the document and try again.");
      });
    return () => {
      active = false;
      el.close();
      void task?.destroy();
    };
  }, [url]);
  useEffect(() => {
    if (!pdf) return;
    const target = canvas.current!;
    const container = target.parentElement!;
    let render: RenderTask | undefined;
    let active = true;
    target.hidden = true;
    container.scrollTop = 0;
    container.scrollLeft = 0;
    pdf
      .getPage(page)
      .then((p) => {
        if (!active) return;
        const viewport = p.getViewport({ scale: (2 * zoom) / 100 });
        target.width = Math.ceil(viewport.width);
        target.height = Math.ceil(viewport.height);
        render = p.render({ canvas: target, viewport });
        return Promise.all([render.promise, p.getTextContent()]).then(
          ([, content]) => {
            if (active)
              setText(
                content.items
                  .map((item) => ("str" in item ? item.str : ""))
                  .join(" "),
              );
          },
        );
      })
      .then(() => {
        if (active) target.hidden = false;
      })
      .catch(() => {
        if (active)
          report("Page preview unavailable. Open or download the PDF instead.");
      });
    return () => {
      active = false;
      render?.cancel();
    };
  }, [pdf, page, zoom]);
  useEffect(() => {
    if (!printing) return;
    const previous = document.title;
    document.title = file.name.replace(/\.pdf$/i, "");
    return () => {
      document.title = previous;
    };
  }, [printing, file.name]);
  function printFrame() {
    try {
      const window = frame.current?.contentWindow;
      if (!window) throw Error();
      window.focus();
      window.print();
    } catch {
      report("Open the PDF in a new tab to print it.");
    }
  }
  return (
    <dialog
      ref={dialog}
      className="m-auto w-[94vw] max-w-6xl h-[94dvh] max-h-[96dvh] bg-surface text-ink border border-strong rounded-panel backdrop:bg-black/30"
      aria-labelledby="pdf-title"
      onCancel={close}
      onKeyDown={(e) => {
        if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === "p") {
          e.preventDefault();
          if (printing) printFrame();
          else print(true);
        }
        if (e.target instanceof HTMLSelectElement) return;
        if (e.key === "ArrowRight" && pdf && page < pdf.numPages) go(page + 1);
        if (e.key === "ArrowLeft" && page > 1) go(page - 1);
      }}
    >
      <div className="flex flex-col h-full">
        <header className="flex flex-wrap gap-2 items-center bg-toolbar border-b border-line px-2 py-1">
          <h2 id="pdf-title" className="font-semibold mr-auto wrap-anywhere">
            {file.name} · {file.language === "en" ? "English" : "Norwegian"}
          </h2>
          <button
            type="button"
            aria-label="Previous page"
            disabled={page <= 1}
            onClick={() => go(page - 1)}
          >
            <ChevronLeft />
          </button>
          <span aria-live="polite">
            Page {page} of {pdf?.numPages ?? "…"}
          </span>
          <button
            type="button"
            aria-label="Next page"
            disabled={!pdf || page >= pdf.numPages}
            onClick={() => go(page + 1)}
          >
            <ChevronRight />
          </button>
          <select
            aria-label="Zoom"
            className="border border-strong bg-input h-input px-1"
            value={zoom}
            onChange={(e) => scale(Number(e.target.value))}
          >
            {[50, 75, 100, 125, 150, 200].map((v) => (
              <option key={v} value={v}>
                {v}%
              </option>
            ))}
          </select>
          <a
            className="underline"
            href={url}
            target="_blank"
            rel="noopener noreferrer"
          >
            Open PDF
          </a>
          <a
            download={file.name}
            href={url + "?download=1"}
            className="flex items-center gap-1 underline"
          >
            <Download />
            Download
          </a>
          <button
            type="button"
            onClick={() => (printing ? printFrame() : print(true))}
          >
            <Printer />
            Print
          </button>
          <button type="button" aria-label="Close preview" onClick={close}>
            <X />
          </button>
        </header>
        {error && (
          <p className="p-2" role="alert">
            {error}
          </p>
        )}
        {printing && (
          <>
            <p className="text-support px-2">
              If the print dialog does not open, use Open PDF and print from
              your browser.
            </p>
            <iframe
              ref={frame}
              title={file.name}
              className="absolute w-px h-px opacity-0 pointer-events-none"
              tabIndex={-1}
              src={url}
              onLoad={printFrame}
            />
          </>
        )}
        <div className="flex-1 overflow-auto bg-navigation p-3">
          {!pdf && !error && <Spinner placement="center" label="Loading PDF" />}
          <p className="sr-only" lang={file.language}>
            {accessibleText}
          </p>
          <canvas
            hidden={!pdf}
            ref={canvas}
            className="mx-auto max-w-none bg-white"
            style={{ width: zoom + "%", maxWidth: zoom * 8 + "px" }}
            aria-label={file.name + " page " + page}
          />
        </div>
      </div>
    </dialog>
  );
}
