import { PasswordAction } from "../../components/PasswordAction";
import { useRef, useState, useEffect } from "react";
import { useQuery, useMutation } from "@tanstack/react-query";
import { api } from "../../services/http";
import { useSession } from "../../app/providers/session";
import {
  confirmAction,
  confirmDiscard,
} from "../../components/ui/confirmAction";
import { Spinner } from "../../components/ui/Spinner";
export type Account = {
  id: number;
  version: number;
  departmentId: number;
  approvalLimitNok?: string | null;
  username: string;
  displayName: string;
  active: boolean;
  department: { name: string; active: boolean };
  grants?: { permission: { code: string } }[];
  roles?: {
    role: { name: string; permissions: { permission: { code: string } }[] };
  }[];
};
type Saved = Pick<Account, "username" | "active">;
type Department = { id: number; name: string; active: boolean };
export function UserDialog({
  account,
  close,
}: {
  account?: Account;
  close: (saved?: Saved) => void;
}) {
  const { user } = useSession();
  const self = account?.id === user.id;
  const ref = useRef<HTMLDialogElement>(null);
  const [dirty, mark] = useState(false);
  const [active, setActive] = useState(account?.active ?? true);
  const [error, setError] = useState("");
  const departments = useQuery({
    queryKey: ["departments", "user-editor"],
    queryFn: async ({ signal }) =>
      (
        await api<{ data: Department[] }>("/departments", undefined, signal)
      ).data.filter((d) => d.active),
  });
  useEffect(() => {
    const dialog = ref.current!;
    dialog.showModal();
    return () => dialog.close();
  }, []);
  const save = useMutation({
    gcTime: 0,
    mutationFn: async (data: FormData) => {
      const profile = {
        displayName: String(data.get("displayName")).trim(),
        departmentId: self
          ? user.department.id
          : Number(data.get("departmentId")),
      };
      const payload = account
        ? { ...profile, active, version: account.version }
        : {
            ...profile,
            username: data.get("username"),
            password: data.get("password"),
          };
      data.delete("password");
      data.delete("repeat");
      return (
        await api<{ data: Saved }>(
          account ? "/users/" + account.id : "/users",
          payload,
        )
      ).data;
    },
    onSuccess: close,
  });
  async function dismiss() {
    if (!save.isPending && (!dirty || (await confirmDiscard("user changes"))))
      close();
  }
  async function submit(form: HTMLFormElement) {
    if (save.isPending) return;
    setError("");
    if (!account) {
      const data = new FormData(form);
      if (String(data.get("password")).trim().length < 16)
        return setError(
          "Enter at least 16 password characters, excluding surrounding spaces.",
        );
      if (data.get("password") !== data.get("repeat"))
        return setError("Passwords do not match.");
    } else if (account.active !== active) {
      const action = active ? "Reactivate" : "Deactivate";
      if (
        !(await confirmAction(
          action + " user?",
          active
            ? account.username +
                " will regain access with their existing roles."
            : account.username +
                " will lose access and existing sessions will be invalidated.",
          action,
        ))
      )
        return;
    }
    save.mutate(new FormData(form));
  }
  return (
    <dialog
      ref={ref}
      aria-labelledby="user-title"
      className="register supplier-dialog max-w-lg"
      onCancel={(e) => {
        e.preventDefault();
        void dismiss();
      }}
    >
      <form
        onChange={() => mark(true)}
        onSubmit={(e) => {
          e.preventDefault();
          void submit(e.currentTarget);
        }}
      >
        <header className="bar">
          <h1 id="user-title">
            {account ? "Edit User · " + account.username : "New User"}
          </h1>
        </header>
        <fieldset className="grid gap-3 p-3" disabled={save.isPending}>
          {!account && (
            <label>
              Username
              <input
                name="username"
                required
                autoComplete="off"
                pattern="[A-Za-z0-9._\-]+"
                maxLength={64}
                title="Letters, numbers, dots, underscores and hyphens"
              />
            </label>
          )}
          <label>
            Display Name
            <input
              name="displayName"
              required
              maxLength={120}
              pattern=".*\S.*"
              defaultValue={account?.displayName}
            />
          </label>
          {departments.isPending ? (
            <Spinner label="Loading departments" />
          ) : departments.error ? (
            <p role="alert">{departments.error.message}</p>
          ) : (
            <label>
              Department
              <select
                name="departmentId"
                required
                disabled={self}
                defaultValue={
                  departments.data.some((d) => d.id === account?.departmentId)
                    ? account?.departmentId
                    : ""
                }
              >
                <option value="">Select active department</option>
                {departments.data.map((d) => (
                  <option key={d.id} value={d.id}>
                    {d.name}
                  </option>
                ))}
              </select>
            </label>
          )}
          {account ? (
            <>
              <label>
                Status
                <select
                  disabled={self}
                  value={active ? "active" : "inactive"}
                  onChange={(e) => setActive(e.target.value === "active")}
                >
                  <option value="active">Active</option>
                  <option value="inactive">Inactive</option>
                </select>
              </label>
              <p className="text-support">
                {self
                  ? "Another administrator must change your department or status."
                  : "Changing the department or status invalidates existing sessions. Roles are preserved."}
              </p>
            </>
          ) : (
            <>
              <label>
                Initial Password
                <input
                  type="password"
                  name="password"
                  autoComplete="new-password"
                  minLength={16}
                  maxLength={256}
                  required
                />
              </label>
              <label>
                Confirm Password
                <input
                  type="password"
                  name="repeat"
                  autoComplete="new-password"
                  minLength={16}
                  maxLength={256}
                  required
                />
              </label>
              <p className="text-support">
                Use at least 16 characters. New users are active with the
                Employee role. Share the password privately.
              </p>
            </>
          )}
          {(error || save.error) && (
            <p role="alert">{error || save.error?.message}</p>
          )}
        </fieldset>
        <footer className="bar justify-end">
          {account?.active && !self && !dirty && (
            <PasswordAction
              mode="reset"
              className="mr-auto"
              target={account}
              onReset={() => close(account)}
            />
          )}
          <button disabled={save.isPending || !departments.data || !dirty}>
            {save.isPending ? (
              <Spinner label="Saving user" />
            ) : account ? (
              "Save Changes"
            ) : (
              "Create User"
            )}
          </button>
          <button
            type="button"
            disabled={save.isPending}
            onClick={() => void dismiss()}
          >
            Cancel
          </button>
        </footer>
      </form>
    </dialog>
  );
}
