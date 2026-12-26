import { confirmAction } from "../../components/ui/confirmAction";
import { useQuery, useMutation } from "@tanstack/react-query";
import { api, client } from "../../services/http";
import { useState, type ReactNode } from "react";
type Policy = {
  version: number;
  primaryId: number;
  alternateId: number | null;
  delegateId: number | null;
  until: string | null;
  active: boolean;
};
type Coverage = {
  general: boolean;
  version: number;
  names: string[];
  users: {
    id: number;
    username: string;
    displayName: string;
    approvalLimitNok: string | null;
  }[];
  departments: {
    id: number;
    name: string;
    approval: Policy | null;
    eligible: string[];
  }[];
};
export function Approvers() {
  const path = "/approval-policies";
  const [notice, setNotice] = useState("");
  const [selected, select] = useState("");
  const query = useQuery({
    queryKey: ["departments", "approval"],
    queryFn: async () => (await api<{ data: Coverage }>(path)).data,
  });
  const dept =
    query.data?.departments.find((d) => String(d.id) === selected) ??
    query.data?.departments[0];
  const policy = dept?.approval;
  const save = useMutation({
    mutationFn: async (form: FormData) => {
      if (!dept) return;
      setNotice("");
      await api(path + "/" + dept.id, {
        version: policy?.version ?? 0,
        active: form.has("active"),
        primaryId: Number(form.get("primaryId")),
        alternateId: Number(form.get("alternateId")) || null,
        delegateId: Number(form.get("delegateId")) || null,
        until: form.get("until") || null,
      });
      await Promise.all(
        ["departments", "orders", "session"].map((key) =>
          client.invalidateQueries({ queryKey: [key] }),
        ),
      );
      setNotice("Saved approval assignments for " + dept.name + ".");
    },
  });
  const gaps = query.data?.departments
    .filter((d) => !d.eligible.length)
    .map((d) => d.name);
  return (
    <details className="border-b border-line p-3">
      <summary className="cursor-pointer font-semibold">
        PO Approvers ·{" "}
        {query.data?.general ? "All departments" : "By department"}
        {!query.data?.general && gaps?.length
          ? " · Departments without coverage: " + gaps.length
          : ""}
      </summary>
      {query.data && (
        <Routing key={query.data.version} data={query.data}>
          {!query.data?.general && (
            <>
              {gaps?.length ? (
                <p className="max-h-20 overflow-auto">
                  No approver assigned in {gaps.join(", ")}.
                </p>
              ) : null}
              <p className="my-2">
                Active assignments replace the department default. Only existing
                approvers can be assigned. An alternate can review immediately.
                A delegate can review through the selected date in Oslo. Nobody
                can approve their own order.
              </p>
              {dept && (
                <>
                  <label className="max-w-sm">
                    Department
                    <select
                      value={dept.id}
                      disabled={save.isPending}
                      onChange={(e) => {
                        select(e.target.value);
                        save.reset();
                        setNotice("");
                      }}
                    >
                      {query.data?.departments.map((d) => (
                        <option key={d.id} value={d.id}>
                          {d.name}
                        </option>
                      ))}
                    </select>
                  </label>
                  <p className="my-2">
                    Eligible now · {dept.eligible.join(", ") || "None"}
                    {dept.eligible.length === 1 &&
                      " · Add an alternate for this approver’s own orders."}
                  </p>
                  <form
                    key={dept.id + "-" + policy?.version}
                    onSubmit={(e) => {
                      e.preventDefault();
                      save.mutate(new FormData(e.currentTarget));
                    }}
                  >
                    <fieldset disabled={save.isPending} className="entry">
                      {(
                        ["primaryId", "alternateId", "delegateId"] as const
                      ).map((key, i) => (
                        <label key={key}>
                          {
                            [
                              "Primary approver",
                              "Alternate approver",
                              "Temporary delegate",
                            ][i]
                          }
                          <select
                            name={key}
                            defaultValue={policy?.[key] ?? ""}
                            required={!i}
                          >
                            <option value="">
                              {i ? "None" : "Select approver"}
                            </option>
                            {query.data?.users.map((u) => (
                              <option value={u.id} key={u.id}>
                                {u.username} · {u.displayName} ·{" "}
                                {u.approvalLimitNok
                                  ? u.approvalLimitNok.replace(".", ",") +
                                    " NOK"
                                  : "Unlimited"}
                              </option>
                            ))}
                          </select>
                        </label>
                      ))}
                      <label>
                        Delegate through
                        <input
                          type="date"
                          name="until"
                          defaultValue={policy?.until?.slice(0, 10)}
                        />
                      </label>
                      <label className="flex! items-center">
                        <input
                          type="checkbox"
                          name="active"
                          defaultChecked={policy?.active ?? true}
                        />
                        Active assignments
                      </label>
                      <button>Save Approvers</button>
                    </fieldset>
                  </form>
                </>
              )}
            </>
          )}
        </Routing>
      )}
      {(query.error || save.error) && (
        <p role="alert">{(query.error ?? save.error)?.message}</p>
      )}
      <p role="status">{notice}</p>
    </details>
  );
}

function Routing({ data, children }: { data: Coverage; children: ReactNode }) {
  const [general, setGeneral] = useState(data.general);
  const [names, setNames] = useState(() =>
    [0, 1, 2].map((i) => data.names[i] ?? ""),
  );
  const [pending, setPending] = useState(false);
  const [error, setError] = useState("");
  const find = (name: string) => data.users.find((u) => u.username === name);
  const changed =
    general !== data.general ||
    (general && names.some((name, i) => name !== data.names[i]));
  const ready = !general || (names.every(find) && new Set(names).size === 3);
  async function save(form: HTMLFormElement) {
    if (!changed || pending || !ready) return;
    if (
      !(await confirmAction(
        "Change PO approval routing?",
        (general
          ? "All departments will use " + names.join(", ") + "."
          : "Saved department assignments and defaults will apply again.") +
          " This affects open approvals immediately. Named orders keep their assigned reviewer.",
        "Save Routing",
      ))
    )
      return;
    setPending(true);
    setError("");
    try {
      await api("/approval-policies/company", {
        version: data.version,
        reviewers: general ? names.map((n) => find(n)?.id) : [],
        currentPassword: new FormData(form).get("currentPassword"),
      });
      await Promise.all(
        ["session", "departments", "orders", "administration"].map((key) =>
          client.invalidateQueries({ queryKey: [key] }),
        ),
      );
    } catch (e) {
      setError(e instanceof Error ? e.message : "Unable to save routing.");
      const password = form.elements.namedItem("currentPassword");
      if (password instanceof HTMLInputElement) password.value = "";
    } finally {
      setPending(false);
    }
  }
  const gaps = data.departments
    .filter((d) => !d.eligible.length)
    .map((d) => d.name);
  return (
    <>
      <form
        className="grid gap-2 border-b border-line py-3 mb-2"
        onSubmit={(e) => {
          e.preventDefault();
          void save(e.currentTarget);
        }}
      >
        <fieldset className="entry" disabled={pending}>
          <label>
            Approval routing
            <select
              value={general ? "company" : "department"}
              onChange={(e) => {
                setGeneral(e.target.value === "company");
                setError("");
              }}
            >
              <option value="department">By department</option>
              <option value="company">All departments</option>
            </select>
          </label>
          {general &&
            names.map((name, index) => (
              <label key={index}>
                Approver {index + 1}
                <select
                  value={name}
                  required
                  onChange={(e) => {
                    setError("");
                    setNames(
                      names.map((v, i) => (i === index ? e.target.value : v)),
                    );
                  }}
                >
                  <option value="">Select approver</option>
                  {name && !find(name) && (
                    <option disabled value={name}>
                      {name} (unavailable)
                    </option>
                  )}
                  {data.users.map((u) => (
                    <option
                      key={u.id}
                      value={u.username}
                      disabled={
                        u.username !== name && names.includes(u.username)
                      }
                    >
                      {u.username} · {u.displayName} ·{" "}
                      {u.approvalLimitNok
                        ? u.approvalLimitNok.replace(".", ",") + " NOK"
                        : "Unlimited"}
                    </option>
                  ))}
                </select>
              </label>
            ))}
        </fieldset>
        <p className="text-support">
          Set each reviewer’s NOK limit excluding VAT under Users &amp;
          Permissions → Manage permissions.
        </p>
        {general && (
          <p className="text-support">
            Select three different active approvers. Any independent reviewer
            with a sufficient limit can approve an unassigned PO. Only the named
            reviewer can approve an assigned PO. Any other eligible reviewer can
            return it. The creator cannot review their own order.
          </p>
        )}
        {general && data.users.length < 3 && (
          <p role="alert">
            Assign the Approver role to at least three active users in Users
            &amp; Permissions.
          </p>
        )}
        {general && names.some((n) => n && !find(n)) && (
          <p role="alert">Replace unavailable approvers before saving.</p>
        )}
        {!general && data.general && (
          <p>
            {gaps.length
              ? "Departments without coverage: " + gaps.join(", ")
              : "Every active department has an approver."}{" "}
            Saved department assignments will resume.
          </p>
        )}
        {changed && (
          <fieldset
            className="flex flex-wrap items-end gap-2"
            disabled={pending}
          >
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
            <button disabled={!ready}>Save Routing</button>
            <button
              type="button"
              onClick={() => {
                setGeneral(data.general);
                setNames([0, 1, 2].map((i) => data.names[i] ?? ""));
                setError("");
              }}
            >
              Cancel
            </button>
          </fieldset>
        )}
        {error && <p role="alert">{error}</p>}
      </form>
      {!general && children}
    </>
  );
}
