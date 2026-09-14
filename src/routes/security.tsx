import { createFileRoute, Link, useNavigate } from "@tanstack/react-router";
import { useEffect, useState } from "react";
import { ArrowLeft, KeyRound, Mail, ShieldCheck } from "lucide-react";
import { toast } from "sonner";
import { AccountVerification } from "@/components/account-verification";
import { JivLogo } from "@/components/jiv-logo";
import { useSession } from "@/hooks/use-session";
import { supabase } from "@/integrations/supabase/client";

export const Route = createFileRoute("/security")({
  head: () => ({ meta: [{ title: "Password & security — Jiv" }] }),
  component: SecurityPage,
});

const input =
  "w-full rounded-2xl bg-paper/75 px-4 py-3 text-sm text-ink outline-none ring-1 ring-line placeholder:text-ink-soft/70 focus:ring-terra";
const mono = "font-mono text-[10px] uppercase tracking-[0.22em] text-ink-soft";

function SecurityPage() {
  const session = useSession();
  const navigate = useNavigate();
  const email = session?.user.email ?? "";
  const [verified, setVerified] = useState(false);
  const [password, setPassword] = useState("");
  const [confirm, setConfirm] = useState("");
  const [saving, setSaving] = useState(false);
  const [resetting, setResetting] = useState(false);

  useEffect(() => {
    if (session === null) navigate({ to: "/auth" });
  }, [session, navigate]);

  if (session === undefined) {
    return (
      <div className="flex min-h-screen items-center justify-center bg-paper">
        <JivLogo className="h-24 w-24 opacity-50" />
      </div>
    );
  }

  const changePassword = async () => {
    if (password.length < 8) {
      toast.error("Use at least 8 characters.");
      return;
    }
    if (password !== confirm) {
      toast.error("The new passwords don't match.");
      return;
    }
    setSaving(true);
    const { error } = await supabase.auth.updateUser({ password });
    setSaving(false);
    if (error) {
      toast.error(error.message);
      return;
    }
    setPassword("");
    setConfirm("");
    setVerified(false);
    toast.success("Password changed securely.");
  };

  const sendRecovery = async () => {
    if (!email) return;
    setResetting(true);
    const { error } = await supabase.auth.resetPasswordForEmail(email, {
      redirectTo: `${window.location.origin}/security`,
    });
    setResetting(false);
    if (error) {
      toast.error(error.message);
      return;
    }
    toast.success("Password reset email sent.");
  };

  return (
    <div className="min-h-screen paper-grain bg-paper px-4 pb-16 pt-6 text-ink">
      <div className="mx-auto w-full max-w-2xl">
        <header className="flex items-center justify-between">
          <Link
            to="/profile"
            className="inline-flex items-center gap-1.5 rounded-full bg-cream/65 px-3 py-2 font-mono text-[10px] uppercase tracking-[.18em] text-ink-soft ring-1 ring-line"
          >
            <ArrowLeft className="size-3" /> profile
          </Link>
          <span className={mono}>account security</span>
        </header>

        <div className="mt-7 rounded-[30px] bg-butter/40 p-6 ring-1 ring-line/50">
          <div className="flex items-start gap-3">
            <span className="grid size-10 shrink-0 place-items-center rounded-2xl bg-cream ring-1 ring-line">
              <ShieldCheck className="size-5 text-terra" />
            </span>
            <div>
              <p className={mono}>password & verification</p>
              <h1 className="mt-1 font-display text-3xl italic">Keep your side of Jiv private.</h1>
              <p className="mt-1 text-sm text-ink-soft">{email}</p>
            </div>
          </div>

          {!verified ? (
            <div className="mt-6">
              <p className="font-display text-xl italic">Change password</p>
              <p className="mt-1 text-xs leading-relaxed text-ink-soft">
                Verify with your current password or a code sent to your email first.
              </p>
              <AccountVerification
                email={email}
                actionLabel="Verify & continue"
                onVerified={() => setVerified(true)}
              />
            </div>
          ) : (
            <div className="mt-6 rounded-2xl bg-paper/65 p-4 ring-1 ring-line">
              <div className="flex items-center gap-2">
                <KeyRound className="size-4 text-terra" />
                <p className="font-display text-lg italic">Choose a new password</p>
              </div>
              <div className="mt-3 space-y-3">
                <input
                  className={input}
                  type="password"
                  minLength={8}
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  placeholder="new password (8+ characters)"
                  autoComplete="new-password"
                />
                <input
                  className={input}
                  type="password"
                  minLength={8}
                  value={confirm}
                  onChange={(e) => setConfirm(e.target.value)}
                  placeholder="repeat new password"
                  autoComplete="new-password"
                />
                <button
                  type="button"
                  onClick={() => void changePassword()}
                  disabled={saving}
                  className="w-full rounded-2xl bg-terra py-3 text-sm font-medium text-paper disabled:opacity-50"
                >
                  {saving ? "Updating…" : "Update password"}
                </button>
              </div>
            </div>
          )}
        </div>

        <div className="mt-4 rounded-[28px] bg-cream/55 p-5 ring-1 ring-line/50">
          <div className="flex items-start gap-3">
            <Mail className="mt-0.5 size-5 text-ink-soft" />
            <div className="grow">
              <p className="font-display text-xl italic">Forgot your password?</p>
              <p className="mt-1 text-xs leading-relaxed text-ink-soft">
                Send a secure recovery link to your account email. You can use this even if you
                don't remember the old password.
              </p>
              <button
                type="button"
                onClick={() => void sendRecovery()}
                disabled={resetting}
                className="mt-3 w-full rounded-2xl bg-paper/75 py-3 text-sm font-medium ring-1 ring-line disabled:opacity-50"
              >
                {resetting ? "Sending…" : "Send password reset email"}
              </button>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
