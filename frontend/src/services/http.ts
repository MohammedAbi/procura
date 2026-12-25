import { QueryClient } from "@tanstack/react-query";
export const client = new QueryClient({
  defaultOptions: {
    queries: { retry: false },
    mutations: { retry: false, gcTime: 0 },
  },
});
export interface User {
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
export function endSession() {
  token = "";
  client.removeQueries({ queryKey: ["shipments"] });
  client.removeQueries({ queryKey: ["orders"] });
  client.removeQueries({ queryKey: ["quotations"] });
  client.removeQueries({ queryKey: ["customers"] });
  client.removeQueries({ queryKey: ["suppliers"] });
  client.removeQueries({ queryKey: ["departments"] });
  client.removeQueries({ queryKey: ["products"] });
  client.removeQueries({ queryKey: ["prices"] });
  client.removeQueries({ queryKey: ["exchange-rates"] });
  client.removeQueries({ queryKey: ["administration"] });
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
    return (await api<{ data: User }>("/auth/me", undefined, signal)).data;
  } catch (e) {
    if (e instanceof Unauthorized) {
      token = "";
      client.removeQueries({ queryKey: ["shipments"] });
      client.removeQueries({ queryKey: ["orders"] });
      client.removeQueries({ queryKey: ["quotations"] });
      client.removeQueries({ queryKey: ["customers"] });
      client.removeQueries({ queryKey: ["suppliers"] });
      client.removeQueries({ queryKey: ["departments"] });
      client.removeQueries({ queryKey: ["products"] });
      client.removeQueries({ queryKey: ["prices"] });
      return null;
    }
    throw e;
  }
}
