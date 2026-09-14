import { createFileRoute, Link, useNavigate } from "@tanstack/react-router";
import { useEffect, useState } from "react";
import { ArrowLeft, Check, Copy, KeyRound, Lock, ShieldCheck } from "lucide-react";
import { toast } from "sonner";
import { AccountVerification } from "@/components/account-verification";
import { useSession } from "@/hooks/use-session";
import { supabase } from "@/integrations/supabase/client";
import { getAppLock, setAppLock, hashSecret, generateBackupCodes, type AppLockConfig } from "@/lib/privacy-settings";

export const Route = createFileRoute("/settings")({
  head: () => ({ meta: [{ title: "Settings · Jiv" }] }),
  component: SettingsPage,
});

const mono = "font-mono text-[10px] uppercase tracking-[0.2em] text-ink-soft";
const card = "rounded-[28px] p-5 ring-1 ring-line";
const toggle = "size-5 accent-[var(--terra)]";

function SettingsPage() {
  const navigate = useNavigate();
  const session = useSession();
  const [config, setConfig] = useState<AppLockConfig>(getAppLock());
  const [pin, setPin] = useState("");
  const [confirmPin, setConfirmPin] = useState("");
  const [backupCodes, setBackupCodes] = useState<string[]>([]);
  const [showVerify, setShowVerify] = useState(false);
  const [animations, setAnimations] = useState(() => typeof window === "undefined" || localStorage.getItem("jiv:animations") !== "off");
  const [reduced, setReduced] = useState(() => typeof window !== "undefined" && localStorage.getItem("jiv:reduced-motion") === "on");
  useEffect(() => {
    if (session === null) navigate({ to: "/auth" });
  }, [session, navigate]);
  const updateConfig = (patch: Partial<AppLockConfig>) => {
    const next = { ...config, ...patch };
    setConfig(next); setAppLock(next);
  };
  const setupLock = async () => {
    if (pin.length < 4 || pin.length > 12) return toast.error("Use a 4–12 digit PIN");
    if (!/^\d+$/.test(pin)) return toast.error("PIN must contain digits only");
    if (pin !== confirmPin) return toast.error("PINs do not match");
    const codes = generateBackupCodes();
    updateConfig({ enabled: true, method: "pin", hash: await hashSecret(pin), backupHashes: await Promise.all(codes.map(hashSecret)) });
    setBackupCodes(codes); setPin(""); setConfirmPin("");
    toast.success("App Lock is on — save your backup codes");
    return true;
  };
  const disableLock = () => setShowVerify(true);
  const verifyDisable = async () => { updateConfig({ enabled: false, hash: "", backupHashes: [] }); setShowVerify(false); toast.success("App Lock turned off"); };
  const saveAnimations = (on: boolean, reduce: boolean) => {
    setAnimations(on); setReduced(reduce);
    localStorage.setItem("jiv:animations", on ? "on" : "off");
    localStorage.setItem("jiv:reduced-motion", reduce ? "on" : "off");
    window.dispatchEvent(new Event("jiv:animation-settings"));
  };
  if (!session) return <div className="min-h-screen bg-paper" />;
  return (
    <div className="min-h-screen paper-grain bg-paper text-ink">
      <div className="mx-auto w-full max-w-3xl px-4 pb-16 pt-6">
        <header className="flex items-center justify-between">
          <Link to="/" className={`${mono} inline-flex items-center gap-1.5 rounded-full bg-cream/60 px-3 py-2 ring-1 ring-line`}><ArrowLeft className="size-3" /> home</Link>
          <p className="font-display text-2xl italic">Settings</p>
        </header>
        <section className={`${card} mt-5 bg-butter/35`}>
          <p className={mono}>motion & feel</p>
          <label className="mt-4 flex items-center justify-between gap-3"><span><b className="font-display text-lg italic font-medium">Animations</b><span className="block text-xs text-ink-soft">Keep Jiv soft, alive and playful.</span></span><input type="checkbox" className={toggle} checked={animations} onChange={e => saveAnimations(e.target.checked, reduced)} /></label>
          <label className="mt-4 flex items-center justify-between gap-3"><span><b className="font-display text-lg italic font-medium">Reduced motion</b><span className="block text-xs text-ink-soft">Prefer calmer transitions and movement.</span></span><input type="checkbox" className={toggle} checked={reduced} onChange={e => saveAnimations(animations, e.target.checked)} /></label>
        </section>
        <section className={`${card} mt-4 bg-rose/30`}>
          <div className="flex items-center gap-3"><span className="grid size-11 place-items-center rounded-2xl bg-cream ring-1 ring-line"><Lock className="size-5 text-terra" /></span><div><p className={mono}>privacy</p><p className="font-display text-xl italic">App Lock</p></div></div>
          <p className="mt-3 font-display text-lg italic">For your eyes only 👀🔒</p>
          <p className="mt-1 text-xs leading-relaxed text-ink-soft">Because sometimes parents have more curiosity than you do. 😭</p>
          {!config.enabled ? (
            <div className="mt-4 space-y-2">
              <input inputMode="numeric" maxLength={12} type="password" placeholder="4–12 digit PIN" value={pin} onChange={e => setPin(e.target.value.replace(/\D/g, ""))} className="w-full rounded-2xl bg-paper/70 px-4 py-3 outline-none ring-1 ring-line" />
              <input inputMode="numeric" maxLength={12} type="password" placeholder="Confirm PIN" value={confirmPin} onChange={e => setConfirmPin(e.target.value.replace(/\D/g, ""))} className="w-full rounded-2xl bg-paper/70 px-4 py-3 outline-none ring-1 ring-line" />
              <button onClick={() => void setupLock()} className="w-full rounded-2xl bg-terra py-3 text-sm font-medium text-paper">Turn on App Lock</button>
            </div>
          ) : (
            <div className="mt-4 space-y-3">
              <div className="rounded-2xl bg-cream/60 p-4 ring-1 ring-line"><p className={mono}>auto-lock</p><select value={config.autoLock} onChange={e => updateConfig({ autoLock: e.target.value as AppLockConfig["autoLock"] })} className="mt-2 w-full rounded-xl bg-paper px-3 py-2 text-sm ring-1 ring-line"><option value="immediately">Immediately</option><option value="1m">After 1 minute</option><option value="5m">After 5 minutes</option><option value="15m">After 15 minutes</option></select></div>
              <div className="rounded-2xl bg-cream/60 p-4 ring-1 ring-line"><p className={mono}>feature locks</p>{["Daily", "Memories", "Love Letters", "Chat", "Shared Media", "Cycle", "Jivlings", "Profile"].map(name => <label key={name} className="mt-2 flex items-center justify-between text-sm"><span>{name}</span><input type="checkbox" className={toggle} checked={!!config.featureLocks[name]} onChange={e => updateConfig({ featureLocks: { ...config.featureLocks, [name]: e.target.checked } })} /></label>)}</div>
              <button onClick={disableLock} className="w-full rounded-2xl bg-cream/60 py-3 text-sm ring-1 ring-line">Turn off / reset App Lock</button>
            </div>
          )}
        </section>
        {backupCodes.length > 0 && (
          <section className={`${card} mt-4 bg-sage/30`}>
            <div className="flex items-center gap-3"><ShieldCheck className="size-5 text-terra" /><div><p className={mono}>safety backup</p><p className="font-display text-xl italic">Save these codes</p></div></div>
            <p className="mt-2 text-xs text-ink-soft">Each code is for recovery if you forget your App Lock. Store them somewhere private.</p>
            <div className="mt-3 grid grid-cols-2 gap-2">{backupCodes.map(code => <code key={code} className="rounded-xl bg-paper/80 px-3 py-2 text-center font-mono text-xs ring-1 ring-line">{code}</code>)}</div>
            <button onClick={() => { void navigator.clipboard.writeText(backupCodes.join("\n")); toast.success("Backup codes copied"); }} className="mt-3 flex w-full items-center justify-center gap-2 rounded-2xl bg-cream py-3 text-sm ring-1 ring-line"><Copy className="size-4" /> Copy backup codes</button>
            <button onClick={() => setBackupCodes([])} className="mt-2 w-full py-2 text-xs text-ink-soft">Hide codes</button>
          </section>
        )}
        {showVerify && (
          <section className={`${card} mt-4 bg-cream/70`}>
            <p className={mono}>account verification</p><p className="mt-1 font-display text-lg italic">Verify to reset App Lock</p>
            <AccountVerification email={session.user.email ?? ""} actionLabel="Verify & reset lock" onVerified={verifyDisable} />
          </section>
        )}
        <section className={`${card} mt-4 bg-cream/55`}>
          <p className={mono}>general</p>
          <div className="mt-3 space-y-2"><Link to="/profile" className="flex items-center justify-between rounded-2xl bg-paper/60 px-4 py-3 ring-1 ring-line"><span>Profile & account</span><span>›</span></Link><Link to="/security" className="flex items-center justify-between rounded-2xl bg-paper/60 px-4 py-3 ring-1 ring-line"><span>Password & security</span><span>›</span></Link></div>
        </section>
      </div>
    </div>
  );
}
