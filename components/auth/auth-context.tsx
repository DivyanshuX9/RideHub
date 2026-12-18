"use client";
import React, { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState } from "react";
import API from "@/lib/api";
import { apolloClient } from "@/lib/apollo-client";

const STORAGE_KEY = "ridehub_user";
const GUEST_KEY = "ridehub_guest";
const SESSION_CHECK_TIMEOUT_MS = 2500;

export interface User {
  id: string;
  username: string;
  sessionToken: string;
}

interface AuthContextType {
  user: User | null;
  isGuest: boolean;
  hydrated: boolean;
  login: (username: string, password: string) => Promise<boolean>;
  signup: (username: string, password: string) => Promise<boolean>;
  loginAsGuest: () => void;
  loginWithGoogle: (id: string, username: string, sessionToken: string) => void;
  logout: () => Promise<void>;
}

const AuthContext = createContext<AuthContextType | undefined>(undefined);

export const AuthProvider: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  const [user, setUser] = useState<User | null>(null);
  const [isGuest, setIsGuest] = useState(false);
  const [hydrated, setHydrated] = useState(false);
  const authEpochRef = useRef(0);

  const persist = useCallback((u: User) => {
    setUser(u);
    setIsGuest(false);
    localStorage.setItem(STORAGE_KEY, JSON.stringify(u));
    localStorage.removeItem(GUEST_KEY);
  }, []);

  const clearClientSession = useCallback(() => {
    setUser(null);
    setIsGuest(false);
    localStorage.removeItem(STORAGE_KEY);
    localStorage.removeItem(GUEST_KEY);
    void apolloClient.clearStore().catch(() => {});
  }, []);

  const verifyWithBackend = useCallback(
    async (cachedUser: User | null, externalSignal?: AbortSignal) => {
      const epoch = authEpochRef.current;
      const controller = new AbortController();
      const timeoutId = setTimeout(() => controller.abort(), SESSION_CHECK_TIMEOUT_MS);

      const handleExternalAbort = () => controller.abort();
      if (externalSignal) {
        if (externalSignal.aborted) {
          clearTimeout(timeoutId);
          return;
        }
        externalSignal.addEventListener("abort", handleExternalAbort, { once: true });
      }

      try {
        const headers: Record<string, string> = {};
        if (cachedUser?.sessionToken) {
          headers["Authorization"] = `Bearer ${cachedUser.sessionToken}`;
        }

        const res = await fetch(`${API}/auth/me`, {
          method: "GET",
          credentials: "include",
          headers,
          signal: controller.signal,
        });

        if (authEpochRef.current !== epoch) return;

        if (res.status === 401) {
          clearClientSession();
          return;
        }

        if (res.ok) {
          const data = await res.json().catch(() => null);
          if (authEpochRef.current !== epoch) return;
          if (data && typeof data.id === "string" && data.id) {
            const nextUsername =
              typeof data.username === "string" && data.username.trim()
                ? data.username
                : cachedUser?.username || "User";
            const nextToken =
              typeof data.session_token === "string" && data.session_token
                ? data.session_token
                : cachedUser?.sessionToken ?? "";
            const synced: User = {
              id: data.id,
              username: nextUsername,
              sessionToken: nextToken,
            };
            if (
              !cachedUser ||
              cachedUser.id !== synced.id ||
              cachedUser.username !== synced.username ||
              cachedUser.sessionToken !== synced.sessionToken
            ) {
              persist(synced);
            }
          }
        }
      } catch {
        // Preserve cached localStorage session on network/timeout errors
      } finally {
        clearTimeout(timeoutId);
        if (externalSignal) {
          externalSignal.removeEventListener("abort", handleExternalAbort);
        }
      }
    },
    [clearClientSession, persist]
  );

  useEffect(() => {
    const controller = new AbortController();
    let parsedUser: User | null = null;
    let guestFlag = false;

    try {
      guestFlag = localStorage.getItem(GUEST_KEY) === "1";
      const stored = localStorage.getItem(STORAGE_KEY);
      if (stored) {
        parsedUser = JSON.parse(stored) as User;
      }
    } catch {
      localStorage.removeItem(STORAGE_KEY);
      localStorage.removeItem(GUEST_KEY);
      parsedUser = null;
      guestFlag = false;
    }

    const hasCachedGuest = guestFlag || parsedUser?.id === "guest";
    if (hasCachedGuest) {
      const guestUser: User =
        parsedUser && parsedUser.id === "guest"
          ? parsedUser
          : { id: "guest", username: "Guest", sessionToken: "" };
      setUser(guestUser);
      setIsGuest(true);
      setHydrated(true);
      return () => controller.abort();
    }

    if (parsedUser && typeof parsedUser.id === "string" && parsedUser.id) {
      setUser(parsedUser);
      setIsGuest(false);
      setHydrated(true);
      void verifyWithBackend(parsedUser, controller.signal);
      return () => controller.abort();
    }

    const isOAuthCallback =
      typeof window !== "undefined" &&
      window.location.pathname === "/login" &&
      Boolean(new URLSearchParams(window.location.search).get("oauth_code"));

    if (isOAuthCallback) {
      setHydrated(true);
      return () => controller.abort();
    }

    void (async () => {
      try {
        await verifyWithBackend(null, controller.signal);
      } finally {
        if (!controller.signal.aborted) {
          setHydrated(true);
        }
      }
    })();

    return () => {
      controller.abort();
    };
  }, [verifyWithBackend]);

  useEffect(() => {
    const handle = (e: StorageEvent) => {
      if (e.key === null) {
        authEpochRef.current += 1;
        setUser(null);
        setIsGuest(false);
        void apolloClient.clearStore().catch(() => {});
        return;
      }
      if (e.key === STORAGE_KEY) {
        authEpochRef.current += 1;
        void apolloClient.clearStore().catch(() => {});
        if (!e.newValue) {
          setUser(null);
          return;
        }
        try {
          setUser(JSON.parse(e.newValue));
        } catch {
          setUser(null);
        }
      }
      if (e.key === GUEST_KEY) {
        authEpochRef.current += 1;
        setIsGuest(e.newValue === "1");
      }
    };
    window.addEventListener("storage", handle);
    return () => window.removeEventListener("storage", handle);
  }, []);

  const login = useCallback(async (username: string, password: string) => {
    const epoch = ++authEpochRef.current;
    try {
      const res = await fetch(`${API}/auth/login`, {
        method: "POST",
        credentials: "include",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ username: username.trim(), password }),
      });
      if (authEpochRef.current !== epoch || !res.ok) return false;
      const data = await res.json().catch(() => null);
      if (authEpochRef.current !== epoch || !data?.id || !data?.username || !data?.session_token) {
        return false;
      }
      await apolloClient.clearStore().catch(() => {});
      if (authEpochRef.current !== epoch) return false;
      persist({ id: data.id, username: data.username, sessionToken: data.session_token });
      return true;
    } catch {
      return false;
    }
  }, [persist]);

  const signup = useCallback(async (username: string, password: string) => {
    const epoch = ++authEpochRef.current;
    try {
      const res = await fetch(`${API}/auth/signup`, {
        method: "POST",
        credentials: "include",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ username: username.trim(), password }),
      });
      if (authEpochRef.current !== epoch || !res.ok) return false;
      const data = await res.json().catch(() => null);
      if (authEpochRef.current !== epoch || !data?.id || !data?.username || !data?.session_token) {
        return false;
      }
      await apolloClient.clearStore().catch(() => {});
      if (authEpochRef.current !== epoch) return false;
      persist({ id: data.id, username: data.username, sessionToken: data.session_token });
      return true;
    } catch {
      return false;
    }
  }, [persist]);

  const loginAsGuest = useCallback(() => {
    authEpochRef.current += 1;
    const guest: User = { id: "guest", username: "Guest", sessionToken: "" };
    void apolloClient.clearStore().catch(() => {});
    setUser(guest);
    setIsGuest(true);
    localStorage.setItem(STORAGE_KEY, JSON.stringify(guest));
    localStorage.setItem(GUEST_KEY, "1");
  }, []);

  const loginWithGoogle = useCallback((id: string, username: string, sessionToken: string) => {
    authEpochRef.current += 1;
    void apolloClient.clearStore().catch(() => {});
    persist({ id, username, sessionToken });
  }, [persist]);

  const logout = useCallback(async () => {
    authEpochRef.current += 1;
    setUser(null);
    setIsGuest(false);
    localStorage.removeItem(STORAGE_KEY);
    localStorage.removeItem(GUEST_KEY);
    try {
      await fetch(`${API}/auth/logout`, {
        method: "POST",
        credentials: "include",
      });
    } catch {
      // Clear client state even if backend logout request fails
    }
    await apolloClient.clearStore().catch(() => {});
  }, []);

  const value = useMemo(
    () => ({ user, isGuest, hydrated, login, signup, loginAsGuest, loginWithGoogle, logout }),
    [user, isGuest, hydrated, login, signup, loginAsGuest, loginWithGoogle, logout]
  );

  return (
    <AuthContext.Provider value={value}>
      {children}
    </AuthContext.Provider>
  );
};

export const useAuth = () => {
  const ctx = useContext(AuthContext);
  if (!ctx) throw new Error("useAuth must be used within AuthProvider");
  return ctx;
};
