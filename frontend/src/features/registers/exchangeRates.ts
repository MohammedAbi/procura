import { useQuery } from "@tanstack/react-query";
import { api } from "../../services/http";
export const currencies = {
  NOK: "Norwegian krone",
  EUR: "Euro",
  USD: "US dollar",
  GBP: "British pound",
  SEK: "Swedish krona",
  DKK: "Danish krone",
};
export type Period = {
  month: string;
  current: string;
  rates: {
    currency: string;
    rate: string;
    version: number;
    updatedAt?: string;
    updatedBy?: { username: string };
  }[];
};
export const formatRate = (rate: number) =>
  rate.toLocaleString("nb-NO", {
    minimumFractionDigits: 4,
    maximumFractionDigits: 6,
  });
export async function readRates(month = "", signal?: AbortSignal) {
  return (
    await api<{ data: Period }>(
      "/exchange-rates" + (month ? "?month=" + month : ""),
      undefined,
      signal,
    )
  ).data;
}
export function useRates(month = "", enabled = true) {
  return useQuery({
    queryKey: ["exchange-rates", month],
    enabled,
    queryFn: ({ signal }) => readRates(month, signal),
    refetchInterval: month ? false : 60000,
  });
}
