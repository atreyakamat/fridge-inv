import React, { createContext, useCallback, useContext, useEffect, useState } from "react";
import { ApiError, apiRequest, hasSession, signOut } from "../api/client";
import type { SetupStatus, User, UserRole } from "../types";

interface AuthContextValue {
  user: User | null;
  loading: boolean;
  needsSetup: boolean;
  setupInProgress: boolean;
  setSetupInProgress: (val: boolean) => void;
  login: (username: string, password: string) => Promise<void>;
  completeSetupLogin: (user: User) => void;
  logout: () => void;
  refreshUser: () => Promise<void>;
  refreshSetupStatus: () => Promise<void>;
  isAdmin: boolean;
  isMember: boolean;
  isPersonnel: boolean;
  isViewer: boolean;
  canWrite: boolean;
  roleLabel: string;
}

const AuthContext = createContext<AuthContextValue | null>(null);

export function formatRoleLabel(role?: UserRole): string {
  switch (role) {
    case "ADMIN":
      return "Administrator";
    case "MEMBER":
      return "Member";
    case "LAB_USER":
      return "Lab Personnel";
    case "VIEWER":
      return "Viewer";
    default:
      return "User";
  }
}

export function AuthProvider({ children }: { children: React.ReactNode }) {
  const [user, setUser] = useState<User | null>(null);
  const [loading, setLoading] = useState(true);
  const [needsSetup, setNeedsSetup] = useState(false);
  const [setupInProgress, setSetupInProgress] = useState(false);

  const refreshSetupStatus = useCallback(async () => {
    try {
      const st = await apiRequest<SetupStatus>("/setup/status");
      setNeedsSetup(st.needs_setup);
    } catch {
      // ignore transient network errors
    }
  }, []);

  const refreshUser = useCallback(async () => {
    try {
      const st = await apiRequest<SetupStatus>("/setup/status");
      setNeedsSetup(st.needs_setup);
      if (st.needs_setup) {
        await signOut();
        setUser(null);
        setLoading(false);
        return;
      }
    } catch {
      // continue to token check
    }

    if (!(await hasSession())) {
      setUser(null);
      setLoading(false);
      return;
    }
    try {
      const me = await apiRequest<User>("/auth/me");
      setUser(me);
    } catch (err) {
      // Stay signed in through a dropped connection; sign out only if the account is refused.
      if (err instanceof ApiError && (err.status === 401 || err.status === 403)) await signOut();
      setUser(null);
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    refreshUser();
  }, [refreshUser]);

  const login = useCallback(async (username: string, password: string) => {
    const me = await apiRequest<User>("/auth/login", {
      method: "POST",
      body: JSON.stringify({ username, password }),
    });
    setUser(me);
    setNeedsSetup(false);
  }, []);

  const completeSetupLogin = useCallback((newUser: User) => {
    setUser(newUser);
    setNeedsSetup(false);
    setSetupInProgress(true);
  }, []);

  const logout = useCallback(() => {
    void signOut();
    setUser(null);
    setSetupInProgress(false);
  }, []);

  const role = user?.role;

  return (
    <AuthContext.Provider
      value={{
        user,
        loading,
        needsSetup,
        setupInProgress,
        setSetupInProgress,
        login,
        completeSetupLogin,
        logout,
        refreshUser,
        refreshSetupStatus,
        isAdmin: role === "ADMIN",
        isMember: role === "MEMBER",
        isPersonnel: role === "LAB_USER",
        isViewer: role === "VIEWER",
        canWrite: role === "ADMIN" || role === "LAB_USER" || role === "MEMBER",
        roleLabel: formatRoleLabel(role),
      }}
    >
      {children}
    </AuthContext.Provider>
  );
}

export function useAuth(): AuthContextValue {
  const ctx = useContext(AuthContext);
  if (!ctx) {
    throw new Error("useAuth must be used within AuthProvider");
  }
  return ctx;
}
