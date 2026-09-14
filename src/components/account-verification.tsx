import { useState } from "react";
import { toast } from "sonner";
import { supabase } from "@/integrations/supabase/client";

type Props = {
  email: string;
  actionLabel: string;
  onVerified: () => Promise<void> | void;
  busy?: boolean;
};

const field =
  "w-full rounded-2xl bg-paper/80 px-4 py-3 text-sm text-ink outline-none ring-1 ring-line placeholder:text-ink-soft/70 focus:ring-terra";

export function AccountVerification({ email, actionLabel, onVerified, busy = false }: Props) {
  const [method, setMethod] = useState<"password" | "email">("password");
  const [password, setPassword] = useState("");
  const [code, setCode] = useState("");
  const [sending, setSending] = useState(false);
  const [verifying, setVerifying] = useState(false);
  const [codeSent, setCodeSent] = useState(false);

  const verifyPassword = async () => {
    if (!password) {
      toast.error("Enter your current password.");
      return;
    }
    setVerifying(true);
    const { error } = await supabase.auth.signInWithPassword({ email, password });
    setVerifying(false);
    if (error) {
      toast.error("That password didn't match.");
      return;
    }
    await onVerified();
  };

  const sendCode = async () => {
    setSending(true);
    const { error } = await supabase.auth.signInWithOtp({
      email,
      options: { shouldCreateUser: false },
    });
    setSending(false);
    if (error) {
      toast.error(error.message);
      return;
    }
    setCodeSent(true);
    toast.success("Verification code sent to your email.");
  };

  const verifyCode = async () => {
    if (code.trim().length < 6) {
      toast.error("Enter the code from your email.");
      return;
    }
    setVerifying(true);
    const { error } = await supabase.auth.verifyOtp({ email, token: code.trim(), type: "email" });
    setVerifying(false);
    if (error) {
      toast.error("That code is invalid or expired.");
      return;
    }
    await onVerified();
  };

  return (
    <div className="mt-3 rounded-2xl bg-paper/75 p-4 ring-1 ring-line">
      <div className="grid grid-cols-2 gap-1 rounded-xl bg-cream/60 p-1">
        <button
          type="button"
          onClick={() => setMethod("password")}
          className={`rounded-lg px-3 py-2 text-xs ${method === "password" ? "bg-paper shadow-sm" : "text-ink-soft"}`}
        >
          Password
        </button>
        <button
          type="button"
          onClick={() => setMethod("email")}
          className={`rounded-lg px-3 py-2 text-xs ${method === "email" ? "bg-paper shadow-sm" : "text-ink-soft"}`}
        >
          Email code
        </button>
      </div>

      {method === "password" ? (
        <div className="mt-3 space-y-2">
          <input
            className={field}
            type="password"
            value={password}
            onChange={(e) => setPassword(e.target.value)}
            placeholder="current password"
            autoComplete="current-password"
          />
          <button
            type="button"
            onClick={() => void verifyPassword()}
            disabled={busy || verifying}
            className="w-full rounded-2xl bg-terra py-3 text-sm font-medium text-paper disabled:opacity-50"
          >
            {verifying ? "Checking…" : actionLabel}
          </button>
        </div>
      ) : (
        <div className="mt-3 space-y-2">
          {!codeSent ? (
            <button
              type="button"
              onClick={() => void sendCode()}
              disabled={sending}
              className="w-full rounded-2xl bg-cream py-3 text-sm font-medium ring-1 ring-line disabled:opacity-50"
            >
              {sending ? "Sending…" : `Send code to ${email}`}
            </button>
          ) : (
            <>
              <input
                className={field}
                inputMode="numeric"
                value={code}
                onChange={(e) => setCode(e.target.value.replace(/\D/g, "").slice(0, 8))}
                placeholder="email verification code"
                autoComplete="one-time-code"
              />
              <button
                type="button"
                onClick={() => void verifyCode()}
                disabled={busy || verifying}
                className="w-full rounded-2xl bg-terra py-3 text-sm font-medium text-paper disabled:opacity-50"
              >
                {verifying ? "Checking…" : actionLabel}
              </button>
              <button
                type="button"
                onClick={() => void sendCode()}
                disabled={sending}
                className="w-full py-1 text-xs text-ink-soft"
              >
                Resend code
              </button>
            </>
          )}
        </div>
      )}
    </div>
  );
}
