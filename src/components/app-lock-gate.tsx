import { useEffect, useState, type ReactNode } from "react";
import { useLocation } from "@tanstack/react-router";
import { KeyRound, ShieldCheck } from "lucide-react";
import { AccountVerification } from "@/components/account-verification";
import { defaultAppLock, getAppLock, hashSecret, setAppLock, type AppLockConfig } from "@/lib/privacy-settings";
import { useSession } from "@/hooks/use-session";

const mono = "font-mono text-[10px] uppercase tracking-[0.2em] text-ink-soft";

function readConfig(): AppLockConfig {
  const raw = getAppLock();
  return {
    ...defaultAppLock,
    ...raw,
    featureLocks: { ...defaultAppLock.featureLocks, ...(raw.featureLocks ?? {}) },
    backupHashes: Array.isArray(raw.backupHashes) ? raw.backupHashes : [],
  };
}

export function AppLockGate({ children }: { children: ReactNode }) {
  const session = useSession();
  const location = useLocation();
  const [mounted, setMounted] = useState(false);
  const [config, setConfig] = useState<AppLockConfig>(defaultAppLock);
  const [locked, setLocked] = useState(false);
  const [value, setValue] = useState("");
  const [error, setError] = useState("");
  const [recovery, setRecovery] = useState(false);
  const [verify, setVerify] = useState(false);
  const [featureUnlocked, setFeatureUnlocked] = useState(false);

  useEffect(() => {
    const next = readConfig();
    setConfig(next);
    setLocked(next.enabled);
    setMounted(true);

    const refresh = () => {
      const updated = readConfig();
      setConfig(updated);
      setLocked(updated.enabled);
      setFeatureUnlocked(false);
      setValue("");
      setError("");
    };
    window.addEventListener("jiv:privacy-settings", refresh);

    const onVisibility = () => {
      if (document.visibilityState === "hidden" && readConfig().enabled) {
        setLocked(true);
        setFeatureUnlocked(false);
        setValue("");
        setError("");
      }
    };
    document.addEventListener("visibilitychange", onVisibility);

    return () => {
      window.removeEventListener("jiv:privacy-settings", refresh);
      document.removeEventListener("visibilitychange", onVisibility);
    };
  }, []);

  useEffect(() => {
    setFeatureUnlocked(false);
    setError("");
    setValue("");
  }, [location.pathname]);

  useEffect(() => {
    if (!mounted || !config.enabled || !locked || config.autoLock === "immediately") return;
    const mins = config.autoLock === "1m" ? 1 : config.autoLock === "5m" ? 5 : 15;
    const timer = window.setTimeout(() => setLocked(true), mins * 60_000);
    return () => window.clearTimeout(timer);
  }, [mounted, config, locked]);

  const featureForPath: Record<string, string> = {
    "/daily": "Daily",
    "/memories": "Memories",
    "/love-letters": "Love Letters",
    "/chat": "Chat",
    "/cycle": "Cycle",
    "/jivlings": "Jivlings",
    "/profile": "Profile",
  };
  const featureName = featureForPath[location.pathname];
  const featureLocked = !!featureName && !!config.featureLocks[featureName];

  if (!mounted || session === undefined) return <>{children}</>;
  if (!config.enabled || (!locked && (!featureLocked || featureUnlocked))) return <>{children}</>;

  const unlock = async () => {
    setError("");
    if (!value) {
      setError("Enter your App Lock PIN.");
      return;
    }
    const hash = await hashSecret(value);
    if (hash !== config.hash) {
      setError("That PIN is not correct. Try again.");
      setValue("");
      return;
    }
    setValue("");
    setLocked(false);
    setFeatureUnlocked(featureLocked);
  };

  const unlockWithBackup = async () => {
    setError("");
    const hash = await hashSecret(value.trim().toUpperCase());
    const index = config.backupHashes.indexOf(hash);
    if (index < 0) {
      setError("Backup code not recognised.");
      return;
    }
    const next = { ...config, backupHashes: config.backupHashes.filter((_, i) => i !== index) };
    setAppLock(next);
    setConfig(next);
    setValue("");
    setLocked(false);
    setFeatureUnlocked(featureLocked);
  };

  const resetAfterVerification = async () => {
    const next = { ...config, enabled: false, hash: "", backupHashes: [] };
    setAppLock(next);
    setConfig(next);
    setLocked(false);
    setFeatureUnlocked(false);
    setValue("");
    setVerify(false);
  };

  return (
    <div className="fixed inset-0 z-[9999] flex min-h-[100dvh] items-center justify-center overflow-y-auto bg-paper px-4 py-6 text-ink paper-grain">
      <div className="w-full max-w-[390px] rounded-[32px] bg-rose/30 p-5 shadow-[0_24px_80px_rgba(76,48,40,0.14)] ring-1 ring-line sm:p-7">
        <div className="mx-auto grid size-16 place-items-center rounded-[22px] bg-cream ring-1 ring-line"><KeyRound className="size-7 text-terra" /></div>
        <p className={`${mono} mt-5 text-center`}>jiv privacy lock</p>
        <h1 className="mt-2 text-center font-display text-3xl italic">Just between you two.</h1>
        <p className="mx-auto mt-2 max-w-xs text-center text-xs leading-relaxed text-ink-soft">This Jiv is private. Enter your App Lock PIN to continue. 🔒</p>

        {!recovery && !verify ? (
          <div className="mt-6">
            <label className="block text-left text-[11px] font-medium text-ink-soft">App Lock PIN</label>
            <input autoFocus type="password" inputMode="numeric" autoComplete="off" maxLength={12} value={value} onChange={(e) => { setValue(e.target.value.replace(/\D/g, "")); setError(""); }} onKeyDown={(e) => { if (e.key === "Enter") void unlock(); }} placeholder="Enter PIN" className="mt-2 w-full rounded-2xl bg-paper px-4 py-3.5 text-center text-lg tracking-[0.35em] outline-none ring-1 ring-line transition focus:ring-2 focus:ring-terra/40" />
            {error && <p className="mt-2 text-center text-xs text-terra">{error}</p>}
            <button type="button" onClick={() => void unlock()} className="mt-3 w-full rounded-2xl bg-terra py-3.5 text-sm font-medium text-paper transition-transform active:scale-[0.99]">Unlock Jiv</button>
            <button type="button" onClick={() => { setRecovery(true); setValue(""); setError(""); }} className="mt-4 block w-full text-xs text-ink-soft underline underline-offset-4">Use a backup code</button>
            <button type="button" onClick={() => { setVerify(true); setValue(""); setError(""); }} className="mt-3 block w-full text-xs text-ink-soft">Forgot your App Lock?</button>
          </div>
        ) : recovery ? (
          <div className="mt-6">
            <label className="block text-left text-[11px] font-medium text-ink-soft">Backup recovery code</label>
            <input autoFocus value={value} onChange={(e) => { setValue(e.target.value.toUpperCase()); setError(""); }} onKeyDown={(e) => { if (e.key === "Enter") void unlockWithBackup(); }} placeholder="8-character code" className="mt-2 w-full rounded-2xl bg-paper px-4 py-3.5 text-center font-mono text-sm uppercase tracking-[0.16em] outline-none ring-1 ring-line" />
            {error && <p className="mt-2 text-center text-xs text-terra">{error}</p>}
            <button type="button" onClick={() => void unlockWithBackup()} className="mt-3 w-full rounded-2xl bg-terra py-3.5 text-sm font-medium text-paper">Use backup code</button>
            <button type="button" onClick={() => { setRecovery(false); setValue(""); setError(""); }} className="mt-3 w-full py-2 text-xs text-ink-soft">Back to PIN</button>
          </div>
        ) : (
          <div className="mt-5 text-left">
            <p className={mono}>safe reset</p>
            <p className="mt-1 text-xs leading-relaxed text-ink-soft">Verify your Jiv account to turn off the lock.</p>
            <AccountVerification email={session?.user.email ?? ""} actionLabel="Verify & reset lock" onVerified={resetAfterVerification} />
            <button type="button" onClick={() => { setVerify(false); setValue(""); }} className="mt-2 w-full text-xs text-ink-soft">Back to PIN</button>
          </div>
        )}

        <div className="mt-6 flex items-center justify-center gap-1.5 text-[9px] text-ink-soft"><ShieldCheck className="size-3" /> Recovery never exposes your account password.</div>
      </div>
    </div>
  );
}
