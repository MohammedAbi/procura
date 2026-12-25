import { createContext, useContext } from "react";
import type { User } from "../../services/http";
export const Session = createContext<{
  user: User;
  signOut: () => void;
  busy: boolean;
} | null>(null);
export function useSession() {
  const session = useContext(Session);
  if (!session) throw new Error("Missing session");
  return session;
}
