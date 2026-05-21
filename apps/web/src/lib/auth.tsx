"use client";

import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useState,
  type ReactNode,
} from "react";
import {
  controlPlaneLogin,
  exchangeDataPlaneToken,
  type LoginUser,
} from "./api";

interface Session {
  cpToken: string;
  dpToken: string;
  dpEndpoint: string;
  clientSlug: string;
  user: LoginUser;
}

interface AuthContextValue {
  session: Session | null;
  loading: boolean;
  login: (email: string, password: string, clientSlug: string) => Promise<void>;
  logout: () => void;
  refreshDpToken: () => Promise<void>;
}

const AuthContext = createContext<AuthContextValue | null>(null);

const STORAGE_KEY = "auditlens_session";

export function AuthProvider({ children }: { children: ReactNode }) {
  const [session, setSession] = useState<Session | null>(null);
  const [loading, setLoading] = useState(true);

  const refreshDpToken = useCallback(async () => {
    if (!session) return;
    const exchanged = await exchangeDataPlaneToken(session.cpToken);
    const updated = {
      ...session,
      dpToken: exchanged.dataPlaneToken,
      dpEndpoint: exchanged.dataPlaneEndpoint,
    };
    setSession(updated);
    localStorage.setItem(STORAGE_KEY, JSON.stringify(updated));
  }, [session]);

  useEffect(() => {
    const raw = localStorage.getItem(STORAGE_KEY);
    if (raw) {
      try {
        setSession(JSON.parse(raw) as Session);
      } catch {
        localStorage.removeItem(STORAGE_KEY);
      }
    }
    setLoading(false);
  }, []);

  useEffect(() => {
    if (!session) return;
    const interval = setInterval(() => {
      refreshDpToken().catch(() => {});
    }, 12 * 60 * 1000);
    return () => clearInterval(interval);
  }, [session, refreshDpToken]);

  const login = async (email: string, password: string, clientSlug: string) => {
    const { token, user } = await controlPlaneLogin(email, password, clientSlug);
    const exchanged = await exchangeDataPlaneToken(token);
    const newSession: Session = {
      cpToken: token,
      dpToken: exchanged.dataPlaneToken,
      dpEndpoint: exchanged.dataPlaneEndpoint,
      clientSlug,
      user,
    };
    setSession(newSession);
    localStorage.setItem(STORAGE_KEY, JSON.stringify(newSession));
  };

  const logout = () => {
    setSession(null);
    localStorage.removeItem(STORAGE_KEY);
  };

  return (
    <AuthContext.Provider
      value={{ session, loading, login, logout, refreshDpToken }}
    >
      {children}
    </AuthContext.Provider>
  );
}

export function useAuth() {
  const ctx = useContext(AuthContext);
  if (!ctx) throw new Error("useAuth must be used within AuthProvider");
  return ctx;
}
