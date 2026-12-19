"use client";
import { useAuth } from "@/components/auth/auth-context";
import API from "@/lib/api";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Separator } from "@/components/ui/separator";
import { AnimatePresence, motion } from "framer-motion";
import { Car, Eye, EyeOff, Loader2, User, Zap } from "lucide-react";
import { useRouter, useSearchParams } from "next/navigation";
import { Suspense, useEffect, useRef, useState } from "react";

type Mode = "select" | "login" | "signup";

const USERNAME_PATTERN = /^[a-zA-Z0-9_.-]{3,50}$/;

function getSafeNextPath(rawNext: string | null): string {
  if (!rawNext) return "/profile";
  if (rawNext.startsWith("/") && !rawNext.startsWith("//") && !rawNext.includes("\\")) {
    return rawNext;
  }
  return "/profile";
}

function GoogleIcon() {
  return (
    <svg className="h-4 w-4 mr-2" viewBox="0 0 24 24" aria-hidden="true">
      <path d="M22.56 12.25c0-.78-.07-1.53-.2-2.25H12v4.26h5.92c-.26 1.37-1.04 2.53-2.21 3.31v2.77h3.57c2.08-1.92 3.28-4.74 3.28-8.09z" fill="#4285F4"/>
      <path d="M12 23c2.97 0 5.46-.98 7.28-2.66l-3.57-2.77c-.98.66-2.23 1.06-3.71 1.06-2.86 0-5.29-1.93-6.16-4.53H2.18v2.84C3.99 20.53 7.7 23 12 23z" fill="#34A853"/>
      <path d="M5.84 14.09c-.22-.66-.35-1.36-.35-2.09s.13-1.43.35-2.09V7.07H2.18C1.43 8.55 1 10.22 1 12s.43 3.45 1.18 4.93l2.85-2.22.81-.62z" fill="#FBBC05"/>
      <path d="M12 5.38c1.62 0 3.06.56 4.21 1.64l3.15-3.15C17.45 2.09 14.97 1 12 1 7.7 1 3.99 3.47 2.18 7.07l3.66 2.84c.87-2.6 3.3-4.53 6.16-4.53z" fill="#EA4335"/>
    </svg>
  );
}

function AuthPageInner() {
  const {
    user,
    isGuest,
    hydrated,
    authError,
    clearAuthError,
    login,
    signup,
    loginAsGuest,
    loginWithGoogle,
  } = useAuth();
  const router = useRouter();
  const searchParams = useSearchParams();
  const [mode, setMode] = useState<Mode>("select");
  const [username, setUsername] = useState("");
  const [password, setPassword] = useState("");
  const [showPassword, setShowPassword] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [loading, setLoading] = useState(false);
  const exchangedCodeRef = useRef<string | null>(null);
  const isMountedRef = useRef(true);
  const authRedirectRef = useRef(false);

  useEffect(() => {
    isMountedRef.current = true;
    return () => {
      isMountedRef.current = false;
    };
  }, []);

  // Warm up backend serverless/Render instance and prefetch /profile on login page load
  useEffect(() => {
    fetch(`${API}/health`, { method: "GET" }).catch(() => {});
    router.prefetch("/profile");
  }, [router]);

  const go = (path: string) => router.push(path);

  // Redirect already-authenticated non-guest users away from /login
  useEffect(() => {
    if (authRedirectRef.current) return;
    if (
      hydrated &&
      user &&
      !isGuest &&
      !loading &&
      !error &&
      !searchParams.get("oauth_code") &&
      !searchParams.get("error")
    ) {
      authRedirectRef.current = true;
      router.replace(getSafeNextPath(searchParams.get("next")));
    }
  }, [hydrated, user, isGuest, loading, error, searchParams, router]);

  // Handle Google OAuth callback (single-use oauth_code exchange + OAuth errors)
  useEffect(() => {
    const oauthCode = searchParams.get("oauth_code");
    if (oauthCode && exchangedCodeRef.current !== oauthCode) {
      exchangedCodeRef.current = oauthCode;
      setLoading(true);
      setError(null);
      clearAuthError();
      router.prefetch(getSafeNextPath(searchParams.get("next")));

      (async () => {
        try {
          const res = await fetch(`${API}/auth/exchange`, {
            method: "POST",
            credentials: "include",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify({ code: oauthCode }),
          });
          const data = await res.json().catch(() => null);
          if (!res.ok) {
            const detail =
              data && typeof data.detail === "string" && data.detail.trim()
                ? data.detail.trim()
                : "Google login session expired or invalid. Please try again.";
            throw new Error(detail);
          }
          if (
            !data ||
            typeof data.id !== "string" ||
            !data.id ||
            typeof data.username !== "string" ||
            !data.username ||
            typeof data.session_token !== "string" ||
            !data.session_token
          ) {
            throw new Error("Invalid OAuth response from server. Please try again.");
          }
          if (isMountedRef.current) {
            authRedirectRef.current = true;
            loginWithGoogle(data.id, data.username, data.session_token);
            router.replace(getSafeNextPath(searchParams.get("next")));
          }
        } catch (err) {
          if (isMountedRef.current) {
            setError(
              err instanceof Error && err.message
                ? err.message
                : "Google login session expired or invalid. Please try again."
            );
            if (typeof window !== "undefined") {
              window.history.replaceState(null, "", "/login");
            }
          }
        } finally {
          if (isMountedRef.current) setLoading(false);
        }
      })();
      return;
    }

    const oauthError = searchParams.get("error");
    if (oauthError === "google_not_configured" || oauthError === "oauth_not_configured") {
      setError("Google login is not configured for this environment.");
    } else if (oauthError === "oauth_denied") {
      setError("Google login was cancelled.");
    } else if (oauthError === "invalid_state") {
      setError("Google login session expired or had an invalid state. Please try again.");
    } else if (oauthError === "oauth_token_failed") {
      setError("Google token exchange failed. Check GOOGLE_CLIENT_SECRET and callback URI configuration.");
    } else if (oauthError === "oauth_userinfo_failed" || oauthError === "oauth_no_access_token") {
      setError("Could not retrieve your Google profile. Please try again.");
    } else if (oauthError === "oauth_email_unverified") {
      setError("Your Google account email must be verified to sign in.");
    } else if (oauthError === "oauth_db_failed") {
      setError("Database error while signing in with Google. Please try again.");
    } else if (oauthError === "oauth_failed" || oauthError === "oauth_exception" || oauthError === "oauth_missing_code") {
      setError("Google login failed. Please try again.");
    } else if (oauthError) {
      setError("Authentication failed. Please try again.");
    }
  }, [searchParams, loginWithGoogle, clearAuthError, router]);

  const handleGuestLogin = () => {
    if (loading) return;
    setError(null);
    clearAuthError();
    authRedirectRef.current = true;
    loginAsGuest();
    go("/");
  };

  const handleGoogleLogin = () => {
    if (loading) return;
    setError(null);
    clearAuthError();
    const nextOrigin = encodeURIComponent(window.location.origin);
    window.location.href = `${API}/auth/google?next_origin=${nextOrigin}`;
  };

  const switchMode = (nextMode: Mode) => {
    setMode(nextMode);
    setError(null);
    clearAuthError();
    setShowPassword(false);
    if (nextMode === "select") {
      setUsername("");
      setPassword("");
    }
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (loading) return;

    setError(null);
    clearAuthError();

    const trimmedUsername = username.trim();
    if (!trimmedUsername) {
      setError("Please enter your username.");
      return;
    }

    if (mode === "signup") {
      if (trimmedUsername.toLowerCase().startsWith("g_")) {
        setError("Username cannot start with reserved prefix 'g_'.");
        return;
      }
      if (!USERNAME_PATTERN.test(trimmedUsername)) {
        setError("Username must be 3-50 characters using letters, numbers, '.', '_', or '-'.");
        return;
      }
      if (password.length < 8) {
        setError("Password must be at least 8 characters long.");
        return;
      }
      if (password.length > 128) {
        setError("Password must be 128 characters or fewer.");
        return;
      }
    } else {
      if (trimmedUsername.length > 50) {
        setError("Username must be 50 characters or fewer.");
        return;
      }
      if (!password) {
        setError("Please enter your password.");
        return;
      }
    }

    setLoading(true);
    const ok =
      mode === "login"
        ? await login(trimmedUsername, password)
        : await signup(trimmedUsername, password);

    if (!isMountedRef.current) return;
    setLoading(false);

    if (ok) {
      authRedirectRef.current = true;
      const nextParam = searchParams.get("next");
      go(nextParam ? getSafeNextPath(nextParam) : "/");
    }
  };

  const displayedError = error ?? authError;
  const isCompletingOAuth = loading && Boolean(searchParams.get("oauth_code"));

  return (
    <div className="min-h-screen flex items-center justify-center bg-background px-4">
      <motion.div
        initial={{ opacity: 0, y: 24 }}
        animate={{ opacity: 1, y: 0 }}
        transition={{ duration: 0.4 }}
        className="w-full max-w-md"
      >
        <div className="flex items-center justify-center gap-2 mb-8">
          <Car className="h-7 w-7 text-primary" />
          <span className="text-2xl font-bold">RideHub</span>
        </div>

        <AnimatePresence mode="wait">
          {isCompletingOAuth ? (
            <motion.div key="oauth-loading" initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }}>
              <Card>
                <CardContent className="py-10 flex flex-col items-center justify-center gap-3 text-center">
                  <Loader2 className="h-7 w-7 animate-spin text-primary" />
                  <div className="font-semibold">Completing Google sign-in...</div>
                  <div className="text-sm text-muted-foreground">Taking you to your profile</div>
                </CardContent>
              </Card>
            </motion.div>
          ) : mode === "select" && (
            <motion.div key="select" initial={{ opacity: 0, x: -20 }} animate={{ opacity: 1, x: 0 }} exit={{ opacity: 0, x: 20 }}>
              <Card>
                <CardHeader>
                  <CardTitle className="text-center text-lg">How do you want to continue?</CardTitle>
                </CardHeader>
                <CardContent className="flex flex-col gap-3">
                  {displayedError && (
                    <p
                      role="alert"
                      className="rounded-md border border-destructive/30 bg-destructive/10 px-3 py-2 text-sm text-destructive"
                    >
                      {displayedError}
                    </p>
                  )}
                  {/* Google */}
                  <Button variant="outline" className="w-full" onClick={handleGoogleLogin} disabled={loading}>
                    <GoogleIcon /> Continue with Google
                  </Button>

                  <div className="flex items-center gap-2">
                    <Separator className="flex-1" />
                    <span className="text-xs text-muted-foreground">or</span>
                    <Separator className="flex-1" />
                  </div>

                  {/* Guest */}
                  <button
                    type="button"
                    onClick={handleGuestLogin}
                    disabled={loading}
                    className="group flex items-start gap-4 rounded-xl border border-border p-4 hover:bg-accent transition-colors text-left"
                  >
                    <div className="mt-0.5 h-9 w-9 rounded-full bg-amber-100 dark:bg-amber-900/40 flex items-center justify-center shrink-0">
                      <Zap className="h-5 w-5 text-amber-600" />
                    </div>
                    <div>
                      <div className="font-semibold">Try as Guest</div>
                      <div className="text-sm text-muted-foreground">Explore RideHub instantly — no sign-up needed</div>
                    </div>
                  </button>

                  {/* Login */}
                  <button
                    type="button"
                    onClick={() => switchMode("login")}
                    disabled={loading}
                    className="group flex items-start gap-4 rounded-xl border border-border p-4 hover:bg-accent transition-colors text-left"
                  >
                    <div className="mt-0.5 h-9 w-9 rounded-full bg-primary/10 flex items-center justify-center shrink-0">
                      <User className="h-5 w-5 text-primary" />
                    </div>
                    <div>
                      <div className="font-semibold">Log In</div>
                      <div className="text-sm text-muted-foreground">Sign in to your existing account</div>
                    </div>
                  </button>

                  {/* Signup */}
                  <button
                    type="button"
                    onClick={() => switchMode("signup")}
                    disabled={loading}
                    className="group flex items-start gap-4 rounded-xl border border-primary/40 p-4 hover:bg-primary/5 transition-colors text-left"
                  >
                    <div className="mt-0.5 h-9 w-9 rounded-full bg-primary/10 flex items-center justify-center shrink-0">
                      <Car className="h-5 w-5 text-primary" />
                    </div>
                    <div>
                      <div className="font-semibold">Create Account</div>
                      <div className="text-sm text-muted-foreground">New here? Sign up in seconds</div>
                    </div>
                  </button>
                </CardContent>
              </Card>
            </motion.div>
          )}

          {(mode === "login" || mode === "signup") && (
            <motion.div key={mode} initial={{ opacity: 0, x: 20 }} animate={{ opacity: 1, x: 0 }} exit={{ opacity: 0, x: -20 }}>
              <Card>
                <CardHeader>
                  <CardTitle>{mode === "login" ? "Log In" : "Create Account"}</CardTitle>
                </CardHeader>
                <CardContent>
                  <form onSubmit={handleSubmit} className="space-y-4" noValidate>
                    <div className="space-y-1.5">
                      <label htmlFor="auth-username" className="text-sm font-medium leading-none">
                        Username
                      </label>
                      <Input
                        id="auth-username"
                        name="username"
                        type="text"
                        placeholder={mode === "signup" ? "3-50 characters (letters, numbers, ._-)" : "Username"}
                        value={username}
                        onChange={(e) => {
                          setUsername(e.target.value);
                          if (error) setError(null);
                          if (authError) clearAuthError();
                        }}
                        autoComplete="username"
                        maxLength={50}
                        required
                        autoFocus
                      />
                    </div>

                    <div className="space-y-1.5">
                      <label htmlFor="auth-password" className="text-sm font-medium leading-none">
                        Password
                      </label>
                      <div className="relative">
                        <Input
                          id="auth-password"
                          name="password"
                          type={showPassword ? "text" : "password"}
                          placeholder={mode === "signup" ? "Password (min 8 characters)" : "Password"}
                          value={password}
                          onChange={(e) => {
                            setPassword(e.target.value);
                            if (error) setError(null);
                            if (authError) clearAuthError();
                          }}
                          autoComplete={mode === "login" ? "current-password" : "new-password"}
                          minLength={mode === "signup" ? 8 : 1}
                          maxLength={128}
                          required
                          className="pr-10"
                        />
                        <button
                          type="button"
                          onClick={() => setShowPassword((prev) => !prev)}
                          aria-label={showPassword ? "Hide password" : "Show password"}
                          aria-pressed={showPassword}
                          className="absolute inset-y-0 right-0 flex items-center px-3 text-muted-foreground hover:text-foreground transition-colors"
                        >
                          {showPassword ? <EyeOff className="h-4 w-4" /> : <Eye className="h-4 w-4" />}
                        </button>
                      </div>
                    </div>

                    {displayedError && (
                      <p
                        role="alert"
                        className="rounded-md border border-destructive/30 bg-destructive/10 px-3 py-2 text-sm text-destructive"
                      >
                        {displayedError}
                      </p>
                    )}

                    <Button type="submit" className="w-full" disabled={loading}>
                      {loading ? (
                        <span className="inline-flex items-center gap-2">
                          <svg className="h-4 w-4 animate-spin" viewBox="0 0 24 24" fill="none" aria-hidden="true">
                            <circle cx="12" cy="12" r="10" stroke="currentColor" strokeWidth="4" className="opacity-25" />
                            <path d="M4 12a8 8 0 018-8" stroke="currentColor" strokeWidth="4" className="opacity-75" />
                          </svg>
                          Please wait...
                        </span>
                      ) : mode === "login" ? "Log In" : "Sign Up"}
                    </Button>
                  </form>

                  <div className="mt-4 flex items-center justify-between text-sm">
                    <button
                      type="button"
                      className="text-muted-foreground hover:text-foreground transition-colors"
                      onClick={() => switchMode("select")}
                    >
                      ← Back
                    </button>
                    <button
                      type="button"
                      className="text-primary hover:underline font-medium"
                      onClick={() => switchMode(mode === "login" ? "signup" : "login")}
                    >
                      {mode === "login" ? "Need an account? Sign up" : "Already have an account? Log in"}
                    </button>
                  </div>
                </CardContent>
              </Card>
            </motion.div>
          )}
        </AnimatePresence>
      </motion.div>
    </div>
  );
}

export default function AuthPage() {
  return (
    <Suspense>
      <AuthPageInner />
    </Suspense>
  );
}
