"use client";

import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useState,
} from "react";
import { api } from "./api";
import type { AuthUser } from "./types";

interface AuthContextValue {
  user: AuthUser | null;
  loading: boolean;
  /** "mfa" means the password was right and a 6-digit code is needed: call again with it. */
  login: (
    email: string,
    password: string,
    rememberMe?: boolean,
    mfaCode?: string,
    turnstileToken?: string
  ) => Promise<"ok" | "mfa">;
  /** "verify" means the account was created and must confirm its email before signing in. */
  register: (data: RegisterData) => Promise<"ok" | "verify">;
  logout: () => Promise<void>;
  refresh: () => Promise<void>;
}

interface RegisterData {
  email: string;
  password: string;
  firstName: string;
  lastName: string;
  organizationName?: string;
  locale?: string;
  acceptTerms: boolean;
  turnstileToken?: string;
  utmSource?: string;
  utmMedium?: string;
  utmCampaign?: string;
}

const AuthContext = createContext<AuthContextValue | null>(null);

export function AuthProvider({ children }: { children: React.ReactNode }) {
  const [user, setUser] = useState<AuthUser | null>(null);
  const [loading, setLoading] = useState(true);

  const refresh = useCallback(async () => {
    try {
      const data = await api<AuthUser>("/api/v1/auth/me");
      setUser(data);
    } catch {
      setUser(null);
    }
  }, []);

  useEffect(() => {
    // Ask the API who is signed in after the first render.
    void Promise.resolve()
      .then(refresh)
      .finally(() => setLoading(false));
  }, [refresh]);

  const login = async (
    email: string,
    password: string,
    rememberMe = false,
    mfaCode?: string,
    turnstileToken?: string
  ) => {
    const data = await api<AuthUser | { requiresMfa: true }>("/api/v1/auth/login", {
      method: "POST",
      body: JSON.stringify({ email, password, rememberMe, mfaCode, turnstileToken }),
    });
    if ("requiresMfa" in data) return "mfa" as const;
    setUser(data);
    return "ok" as const;
  };

  const register = async (data: RegisterData) => {
    const result = await api<AuthUser | { requiresEmailVerification: true }>("/api/v1/auth/register", {
      method: "POST",
      body: JSON.stringify(data),
    });
    if ("requiresEmailVerification" in result) return "verify" as const;
    setUser(result);
    return "ok" as const;
  };

  const logout = async () => {
    await api("/api/v1/auth/logout", { method: "POST" });
    setUser(null);
  };

  return (
    <AuthContext value={{ user, loading, login, register, logout, refresh }}>
      {children}
    </AuthContext>
  );
}

export function useAuth() {
  const ctx = useContext(AuthContext);
  if (!ctx) throw new Error("useAuth must be used within AuthProvider");
  return ctx;
}
