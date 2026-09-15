import { Capacitor } from "@capacitor/core";
import { Browser } from "@capacitor/browser";
import { getNativeOAuthRedirect } from "@/lib/android-native";

import { createFileRoute, useNavigate } from "@tanstack/react-router";
import { useEffect, useState } from "react";
import { toast } from "sonner";
import { supabase } from "@/integrations/supabase/client";
import { useSession } from "@/hooks/use-session";
import { JivLogo } from "@/components/jiv-logo";

export const Route = createFileRoute("/auth")({
  head: () => ({
    meta: [
      { title: "Sign in — Jiv, Just Two of Us" },
      { name: "description", content: "Sign in to your private space for two." },
      { property: "og:title", content: "Sign in — Jiv, Just Two of Us" },
      { property: "og:description", content: "Sign in to your private space for two." },
    ],
  }),
  component: AuthPage,
});

function AuthPage() {
  const navigate = useNavigate();
  const session = useSession();
  const [mode, setMode] = useState<"in" | "up">("in");
  const [name, setName] = useState("");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [busy, setBusy] = useState(false);

  // Handle OAuth callback + auth state changes
  useEffect(() => {
    const handleOAuthCallback = async () => {
      const code = new URLSearchParams(window.location.search).get("code");

      if (!code) return;

      setBusy(true);

      const { error } = await supabase.auth.exchangeCodeForSession(code);

      if (error) {
        console.error("OAuth code exchange failed:", error);
        toast.error("Google sign-in failed.");
        setBusy(false);
        return;
      }

      window.history.replaceState({}, "", "/");
      window.location.href = "/";
    };

    handleOAuthCallback();

    const {
      data: { subscription },
    } = supabase.auth.onAuthStateChange((_event, currentSession) => {
      if (currentSession) {
        window.location.href = "/";
      }
    });

    return () => subscription.unsubscribe();
  }, []);

  // Redirect if already logged in
  useEffect(() => {
    if (session) {
      navigate({ to: "/" });
    }
  }, [session, navigate]);

  async function submit(e: React.FormEvent) {
    e.preventDefault();
    setBusy(true);

    try {
      if (mode === "up") {
        const { error } = await supabase.auth.signUp({
          email,
          password,
          options: {
            data: {
              display_name: name || undefined,
            },
            emailRedirectTo: `${window.location.origin}/`,
          },
        });

        if (error) throw error;

        toast.success("Check your email to confirm, then come back and sign in.");
      } else {
        const { error } = await supabase.auth.signInWithPassword({
          email,
          password,
        });

        if (error) throw error;

        window.location.href = "/";
      }
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Something went wrong");
    } finally {
      setBusy(false);
    }
  }

  async function forgotPassword() {
    if (!email.trim()) {
      toast.error("Enter your email first.");
      return;
    }
    try {
      setBusy(true);
      const { error } = await supabase.auth.resetPasswordForEmail(email.trim(), {
        redirectTo: `${window.location.origin}/security`,
      });
      if (error) throw error;
      toast.success("Password reset email sent.");
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Couldn't send reset email.");
    } finally {
      setBusy(false);
    }
  }

  async function signInWithGoogle() {
    try {
      setBusy(true);

      const { data, error } = await supabase.auth.signInWithOAuth({
        provider: "google",
        options: {
          redirectTo: getNativeOAuthRedirect(),
          skipBrowserRedirect: Capacitor.isNativePlatform(),
        },
      });

      if (error) throw error;
      if (Capacitor.isNativePlatform() && data.url) {
        await Browser.open({ url: data.url });
      }
    } catch (err) {
      setBusy(false);
      toast.error(err instanceof Error ? err.message : "Google sign-in failed.");
    }
  }

  const inputCls =
    "w-full rounded-2xl bg-paper/70 ring-1 ring-line px-4 py-3 text-sm text-ink placeholder:text-ink-soft/70 placeholder:italic placeholder:font-display focus:outline-none focus:ring-terra";

  return (
    <div className="min-h-screen paper-grain bg-paper text-ink flex items-center justify-center px-4 py-10">
      <div className="w-full max-w-sm">
        <div className="text-center rise">
          <JivLogo className="mx-auto h-16 w-16 text-ink" />
          <p className="font-mono text-[10px] uppercase tracking-[0.25em] text-ink-soft mt-2">
            just two of us
          </p>
        </div>

        <div className="mt-8 rounded-[28px] bg-cream/55 card-tint p-6 rise [animation-delay:120ms]">
          <div className="grid grid-cols-2 gap-1 rounded-2xl bg-paper-2/70 p-1">
            {(["in", "up"] as const).map((m) => (
              <button
                key={m}
                onClick={() => setMode(m)}
                className={`rounded-xl py-2 text-xs font-medium transition-colors ${
                  mode === m ? "bg-cream text-ink shadow-sm" : "text-ink-soft"
                }`}
              >
                {m === "in" ? "Sign in" : "Create account"}
              </button>
            ))}
          </div>

          <form onSubmit={submit} className="mt-5 space-y-3">
            {mode === "up" && (
              <input
                className={inputCls}
                placeholder="your name"
                value={name}
                onChange={(e) => setName(e.target.value)}
                autoComplete="name"
              />
            )}

            <input
              className={inputCls}
              type="email"
              required
              placeholder="your email"
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              autoComplete="email"
            />

            <input
              className={inputCls}
              type="password"
              required
              minLength={6}
              placeholder="a password (6+ characters)"
              value={password}
              onChange={(e) => setPassword(e.target.value)}
              autoComplete={mode === "in" ? "current-password" : "new-password"}
            />

            {mode === "in" && (
              <button
                type="button"
                onClick={() => void forgotPassword()}
                disabled={busy}
                className="ml-auto block text-xs text-ink-soft underline decoration-line underline-offset-4 hover:text-terra"
              >
                Forgot password?
              </button>
            )}

            <button
              type="submit"
              disabled={busy}
              className="w-full rounded-2xl bg-terra py-3 text-sm font-medium text-paper transition-colors hover:bg-terra/90 disabled:opacity-60"
            >
              {busy ? "One moment…" : mode === "in" ? "Step inside" : "Begin, together"}
            </button>
          </form>

          <div className="my-4 flex items-center gap-3">
            <span className="h-px flex-1 bg-line" />
            <span className="font-mono text-[10px] uppercase tracking-[0.2em] text-ink-soft">
              or
            </span>
            <span className="h-px flex-1 bg-line" />
          </div>

          <button
            onClick={signInWithGoogle}
            disabled={busy}
            className="w-full rounded-2xl bg-paper/70 ring-1 ring-line py-3 text-sm font-medium text-ink transition-colors hover:bg-cream disabled:opacity-60"
          >
            {busy ? "Signing in..." : "Continue with Google"}
          </button>
        </div>

        <p className="mt-6 text-center font-mono text-[10px] uppercase tracking-[0.25em] text-ink-soft rise [animation-delay:200ms]">
          two · private · always
        </p>
      </div>
    </div>
  );
}
