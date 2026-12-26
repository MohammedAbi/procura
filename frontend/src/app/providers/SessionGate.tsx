import { PasswordAction } from "../../components/PasswordAction";
import { Spinner } from "../../components/ui/Spinner";
import { useMutation, useQuery } from "@tanstack/react-query";
import { type ReactNode } from "react";
import { Layers } from "lucide-react";
import {
  client,
  api,
  session,
  endSession,
  clearProtectedData,
  accessKey,
  type User,
} from "../../services/http";
import { Session } from "./session";

export function SessionGate({ children }: { children: ReactNode }) {
  const account = useQuery({
    queryKey: ["session"],
    queryFn: ({ signal }) => session(signal),
  });
  const login = useMutation({
    mutationFn: async (form: FormData) => {
      const body = Object.fromEntries(form);
      form.delete("password");
      const result = await api<{ data: { user: User } }>("/auth/login", body);
      return result.data.user;
    },
    onSuccess: async (user) => {
      await client.cancelQueries({ queryKey: ["session"] });
      clearProtectedData();
      client.setQueryData(["session"], user);
    },
  });
  const logout = useMutation({
    mutationFn: async () => {
      await api("/auth/logout", {});
      await client.cancelQueries();
      endSession();
      login.reset();
    },
  });
  if (account.isPending)
    return (
      <div className="flex min-h-dvh items-center">
        <Spinner placement="center" label="Checking session" />
      </div>
    );
  if (account.isError && !account.data)
    return (
      <div role="alert" className="p-4">
        {account.error.message}{" "}
        <button className="underline" onClick={() => void account.refetch()}>
          Retry
        </button>
      </div>
    );
  if (!account.data)
    return (
      <main className="min-h-dvh grid place-items-center p-4">
        <title>Sign in · Procura</title>
        <form
          className="w-full max-w-sm border border-strong bg-surface rounded-panel"
          onSubmit={(e) => {
            e.preventDefault();
            login.mutate(new FormData(e.currentTarget));
          }}
        >
          <h1 className="flex items-center gap-2 bg-navigation border-b border-line px-4 py-3">
            <Layers size={20} aria-hidden />
            Procura
          </h1>
          <div className="grid gap-3 p-4 text-label">
            <label>
              Username
              <input
                className="mt-1 block w-full h-input px-2 border border-strong rounded-panel"
                name="username"
                required
                autoComplete="username"
              />
            </label>
            <label>
              Password
              <input
                className="mt-1 block w-full h-input px-2 border border-strong rounded-panel"
                type="password"
                name="password"
                required
                autoComplete="current-password"
              />
            </label>
            {login.error && <p role="alert">{login.error.message}</p>}
            <button
              className="h-button font-semibold bg-toolbar border border-strong rounded-panel hover:bg-navigation"
              disabled={login.isPending}
            >
              {login.isPending ? <Spinner label="Signing in" /> : "Sign In"}
            </button>
            <PasswordAction mode="recover" className="underline" />
          </div>
        </form>
      </main>
    );
  return (
    <Session.Provider
      key={accessKey(account.data)}
      value={{
        user: account.data,
        signOut: () => logout.mutate(),
        busy: logout.isPending,
      }}
    >
      {logout.error && <p role="alert">{logout.error.message}</p>}
      {children}
    </Session.Provider>
  );
}
