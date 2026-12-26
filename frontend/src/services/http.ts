import { QueryClient } from "@tanstack/react-query";
export const client = new QueryClient({
  defaultOptions: {
    queries: { retry: false },
    mutations: { retry: false, gcTime: 0 },
  },
});
// Cache only versioned workspace data and user-scoped lists. Hidden tabs stop polling.
export const workspaceCache = {
  staleTime: 10000,
  gcTime: 120000,
  refetchOnWindowFocus: "always",
} as const;
export const listCache = {
  ...workspaceCache,
  refetchInterval: 60000,
  refetchIntervalInBackground: false,
} as const;
export interface User {
  approvalLimitNok?: string | null;
  generalApprovers?: string[];
  approvalDepartments?: { id: number; name: string }[];
  id: number;
  username: string;
  displayName: string;
  department: { id: number; name: string };
  roles: string[];
  permissions: string[];
}
class Unauthorized extends Error {}
let token = "";
// Keep only the session query, including during an in-flight /auth/me check.
export function clearProtectedData() {
  client.removeQueries({
    predicate: (query) => query.queryKey[0] !== "session",
  });
}
export function accessKey(user: User) {
  return JSON.stringify([
    user.id,
    user.department.id,
    user.permissions,
    user.roles,
    user.generalApprovers,
    user.approvalLimitNok,
    user.approvalDepartments?.map((d) => d.id).sort((a, b) => a - b),
  ]);
}
export function endSession() {
  token = "";
  clearProtectedData();
  client.setQueryData(["session"], null);
}
export async function api<T>(
  path: string,
  body?: object,
  signal?: AbortSignal,
): Promise<T> {
  if (body && !token) {
    const result = await api<{ data: { csrfToken: string } }>("/auth/csrf");
    token = result.data.csrfToken;
  }
  const response = await fetch("/api/v1" + path, {
    method: body ? "POST" : "GET",
    credentials: "same-origin",
    cache: "no-store",
    signal,
    headers: body
      ? { "Content-Type": "application/json", "X-CSRF-Token": token }
      : {},
    body: body ? JSON.stringify(body) : undefined,
  });
  const result =
    response.status === 204 ? null : await response.json().catch(() => null);
  if (!response.ok) {
    if (response.status === 401 && path !== "/auth/login") {
      if (path !== "/auth/me") endSession();
      throw new Unauthorized("Sign in to continue.");
    }
    if (result?.error?.code === "CSRF_FAILED") {
      token = "";
      void client.invalidateQueries({ queryKey: ["session"] });
    }
    throw new Error(
      result?.error?.message ??
        "Cannot reach the Procura API. Check the backend connection.",
    );
  }
  if (result?.data?.csrfToken) token = result.data.csrfToken;
  return result;
}
export async function session(signal: AbortSignal) {
  try {
    const user = (await api<{ data: User }>("/auth/me", undefined, signal))
      .data;
    const previous = client.getQueryData<User | null>(["session"]);
    if (previous && accessKey(previous) !== accessKey(user)) {
      token = "";
      clearProtectedData();
    }
    return user;
  } catch (e) {
    if (e instanceof Unauthorized) {
      token = "";
      clearProtectedData();
      return null;
    }
    throw e;
  }
}
