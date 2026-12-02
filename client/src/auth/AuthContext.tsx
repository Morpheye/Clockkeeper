import { createContext, useCallback, useContext, useEffect, useRef, useState } from "react";
import type { User } from "../types/User";

const API = import.meta.env.VITE_API_URL ?? "http://localhost:3001";

type AuthValue = {
  user: User | undefined;
  loading: boolean; // true until we know whether a session cookie is valid
  login: (email: string, password: string) => Promise<string | null>; // returns an error message, or null
  signup: (email: string, name: string, password: string) => Promise<string | null>;
  registerBeforeLogout: (fn: () => Promise<void>) => () => void;
  logout: () => Promise<void>;
  updateName: (name: string) => Promise<string | null>;
  changePassword: (currentPassword: string, newPassword: string) => Promise<string | null>;
};

const AuthContext = createContext<AuthValue | null>(null);

function post(path: string, body?: object) {
  return fetch(`${API}/api/auth/${path}`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    credentials: "include",
    body: body ? JSON.stringify(body) : undefined,
  });
}

export function AuthProvider({ children }: { children: React.ReactNode }) {
  const [user, setUser] = useState<User | undefined>();
  const [loading, setLoading] = useState(true);// in AuthProvider
  const beforeLogout = useRef(new Set<() => Promise<void>>());

  const registerBeforeLogout = useCallback((fn: () => Promise<void>) => {
    beforeLogout.current.add(fn);
    return () => {
      beforeLogout.current.delete(fn);
    };
  }, []);

  // Is there already a valid session cookie from a previous visit?
  useEffect(() => {
    fetch(`${API}/api/auth/me`, { credentials: "include" })
      .then((r) => (r.ok ? r.json() : undefined))
      .then(setUser)
      .catch(() => {})
      .finally(() => setLoading(false));
  }, []);

  const authenticate = async (path: string, body: object) => {
    try {
      const res = await post(path, body);
      const data = await res.json().catch(() => ({}));
      if (!res.ok) return data.error ?? "Something went wrong";
      setUser({ name: data.name });
      return null;
    } catch {
      return "Can't reach the server. Try again.";
    }
  };

  const updateName = async (name: string) => {
    try {
      const res = await fetch(`${API}/api/auth/name`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        credentials: "include",
        body: JSON.stringify({ name }),
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) return data.error ?? "Something went wrong";
      setUser({ name: data.name });   // keeps the navbar in sync
      return null;
    } catch {
      return "Can't reach the server. Try again.";
    }
  };

  const changePassword = async (currentPassword: string, newPassword: string) => {
    try {
      const res = await fetch(`${API}/api/auth/password`, {
        method: "PUT",
        headers: { "Content-Type": "application/json" },
        credentials: "include",
        body: JSON.stringify({ currentPassword, newPassword }),
      });
      if (res.ok) return null;
      const data = await res.json().catch(() => ({}));
      return data.error ?? "Something went wrong";
    } catch {
      return "Can't reach the server. Try again.";
    }
  };

  const value: AuthValue = {
    user,
    loading,
    login: (email, password) => authenticate("login", { email, password }),
    signup: (email, name, password) => authenticate("signup", { email, name, password }),
    registerBeforeLogout: registerBeforeLogout,
    logout: async () => {
      await Promise.allSettled([...beforeLogout.current].map((fn) => fn())); // flush while the cookie is still valid
      await post("logout").catch(() => {});
      setUser(undefined);
    },
    updateName: updateName,
    changePassword: changePassword
  };

  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>;
}

export function useAuth() {
  const ctx = useContext(AuthContext);
  if (!ctx) throw new Error("useAuth must be used inside <AuthProvider>");
  return ctx;
}