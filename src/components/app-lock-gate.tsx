import { useEffect, useState, type ReactNode } from "react";
import { KeyRound, ShieldCheck } from "lucide-react";
import { AccountVerification } from "@/components/account-verification";
import { getAppLock, hashSecret, setAppLock } from "@/lib/privacy-settings";
import { useSession } from "@/hooks/use-session";
import { useLocation } from "@tanstack/react-router";

const mono = "font-mono text-[10px] uppercase tracking-[0.2em] text-ink-soft";

export function AppLockGate({ children }: { children: ReactNode }) {
  const session = useSession();
  const location = useLocation();
  const [config, setConfig] = useState(getAppLock());
  const [locked, setLocked] = useState(() => getAppLock().enabled);
  const [value, setValue] = useState("");
  const [recovery, setRecovery] = useState(false);
  const [verify, setVerify] = useState(false);
  const [featureUnlocked, setFeatureUnlocked] = useState(false);
  useEffect(() => setFeatureUnlocked(false), [location.pathname]);

  useEffect(() => {
    const refresh = () => { const next = getAppLock(); setConfig(next); if (!next.enabled) setLocked(false); };
    window.addEventListener("jiv:privacy-settings", refresh);
    const onVisibility = () => { if (document.visibilityState === "hidden" && getAppLock().enabled) setLocked(true); };
    document.addEventListener("visibilitychange", onVisibility);
    return () => { window.removeEventListener("jiv:privacy-settings", refresh); document.removeEventListener("visibilitychange", onVisibility); };
  }, []);

  useEffect(() => {
    if (!config.enabled || !locked || config.autoLock === "immediately") return;
    const mins = config.autoLock === "1m" ? 1 : config.autoLock === "5m" ? 5 : 15;
    const timer = window.setTimeout(() => setLocked(true), mins * 60_000);
    return () => window.clearTimeout(timer);
  }, [config, locked]);

  const featureForPath: Record<string, string> = { "/daily": "Daily", "/memories": "Memories", "/love-letters": "Love Letters", "/chat": "Chat", "/cycle": "Cycle", "/jivlings": "Jivlings", "/profile": "Profile" };
  const featureName = featureForPath[location.pathname];
  const featureLocked = !!featureName && !!config.featureLocks[featureName];
  if (session === undefined || !config.enabled || (!locked && (!featureLocked || featureUnlocked))) return <>{children}</>;
  const lockIsBlocking = locked || featureLocked;

  const unlock = async () => {
    const hash = await hashSecret(value);
    if (hash !== config.hash) return false;
    setValue(""); setLocked(featureLocked ? false : false); setFeatureUnlocked(featureLocked); return true;
  };
  const unlockWithBackup = async () => {
    const hash = await hashSecret(value.trim().toUpperCase());
    const index = config.backupHashes.indexOf(hash);
    if (index < 0) return false;
    const next = { ...config, backupHashes: config.backupHashes.filter((_, i) => i !== index) };
    setAppLock(next); setConfig(next); setValue(""); setLocked(false); setFeatureUnlocked(featureLocked); return true;
  };
  const resetAfterVerification = async () => {
    const next = { ...config, enabled: false, hash: "", backupHashes: [] };
    setAppLock(next); setConfig(next); setLocked(false); setVerify(false);
  };

  if (!lockIsBlocking) return <>{children}</>;

  return (
    <div className="fixed inset-0 z-[100] flex min-h-screen items-center justify-center bg-paper px-5 text-ink paper-grain">
      <div className="w-full max-w-sm rounded-[30px] bg-rose/25 p-6 text-center ring-1 ring-line shadow-xl">
        <div className="mx-auto grid size-14 place-items-center rounded-2xl bg-cream ring-1 ring-line"><KeyRound className="size-6 text-terra" /></div>
        <p className={`${mono} mt-5`}>jiv privacy lock</p>
        <h1 className="mt-2 font-display text-3xl italic">Just between you two.</h1>
        <p className="mt-2 text-xs leading-relaxed text-ink-soft">Parents, siblings, curious friends — sorry, this space is private. 😭</p>
        {!recovery && !verify ? (
          <>
            <input autoFocus type="password" inputMode="numeric" value={value} onChange={e => setValue(e.target.value)} onKeyDown={e => { if (e.key === "Enter") void unlock(); }} placeholder="Enter App Lock PIN" className="mt-5 w-full rounded-2xl bg-paper px-4 py-3 text-center tracking-[0.3em] outline-none ring-1 ring-line" />
            <button onClick={() => void unlock()} className="mt-3 w-full rounded-2xl bg-terra py-3 text-sm font-medium text-paper">Unlock Jiv</button>
            <button onClick={() => { setRecovery(true); setValue(""); }} className="mt-3 text-xs text-ink-soft underline underline-offset-4">Use a backup code</button>
            <button onClick={() => setVerify(true)} className="mt-3 block w-full text-xs text-ink-soft">Forgot your App Lock?</button>
          </>
        ) : recovery ? (
          <>
            <input autoFocus value={value} onChange={e => setValue(e.target.value)} placeholder="8-character backup code" className="mt-5 w-full rounded-2xl bg-paper px-4 py-3 text-center font-mono uppercase outline-none ring-1 ring-line" />
            <button onClick={() => void unlockWithBackup()} className="mt-3 w-full rounded-2xl bg-terra py-3 text-sm font-medium text-paper">Use backup code</button>
            <button onClick={() => { setRecovery(false); setValue(""); }} className="mt-3 text-xs text-ink-soft">Back</button>
          </>
        ) : (
          <div className="mt-4 text-left"><p className={mono}>safe reset</p><p className="mt-1 text-xs text-ink-soft">Verify your Jiv account to turn off the lock.</p><AccountVerification email={session?.user.email ?? ""} actionLabel="Verify & reset lock" onVerified={resetAfterVerification} /><button onClick={() => setVerify(false)} className="mt-2 w-full text-xs text-ink-soft">Back</button></div>
        )}
        <div className="mt-5 flex items-center justify-center gap-1.5 text-[9px] text-ink-soft"><ShieldCheck className="size-3" /> Recovery never exposes your account password.</div>
      </div>
    </div>
  );
}
