import { confirmAction } from "../../components/ui/confirmAction";
import { DecimalInput } from "../../components/ui/DecimalInput";
import { useEffect, useRef, useState } from "react";
import { useMutation, useQuery } from "@tanstack/react-query";
import { useSession } from "../../app/providers/session";
import { list } from "./suppliers";
import { useProducts } from "./products";
import { writePrice, type Price } from "./prices";
import { rates } from "../purchase-orders/pricing";
import { today } from "../purchase-orders/workflow";

export function PriceDialog({
  record,
  close,
}: {
  record?: Price;
  close: (id?: number) => void;
}) {
  const dialog = useRef<HTMLDialogElement>(null);
  const { user } = useSession();
  const suppliers = useQuery({
    queryKey: ["suppliers", user.id],
    queryFn: ({ signal }) => list(signal),
  });
  const products = useProducts(true);
  const [supplierId, chooseSupplier] = useState(record?.supplierId ?? 0);
  const [productId, chooseProduct] = useState(record?.productId ?? 0);
  const [dirty, mark] = useState(false);
  const supplier = suppliers.data?.find((s) => s.id === supplierId);
  const choices =
    products.data?.filter((p) =>
      p.suppliers.some((s) => s.supplierId === supplierId && s.supplier.active),
    ) ?? [];
  const product = choices.find((p) => p.id === productId);
  const code = product?.suppliers.find(
    (s) => s.supplierId === supplierId,
  )?.supplierCode;
  const save = useMutation({
    mutationFn: (form: FormData) =>
      writePrice(record ? "/" + record.id : "", {
        ...(record ? { version: record.version } : { supplierId, productId }),
        currency: form.get("currency"),
        price: String(form.get("price")).replace(",", "."),
        discount: String(form.get("discount")).replace(",", "."),
        validFrom: form.get("validFrom"),
        validUntil: form.get("validUntil") || null,
      }),
    onSuccess: (data) => close(data.id),
  });
  async function dismiss() {
    if (
      !save.isPending &&
      (!dirty ||
        (await confirmAction(
          "Confirm changes",
          "Discard unsaved price changes?",
        )))
    )
      close();
  }
  useEffect(() => {
    const el = dialog.current!;
    el.showModal();
    return () => el.close();
  }, []);
  const error = suppliers.error ?? products.error ?? save.error;
  return (
    <dialog
      className="supplier-dialog register max-w-2xl"
      ref={dialog}
      aria-labelledby="price-title"
      onCancel={(e) => {
        e.preventDefault();
        dismiss();
      }}
    >
      <form
        className="flex flex-col max-h-[94dvh]"
        onChange={() => mark(true)}
        onSubmit={(e) => {
          e.preventDefault();
          if (product && !save.isPending)
            save.mutate(new FormData(e.currentTarget));
        }}
        onKeyDown={(e) => {
          if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === "s") {
            e.preventDefault();
            e.currentTarget.requestSubmit();
          }
        }}
      >
        <header className="bar">
          <h1 id="price-title">
            {record
              ? "Revise Purchase Price · #" + record.id
              : "New Purchase Price"}
          </h1>
        </header>
        <div className="overflow-auto p-3">
          <fieldset
            className="grid gap-3 sm:grid-cols-2"
            disabled={save.isPending}
          >
            <label className="sm:col-span-2">
              Supplier
              <select
                required
                disabled={!!record}
                value={supplierId || ""}
                onChange={(e) => {
                  chooseSupplier(Number(e.target.value));
                  chooseProduct(0);
                }}
              >
                <option value="">Select supplier</option>
                {suppliers.data
                  ?.filter((s) => s.active)
                  .map((s) => (
                    <option key={s.id} value={s.id}>
                      {s.name}
                    </option>
                  ))}
              </select>
            </label>
            <label className="sm:col-span-2">
              Product
              <select
                required
                disabled={!!record || !supplierId}
                value={productId || ""}
                onChange={(e) => chooseProduct(Number(e.target.value))}
              >
                <option value="">Select linked product</option>
                {choices.map((p) => (
                  <option key={p.id} value={p.id}>
                    {p.code} · {p.name}
                  </option>
                ))}
              </select>
            </label>
            {supplierId > 0 && products.data && !choices.length && (
              <p className="sm:col-span-2">
                Link an active product to this supplier in Products first.
              </p>
            )}
            {product && (
              <p className="sm:col-span-2">
                Supplier product code · {code || "—"} · Unit · {product.unit}
              </p>
            )}
            <label>
              Purchase Price
              <DecimalInput
                required
                name="price"
                max={9999999999.99}
                value={record?.price}
              />
            </label>
            <label>
              Currency
              <select
                key={supplier?.id}
                name="currency"
                defaultValue={record?.currency ?? supplier?.currency ?? "NOK"}
              >
                {Object.keys(rates).map((c) => (
                  <option key={c}>{c}</option>
                ))}
              </select>
            </label>
            <label>
              Discount (%)
              <DecimalInput
                required
                name="discount"
                max={100}
                value={record?.discount ?? "0"}
              />
            </label>
            <div className="hidden sm:block" />
            <label>
              Valid From
              <input
                type="date"
                required
                name="validFrom"
                defaultValue={record?.validFrom ?? today()}
              />
            </label>
            <label>
              Valid Until (inclusive)
              <input
                type="date"
                name="validUntil"
                defaultValue={record?.validUntil ?? ""}
              />
            </label>
          </fieldset>
          <p className="mt-3 text-support">
            Leave Valid Until blank for an open-ended price. Dates use Oslo
            time.
          </p>
          {record && (
            <p className="mt-1 text-support">
              Saving replaces this period immediately and retains the previous
              row in history. For a future change, first set the current end
              date, then add a new price.
            </p>
          )}
          {error && (
            <p role="alert" className="mt-2">
              {error.message}
            </p>
          )}
        </div>
        <footer className="bar justify-end">
          <button disabled={!product || save.isPending}>
            {record ? "Save Revision" : "Save Price"}
          </button>
          <button type="button" disabled={save.isPending} onClick={dismiss}>
            Close
          </button>
        </footer>
      </form>
    </dialog>
  );
}
