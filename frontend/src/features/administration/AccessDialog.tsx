import { decimalText, parseDecimal } from "../../utils/decimal";
import { useEffect, useRef, useState } from "react";
import { useQuery } from "@tanstack/react-query";
import { api } from "../../services/http";
import { useSession } from "../../app/providers/session";
import {
  confirmAction,
  confirmDiscard,
} from "../../components/ui/confirmAction";
import { Spinner } from "../../components/ui/Spinner";
import type { Account } from "./UserDialog";

type Catalog = {
  version: number;
  scope: string[];
  roles: { name: string; permissions: string[] }[];
  grants: string[];
};
const labels: Record<string, string> = {
  "customers.manage": "Manage customers",
  "quotations.manage": "Manage quotations",
  "receipts.create": "Register receipts",
  "receipts.reverse": "Reverse receipts",
  "shipments.manage": "Manage shipments",
  "suppliers.manage": "Manage suppliers",
  "rates.manage": "Manage exchange rates",
  "orders.create": "Create orders",
  "orders.read.own": "Read own orders",
  "orders.submit.own": "Submit own orders",
  "orders.approve.department": "Approve eligible orders",
  "orders.review.department": "Review department orders",
  "orders.manage": "Manage orders",
  "orders.read.all": "Read all orders",
  "settings.manage": "Manage settings",
  "departments.manage": "Manage departments",
  "users.read": "View users",
  "users.manage": "Manage users",
  "roles.read": "View permissions",
  "roles.manage": "Assign access",
  "audit.read": "View audit log",
  "products.manage": "Legacy products",
  "prices.manage": "Legacy prices",
};
function roleTitle(name: string) {
  return name
    .toLowerCase()
    .split("_")
    .map((w) => w.charAt(0).toUpperCase() + w.slice(1))
    .join(" ");
}
function toggle(values: string[], value: string) {
  return values.includes(value)
    ? values.filter((v) => v !== value)
    : [...values, value];
}
function same(a: string[], b: string[]) {
  return a.length === b.length && a.every((v) => b.includes(v));
}
export function AccessDialog({
  account,
  close,
}: {
  account: Account;
  close: (saved?: boolean) => void;
}) {
  const { user } = useSession();
  const self = user.id === account.id;
  const edit = !self && user.permissions.includes("roles.manage");
  const initial = account.roles?.map((r) => r.role.name) ?? [];
  const extras = account.grants?.map((g) => g.permission.code) ?? [];
  const [roles, setRoles] = useState(initial);
  const [additional, setAdditional] = useState(extras);
  const [limited, setLimited] = useState(account.approvalLimitNok != null);
  const [amount, setAmount] = useState(
    decimalText(account.approvalLimitNok ?? ""),
  );
  const approver = roles.includes("APPROVER");
  const parsed = parseDecimal(amount.trim(), 2, 0.01, 999999999999.99);
  const limit = limited ? parsed.value : null;
  const invalid = approver && limited && (!limit || !!parsed.error);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const dialog = useRef<HTMLDialogElement>(null);
  useEffect(() => {
    const d = dialog.current!;
    d.showModal();
    return () => d.close();
  }, []);
  const query = useQuery({
    queryKey: ["administration", "access", account.id, account.version],
    queryFn: async ({ signal }) =>
      (
        await api<{ data: Catalog }>(
          "/users/roles?userId=" + account.id,
          undefined,
          signal,
        )
      ).data,
  });
  const data = query.data;
  const inherited = new Set(
    data?.roles
      .filter((r) => roles.includes(r.name))
      .flatMap((r) => r.permissions),
  );
  const grants = additional.filter((g) => !inherited.has(g));
  const permissions = [...inherited, ...grants].sort();
  const dirty =
    (approver && limit !== (account.approvalLimitNok ?? null)) ||
    !same(initial, roles) ||
    !same(extras, grants);
  async function dismiss() {
    if (!busy && (!dirty || (await confirmDiscard("access changes")))) close();
  }
  async function save(form: HTMLFormElement) {
    if (invalid || !dirty || busy || !edit || data?.version !== account.version)
      return;
    if (
      !(await confirmAction(
        "Update access for " + account.username + "?",
        "Roles: " +
          roles.map(roleTitle).join(", ") +
          "\nAdditional permissions: " +
          (grants.map((g) => labels[g]).join(", ") || "None") +
          (approver
            ? "\nPO approval limit: " +
              (limit ? decimalText(limit) + " NOK excluding VAT" : "Unlimited")
            : "") +
          "\n\nThis signs the user out and cancels outstanding recovery codes.",
        "Update Access",
      ))
    )
      return;
    setBusy(true);
    setError("");
    try {
      await api("/users/" + account.id + "/access", {
        roles,
        grants,
        ...(approver ? { approvalLimitNok: limit } : {}),
        version: account.version,
        currentPassword: new FormData(form).get("currentPassword"),
      });
      close(true);
    } catch (e) {
      setError(e instanceof Error ? e.message : "Could not update access.");
      const field = form.elements.namedItem("currentPassword");
      if (field instanceof HTMLInputElement) field.value = "";
      setBusy(false);
    }
  }
  return (
    <dialog
      className="register supplier-dialog max-w-3xl"
      ref={dialog}
      aria-labelledby="access-title"
      onCancel={(e) => {
        e.preventDefault();
        void dismiss();
      }}
    >
      <form
        className="flex flex-col max-h-[94dvh]"
        onSubmit={(e) => {
          e.preventDefault();
          void save(e.currentTarget);
        }}
      >
        <header className="bar">
          <h1 id="access-title">Permissions · {account.username}</h1>
          <span>
            {account.displayName} · {account.department.name}
          </span>
        </header>
        <div className="overflow-auto p-3 grid gap-3">
          {query.isPending ? (
            <Spinner label="Loading permissions" />
          ) : !data || data.version !== account.version ? (
            <p role="alert">
              {query.error?.message ??
                "Account changed. Close and reopen permissions."}
            </p>
          ) : (
            <>
              {self && (
                <p>Another administrator must change your own access.</p>
              )}
              <fieldset
                disabled={!edit || busy}
                className="grid sm:grid-cols-2 gap-4"
              >
                <div>
                  <h2>Roles</h2>
                  {data.roles.map((r) => (
                    <label
                      key={r.name}
                      className="grid-cols-[auto_1fr] items-center min-h-8"
                    >
                      <input
                        className="size-4!"
                        type="checkbox"
                        checked={roles.includes(r.name)}
                        disabled={r.name === "EMPLOYEE"}
                        onChange={() => setRoles(toggle(roles, r.name))}
                      />
                      {roleTitle(r.name)}
                    </label>
                  ))}
                </div>
                <div>
                  <h2>Additional permissions</h2>
                  {data.grants.map((g) => (
                    <label
                      key={g}
                      className="grid-cols-[auto_1fr] items-center min-h-8"
                    >
                      <input
                        type="checkbox"
                        className="size-4!"
                        checked={inherited.has(g) || grants.includes(g)}
                        disabled={inherited.has(g)}
                        onChange={() => setAdditional(toggle(additional, g))}
                      />
                      <span>
                        {labels[g]}
                        {inherited.has(g) ? " (from role)" : ""}
                      </span>
                    </label>
                  ))}
                </div>
              </fieldset>
              {approver && (
                <fieldset disabled={!edit || busy} className="grid gap-2">
                  <div className="grid sm:grid-cols-2 gap-3">
                    <label>
                      PO approval limit
                      <select
                        value={limited ? "limited" : "unlimited"}
                        onChange={(e) =>
                          setLimited(e.target.value === "limited")
                        }
                      >
                        <option value="unlimited">Unlimited</option>
                        <option value="limited">Set a maximum</option>
                      </select>
                    </label>
                    {limited && (
                      <label>
                        Maximum per PO (NOK excl. VAT)
                        <input
                          value={amount}
                          inputMode="decimal"
                          required
                          maxLength={15}
                          placeholder="50000,00"
                          aria-describedby="limit-help"
                          onChange={(e) => setAmount(e.target.value)}
                        />
                      </label>
                    )}
                  </div>
                  <p id="limit-help" className="text-support">
                    Orders at the limit are allowed. The saved exchange rate
                    applies after discounts. Reviewers can still return orders
                    above their limit.
                  </p>
                  {invalid && (
                    <p role="alert">
                      {parsed.error || "Enter a positive amount."}
                    </p>
                  )}
                </fieldset>
              )}
              {(permissions.includes("receipts.create") ||
                permissions.includes("receipts.reverse")) && (
                <p className="text-support">
                  Receipt permissions include viewing approved and received
                  orders across departments.
                </p>
              )}
              <section>
                <h2>{dirty ? "Access after saving" : "Effective access"}</h2>
                {!account.active || !account.department.active ? (
                  <p>
                    Sign-in disabled. These assignments apply only when the
                    account and department are active.
                  </p>
                ) : (
                  <>
                    {roles.includes("APPROVER") && (
                      <p className="mb-2">
                        PO approval scope ·{" "}
                        {data.scope.join(", ") || "No current assignment"}.
                        Named assignments and self-approval restrictions apply.
                      </p>
                    )}
                    <ul className="grid sm:grid-cols-2 text-support gap-x-3 gap-y-1">
                      {permissions.map((code) => (
                        <li key={code} title={code}>
                          {labels[code] ?? code}
                        </li>
                      ))}
                    </ul>
                  </>
                )}
              </section>
              {dirty && edit && (
                <label>
                  Your Administrator Password
                  <input
                    type="password"
                    name="currentPassword"
                    autoComplete="current-password"
                    required
                    maxLength={256}
                  />
                </label>
              )}
            </>
          )}
          {error && <p role="alert">{error}</p>}
        </div>
        <footer className="bar justify-end">
          {edit && (
            <button
              disabled={
                invalid || !dirty || busy || account.version !== data?.version
              }
            >
              Save Access
            </button>
          )}
          <button type="button" disabled={busy} onClick={() => void dismiss()}>
            Close
          </button>
        </footer>
      </form>
    </dialog>
  );
}
