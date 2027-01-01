import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useState,
  type ReactNode,
} from "react";
import { api } from "@/api/client";
import { clearSession, getSessionToken } from "@/api/session";
import type { Me } from "@/api/types";

type AuthContextValue = {
  me: Me | null;
  boot: boolean;
  refresh: () => Promise<void>;
  signOut: () => void;
};

const AuthContext = createContext<AuthContextValue | null>(null);

export function AuthProvider({ children }: { children: ReactNode }) {
  const [me, setMe] = useState<Me | null>(null);
  const [boot, setBoot] = useState(true);

  const refresh = useCallback(async () => {
    if (!getSessionToken()) {
      setMe(null);
      setBoot(false);
      return;
    }
    try {
      setMe(await api<Me>("/api/auth/me"));
    } catch {
      clearSession();
      setMe(null);
    } finally {
      setBoot(false);
    }
  }, []);

  useEffect(() => {
    void refresh();
  }, [refresh]);

  const signOut = useCallback(() => {
    clearSession();
    setMe(null);
  }, []);

  const value = useMemo(
    () => ({ me, boot, refresh, signOut }),
    [me, boot, refresh, signOut],
  );

  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>;
}

export function useAuth(): AuthContextValue {
  const ctx = useContext(AuthContext);
  if (!ctx) {
    throw new Error("useAuth must be used inside AuthProvider");
  }
  return ctx;
}
