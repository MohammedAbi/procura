import { Spinner } from "../../components/ui/Spinner";
import { useState } from "react";
import { useMutation } from "@tanstack/react-query";
import {
  useSettings,
  type Saved,
  type Settings,
} from "../../app/config/company";
import { api, client } from "../../services/http";
import { useSession } from "../../app/providers/session";
import { vatOptions } from "../purchase-orders/pricing";
export function VatSettings() {
  const { user } = useSession();
  const query = useSettings("vat");
  const manage = user.permissions.includes("settings.manage");
  const [draft, set] = useState<{ version: number; code: string }>();
  const save = useMutation({
    mutationFn: async (input: { version: number; code: string }) =>
      (
        await api<{ data: Saved<Settings["vat"]> }>("/settings/vat", {
          version: input.version,
          value: { defaultCode: input.code },
        })
      ).data,
    onSuccess: (record) => {
      client.setQueryData(["administration", "settings", "vat"], record);
      set(undefined);
    },
  });
  const record = query.data;
  if (!record)
    return query.error ? (
      <p role="alert">{query.error.message}</p>
    ) : (
      <Spinner placement="center" label="Loading VAT settings" />
    );
  return (
    <div className="bar border-b border-line">
      <strong>Default VAT</strong>
      <select
        aria-label="Default VAT"
        disabled={!manage || save.isPending}
        value={draft?.code ?? record.value.defaultCode}
        onChange={(e) => {
          save.reset();
          set({
            version: draft?.version ?? record.version,
            code: e.target.value,
          });
        }}
      >
        {(["VAT25", "VAT15", "VAT12", "ZERO"] as const).map((code) => (
          <option key={code} value={code}>
            {vatOptions[code]}
          </option>
        ))}
      </select>
      {manage && (
        <button
          type="button"
          disabled={!draft || save.isPending}
          onClick={() => draft && save.mutate(draft)}
        >
          Save VAT
        </button>
      )}
      <span className="text-support" role="status">
        {save.isSuccess ? "Saved. " : ""}Applies to new purchase order lines
        only.
      </span>
      {save.error && <p role="alert">{save.error.message}</p>}
    </div>
  );
}
