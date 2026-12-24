import { createContext, useContext, useEffect, useMemo, useState, type ReactNode } from "react";
import { api } from "./api";
import type { User } from "./types";

type AuthContextValue = {
  user: User | null;
  loading: boolean;
  login: (email: string, password: string) => Promise<void>;
  register: (name: string, email: string, password: string) => Promise<void>;
  logout: () => void;
};

const AuthContext = createContext<AuthContextValue | null>(null);

export function AuthProvider({ children }: { children: ReactNode }) {
  const [user, setUser] = useState<User | null>(null);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    const token = sessionStorage.getItem("pharmacyflow-token");
    if (!token) {
      setLoading(false);
      return;
    }
    api.get<User>("/auth/me")
      .then(({ data }) => setUser(data))
      .catch(() => sessionStorage.removeItem("pharmacyflow-token"))
      .finally(() => setLoading(false));
  }, []);

  async function login(email: string, password: string) {
    const body = new URLSearchParams({ username: email, password });
    const { data } = await api.post<{ access_token: string }>("/auth/token", body);
    sessionStorage.setItem("pharmacyflow-token", data.access_token);
    const profile = await api.get<User>("/auth/me");
    setUser(profile.data);
  }

  async function register(name: string, email: string, password: string) {
    await api.post("/auth/register", { full_name: name, email, password });
    await login(email, password);
  }

  function logout() {
    sessionStorage.removeItem("pharmacyflow-token");
    setUser(null);
  }

  const value = useMemo<AuthContextValue>(() => ({
    user,
    loading,
    login,
    register,
    logout,
  }), [user, loading]);

  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>;
}

export function useAuth() {
  const context = useContext(AuthContext);
  if (!context) throw new Error("useAuth must be used within AuthProvider");
  return context;
}
