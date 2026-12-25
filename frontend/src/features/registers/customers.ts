import { api, client } from "../../services/http";
import type { Company } from "./suppliers";
export type CustomerFields = Omit<Company, "deliveryDays"> & {
  invoiceAddress: string;
  limsReference: string;
};
export type Customer = CustomerFields & {
  id: number;
  number: string;
  active: boolean;
  version: number;
  createdAt: string;
  createdBy: { username: string };
  updatedAt: string;
  updatedBy: { username: string };
};
export async function customers(signal: AbortSignal) {
  return (await api<{ data: Customer[] }>("/customers", undefined, signal))
    .data;
}
export async function saveCustomer(id: number | undefined, body: object) {
  const { data } = await api<{ data: Customer }>(
    "/customers" + (id ? "/" + id : ""),
    body,
  );
  await Promise.all(
    ["customers", "orders"].map((key) =>
      client.invalidateQueries({ queryKey: [key] }),
    ),
  );
  return data;
}
