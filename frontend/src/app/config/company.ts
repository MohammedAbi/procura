import { useQuery } from "@tanstack/react-query";
import { api } from "../../services/http";

export type Company = {
  name: string;
  organization: string;
  vatNumber: string;
  address: string;
  postalCode: string;
  city: string;
  country: string;
  telephone: string;
  email: string;
  website: string;
  logo: string | null;
  locations: { label: string; address: string }[];
};
export type Language = "nb" | "en";
export type Template = {
  title: string;
  message: string;
  footer: string;
  subject: string;
  body: string;
};
export type Documents = { language: Language; en: Template; nb: Template };
export type Settings = {
  vat: { defaultCode: "VAT25" | "VAT15" | "VAT12" | "ZERO" };
  company: Company;
  documents: Documents;
};
export type Saved<T> = {
  value: T;
  version: number;
  updatedAt: string | null;
  updatedBy: { username: string } | null;
};
export function useSettings<K extends keyof Settings>(section: K) {
  return useQuery({
    queryKey: ["administration", "settings", section],
    queryFn: async ({ signal }) =>
      (
        await api<{ data: Saved<Settings[K]> }>(
          "/settings/" + section,
          undefined,
          signal,
        )
      ).data,
  });
}
export function mainAddress(c: Company) {
  return c.address + ", " + c.postalCode + " " + c.city + ", " + c.country;
}
