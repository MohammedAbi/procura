import { useQuery } from "@tanstack/react-query";
import { useSession } from "../../app/providers/session";
import { api, client } from "../../services/http";

export const states = [
  "Current",
  "Scheduled",
  "Expired",
  "Inactive",
  "Replaced",
  "Unavailable",
] as const;
export type Price = {
  id: number;
  version: number;
  supplierId: number;
  productId: number;
  supplier: string;
  product: string;
  code: string;
  supplierCode: string | null;
  unit: string;
  currency: string;
  price: string;
  discount: string;
  validFrom: string;
  validUntil: string | null;
  state: (typeof states)[number];
  active: boolean;
  replacesId: number | null;
};
export function usePrices(filter?: {
  supplierId?: number;
  currency: string;
  enabled: boolean;
}) {
  const { user } = useSession();
  const query = filter
    ? "?current=true&supplierId=" +
      filter.supplierId +
      "&currency=" +
      filter.currency
    : "";
  return useQuery({
    queryKey: ["prices", user.id, query],
    enabled: !filter || !!(filter.enabled && filter.supplierId),
    queryFn: async ({ signal }) =>
      (await api<{ data: Price[] }>("/price-lists" + query, undefined, signal))
        .data,
  });
}
export async function writePrice(path: string, data: object) {
  const result = await api<{ data: { id: number } }>(
    "/price-lists" + path,
    data,
  );
  await client.invalidateQueries({ queryKey: ["prices"] });
  return result.data;
}
