import { useQuery } from "@tanstack/react-query";
import { useSession } from "../../app/providers/session";
import { api, client } from "../../services/http";

export const types = {
  PRODUCT: "Product",
  SERVICE: "Service",
  LABORATORY_ANALYSIS: "Laboratory analysis",
  SHIPPING: "Shipping",
  OTHER: "Other",
};
export type Product = {
  id: number;
  name: string;
  code: string;
  category: string;
  unit: string;
  description: string;
  type: keyof typeof types;
  method: string;
  active: boolean;
  version: number;
  suppliers: {
    supplierId: number;
    supplierCode: string | null;
    supplier: { name: string; active: boolean };
  }[];
};
export function matches(p: Product, term: string) {
  return [
    p.code,
    p.name,
    p.description,
    p.category,
    p.method,
    p.unit,
    ...p.suppliers.flatMap((s) => [s.supplier.name, s.supplierCode]),
  ]
    .join(" ")
    .toLowerCase()
    .includes(term.trim().toLowerCase());
}
export function useProducts(activeOnly = false) {
  const { user } = useSession();
  return useQuery({
    queryKey: ["products", user.id, activeOnly],
    queryFn: async ({ signal }) =>
      (
        await api<{ data: Product[] }>(
          "/products" + (activeOnly ? "?active=true" : ""),
          undefined,
          signal,
        )
      ).data,
  });
}
export async function writeProduct(path: string, body: object) {
  const result = await api<{ data: Product }>("/products" + path, body);
  await Promise.all(
    ["products", "prices"].map((k) =>
      client.invalidateQueries({ queryKey: [k] }),
    ),
  );
  return result.data;
}
