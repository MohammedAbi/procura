import { useState } from "react";
import { useMutation, useQueryClient } from "@tanstack/react-query";
import { api } from "../../services/http";
import { useSession } from "../../app/providers/session";
import { confirmAction } from "../../components/ui/confirmAction";
import { encodePdf } from "../../utils/encodePdf";
import type { Order } from "./orders";

export function SupportingFiles({ order }: { order: Order }) {
  const { user } = useSession();
  const client = useQueryClient();
  const path = "/purchase-orders/" + order.id + "/supporting-files";
  const [notice, setNotice] = useState("");
  const issued = ["APPROVED", "RECEIVED"].includes(order.status);
  const manager = user.permissions.includes("orders.manage");
  const editable =
    !order.readOnly &&
    order.status !== "CANCELLED" &&
    (manager ||
      order.creator === user.username ||
      (issued && user.permissions.includes("receipts.create")));
  const save = useMutation({
    mutationFn: async (input: HTMLFormElement | string) => {
      setNotice("");
      if (typeof input === "string")
        await api(path, {
          action: "remove",
          fileId: input,
          version: order.version,
        });
      else {
        const data = new FormData(input);
        const files = data
          .getAll("uploads")
          .filter((v): v is File => v instanceof File);
        if (files.length > 5 || files.reduce((n, f) => n + f.size, 0) > 5242880)
          throw new Error("Select up to five PDFs totalling at most 5 MiB.");
        await api(path, {
          action: "upload",
          category: data.get("category"),
          uploads: await Promise.all(files.map(encodePdf)),
          version: order.version,
        });
        input.reset();
      }
      await client.invalidateQueries({
        queryKey: ["orders", user.id, "detail", order.id],
      });
      setNotice(
        typeof input === "string"
          ? "Attachment removed."
          : "Supporting documents saved.",
      );
    },
  });
  return (
    <section className="border-t border-line mt-2 pt-2 grid gap-2 text-support wrap-anywhere">
      <h3 className="font-semibold">Supporting Documents (internal)</h3>
      {order.supportingFiles?.map((file) => {
        const url = "/api/v1" + path + "/" + file.id;
        return (
          <div key={file.id}>
            <strong>{file.category}</strong> · {file.name}
            <p>
              {Math.ceil(file.size / 1024)} KB · {file.uploadedBy.username} ·{" "}
              {new Date(file.createdAt).toLocaleDateString("nb-NO", {
                timeZone: "Europe/Oslo",
              })}
            </p>
            <div className="flex gap-3">
              <a
                className="underline"
                href={url}
                target="_blank"
                rel="noopener noreferrer"
              >
                Preview
              </a>
              <a className="underline" href={url + "?download=1"}>
                Download
              </a>
              {editable &&
                (manager || file.uploadedBy.username === user.username) && (
                  <button
                    className="underline"
                    disabled={save.isPending}
                    onClick={async () => {
                      if (
                        await confirmAction(
                          "Remove attachment?",
                          file.name + " will be removed from this order.",
                          "Remove",
                        )
                      )
                        save.mutate(file.id);
                    }}
                  >
                    Remove
                  </button>
                )}
            </div>
          </div>
        );
      })}
      {editable && (
        <form
          className="grid min-w-0 gap-2"
          onSubmit={(e) => {
            e.preventDefault();
            save.mutate(e.currentTarget);
          }}
        >
          <label>
            Document type
            <select
              name="category"
              className="block w-full h-input rounded-panel border border-strong bg-input"
            >
              {issued &&
                [
                  "Order Confirmation",
                  "Delivery Note",
                  "Invoice",
                  "Analysis Report",
                  "Packing List",
                ].map((c) => <option key={c}>{c}</option>)}
              <option>Other</option>
            </select>
          </label>
          <label>
            PDFs · 10 per order, 5 MiB total
            <input
              type="file"
              className="block w-full"
              name="uploads"
              accept=".pdf,application/pdf"
              multiple
              required
            />
          </label>
          <button
            className="h-button rounded-panel border border-strong bg-toolbar hover:bg-navigation"
            disabled={save.isPending}
          >
            Upload PDFs
          </button>
        </form>
      )}
      {save.error && <p role="alert">{save.error.message}</p>}
      {notice && <p role="status">{notice}</p>}
    </section>
  );
}
