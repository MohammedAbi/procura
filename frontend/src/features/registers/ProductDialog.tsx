import { Spinner } from "../../components/ui/Spinner";
import { confirmAction } from "../../components/ui/confirmAction";
import { useEffect, useRef } from "react";
import { useFieldArray, useForm } from "react-hook-form";
import { useMutation, useQuery } from "@tanstack/react-query";
import { useSession } from "../../app/providers/session";
import { list } from "./suppliers";
import { types, writeProduct, type Product } from "./products";
type Form = Omit<Product, "id" | "version" | "active" | "suppliers"> & {
  suppliers: { supplierId: number; supplierCode: string }[];
};

export function ProductDialog({
  product,
  categories,
  close,
}: {
  product?: Product;
  categories: string[];
  close: (saved?: Product) => void;
}) {
  const { user } = useSession();
  const manage = user.permissions.includes("products.manage");
  const dialog = useRef<HTMLDialogElement>(null);
  const suppliers = useQuery({
    queryKey: ["suppliers", user.id],
    queryFn: ({ signal }) => list(signal),
    enabled: manage,
  });
  const {
    register,
    handleSubmit,
    control,
    formState: { isDirty },
  } = useForm<Form>({
    defaultValues: product
      ? {
          code: product.code,
          name: product.name,
          type: product.type,
          category: product.category,
          unit: product.unit,
          method: product.method,
          description: product.description,
          suppliers: product.suppliers.map((s) => ({
            supplierId: s.supplierId,
            supplierCode: s.supplierCode ?? "",
          })),
        }
      : { type: "PRODUCT", suppliers: [] },
  });
  const links = useFieldArray({ control, name: "suppliers" });
  const save = useMutation({
    mutationFn: (data: Form) =>
      writeProduct(
        product ? "/" + product.id : "",
        product ? { ...data, version: product.version } : data,
      ),
    onSuccess: (s) => close(s),
  });
  async function dismiss() {
    if (
      !save.isPending &&
      (!isDirty ||
        (await confirmAction(
          "Confirm changes",
          "Discard unsaved product changes?",
        )))
    )
      close();
  }
  useEffect(() => {
    const el = dialog.current!;
    el.showModal();
    return () => el.close();
  }, []);
  const disabled = !manage || save.isPending || !suppliers.data;
  return (
    <dialog
      className="supplier-dialog register"
      ref={dialog}
      aria-labelledby="product-title"
      onCancel={(e) => {
        e.preventDefault();
        dismiss();
      }}
    >
      <form
        className="flex max-h-[94dvh] flex-col"
        onSubmit={(e) => {
          e.preventDefault();
          if (!disabled) void handleSubmit((data) => save.mutate(data))(e);
        }}
        onKeyDown={(e) => {
          if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === "s") {
            e.preventDefault();
            e.currentTarget.requestSubmit();
          }
        }}
      >
        <header className="bar">
          <h1 id="product-title">
            {product
              ? (manage ? "Edit" : "View") + " Product · " + product.code
              : "New Product"}
          </h1>
          {product && (
            <span className="ml-auto">
              ID {product.id} · {product.active ? "Active" : "Inactive"}
            </span>
          )}
        </header>
        <div className="overflow-auto p-3">
          <fieldset disabled={disabled} className="grid gap-3">
            <div className="entry">
              <label>
                Product Code *
                <input required maxLength={80} {...register("code")} />
              </label>
              <label className="sm:col-span-2">
                Product Name *
                <input required maxLength={150} {...register("name")} />
              </label>
              <label>
                Product Type
                <select {...register("type")}>
                  {Object.entries(types).map(([k, v]) => (
                    <option key={k} value={k}>
                      {v}
                    </option>
                  ))}
                </select>
              </label>
              <label>
                Product Category *
                <input
                  list="product-categories"
                  maxLength={120}
                  required
                  {...register("category")}
                />
              </label>
              <datalist id="product-categories">
                {categories.map((c) => (
                  <option key={c}>{c}</option>
                ))}
              </datalist>
              <label>
                Unit *<input required maxLength={40} {...register("unit")} />
              </label>
              <label className="sm:col-span-2">
                Analysis Method
                <input maxLength={150} {...register("method")} />
              </label>
            </div>
            <label>
              Description
              <textarea
                rows={2}
                maxLength={1000}
                {...register("description")}
              />
            </label>
            <section>
              <h2>Suppliers</h2>
              {!manage ? (
                product?.suppliers.length ? (
                  product.suppliers.map((s) => (
                    <p key={s.supplierId}>
                      {s.supplier.name} · {s.supplierCode || "No supplier code"}
                    </p>
                  ))
                ) : (
                  "No suppliers linked"
                )
              ) : (
                <>
                  {suppliers.data &&
                    links.fields.map((f, i) => (
                      <div className="entry mb-2" key={f.id}>
                        <label className="sm:col-span-2">
                          Supplier
                          <select
                            required
                            {...register(`suppliers.${i}.supplierId`, {
                              valueAsNumber: true,
                            })}
                          >
                            <option value="">Select supplier</option>
                            {suppliers.data
                              ?.filter((s) => s.active || s.id === f.supplierId)
                              .map((s) => (
                                <option key={s.id} value={s.id}>
                                  {s.name}
                                  {s.active ? "" : " (inactive)"}
                                </option>
                              ))}
                          </select>
                        </label>
                        <label>
                          Supplier Product Code
                          <input
                            maxLength={80}
                            {...register(`suppliers.${i}.supplierCode`)}
                          />
                        </label>
                        <button type="button" onClick={() => links.remove(i)}>
                          Remove Supplier
                        </button>
                      </div>
                    ))}
                  <button
                    type="button"
                    disabled={links.fields.length >= 100}
                    onClick={() =>
                      links.append({ supplierId: 0, supplierCode: "" })
                    }
                  >
                    Add Supplier
                  </button>
                </>
              )}
            </section>
          </fieldset>
          {manage && suppliers.isPending && (
            <Spinner placement="center" label="Loading suppliers" />
          )}
          {manage && suppliers.error && (
            <p role="alert">
              {suppliers.error.message}{" "}
              <button type="button" onClick={() => void suppliers.refetch()}>
                Retry
              </button>
            </p>
          )}
        </div>
        <footer className="bar justify-end">
          {save.error && (
            <span className="mr-auto" role="alert">
              {save.error.message}
            </span>
          )}
          {manage && <button disabled={disabled}>Save Product</button>}
          <button type="button" onClick={dismiss} disabled={save.isPending}>
            Close
          </button>
        </footer>
      </form>
    </dialog>
  );
}
