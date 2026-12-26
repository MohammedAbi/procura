import { useState, useRef, useEffect } from "react";
import { createPortal } from "react-dom";
import { api, client, endSession } from "../services/http";
import "../features/registers/registers.css";

type Props = {
  mode: "change" | "recover" | "reset";
  target?: { id: number; username: string; version: number };
  onReset?: () => void;
  className?: string;
};
export function PasswordAction({ mode, target, onReset, className }: Props) {
  const [open, setOpen] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [result, setResult] = useState("");
  const ref = useRef<HTMLDialogElement>(null);
  const reset = mode === "reset",
    recover = mode === "recover";
  const title = reset
    ? "Reset Password"
    : recover
      ? "Recover Account"
      : "Change Password";
  useEffect(() => {
    if (open) ref.current?.showModal();
  }, [open]);
  function close() {
    if (busy) return;
    ref.current?.close();
    setOpen(false);
    setError("");
    setResult("");
    if (reset && result) onReset?.();
  }
  async function submit(form: HTMLFormElement) {
    if (busy) return;
    const values = new FormData(form);
    const password = String(values.get("password"));
    if (!reset && password.trim().length < 16)
      return setError(
        "Use at least 16 characters excluding surrounding spaces.",
      );
    if (!reset && password !== values.get("repeat"))
      return setError("Passwords do not match.");
    setBusy(true);
    setError("");
    try {
      const currentPassword = values.get("currentPassword");
      if (reset && target) {
        const response = await api<{ data: { code: string } }>(
          "/auth/reset-password",
          { id: target.id, version: target.version, currentPassword },
        );
        setResult(response.data.code);
      } else if (recover) {
        await api("/auth/recover", { code: values.get("code"), password });
        setResult("Password saved. Sign in with your new password.");
      } else {
        await api("/auth/change-password", { currentPassword, password });
        await client.cancelQueries();
        endSession();
      }
    } catch (e) {
      setError(e instanceof Error ? e.message : "Please try again.");
    } finally {
      setBusy(false);
    }
  }
  return (
    <>
      <button type="button" className={className} onClick={() => setOpen(true)}>
        {recover ? "Forgot Password?" : title}
      </button>
      {open &&
        createPortal(
          <dialog
            ref={ref}
            aria-label={title}
            className="register supplier-dialog max-w-md"
            onCancel={(e) => {
              e.preventDefault();
              close();
            }}
            onChange={(e) => e.stopPropagation()}
          >
            <header className="bar">
              <h1>{title}</h1>
            </header>
            {result ? (
              <div className="grid gap-3 p-3" role="status">
                {reset ? (
                  <>
                    <p>
                      Give this single-use code privately to {target?.username}.
                      It expires in 15 minutes and is shown only here.
                    </p>
                    <label>
                      Recovery Code
                      <input
                        readOnly
                        className="font-mono"
                        onFocus={(e) => e.currentTarget.select()}
                        value={result}
                      />
                    </label>
                    <p>
                      On the sign-in screen, choose Forgot Password? to use the
                      code.
                    </p>
                  </>
                ) : (
                  <p>{result}</p>
                )}
                <button
                  type="button"
                  className="justify-self-end"
                  onClick={close}
                >
                  Done
                </button>
              </div>
            ) : (
              <form
                onSubmit={(e) => {
                  e.stopPropagation();
                  e.preventDefault();
                  void submit(e.currentTarget);
                }}
              >
                <fieldset disabled={busy} className="grid gap-3 p-3">
                  {reset ? (
                    <p>
                      Verify the identity of <strong>{target?.username}</strong>{" "}
                      first. Issuing a code immediately disables their password,
                      previous codes and all sessions. If the code expires,
                      issue another.
                    </p>
                  ) : recover ? (
                    <>
                      <p>
                        Ask an administrator for a single-use recovery code
                        after verifying your identity.
                      </p>
                      <label>
                        Recovery Code
                        <input
                          name="code"
                          required
                          autoComplete="one-time-code"
                          minLength={32}
                          maxLength={32}
                        />
                      </label>
                    </>
                  ) : (
                    <p>
                      Changing your password signs you out on every device. Sign
                      in again with your new password.
                    </p>
                  )}
                  {!recover && (
                    <label>
                      {reset
                        ? "Your Administrator Password"
                        : "Current Password"}
                      <input
                        type="password"
                        autoComplete="current-password"
                        name="currentPassword"
                        required
                        maxLength={256}
                      />
                    </label>
                  )}
                  {!reset && (
                    <>
                      <label>
                        New Password (at least 16 characters)
                        <input
                          type="password"
                          name="password"
                          autoComplete="new-password"
                          required
                          minLength={16}
                          maxLength={256}
                        />
                      </label>
                      <label>
                        Confirm Password
                        <input
                          type="password"
                          name="repeat"
                          autoComplete="new-password"
                          required
                          minLength={16}
                          maxLength={256}
                        />
                      </label>
                    </>
                  )}
                  {error && <p role="alert">{error}</p>}
                </fieldset>
                <footer className="bar justify-end">
                  <button disabled={busy}>
                    {reset ? "Issue Recovery Code" : "Save Password"}
                  </button>
                  <button type="button" disabled={busy} onClick={close}>
                    Cancel
                  </button>
                </footer>
              </form>
            )}
          </dialog>,
          document.body,
        )}
    </>
  );
}
