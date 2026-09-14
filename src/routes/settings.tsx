import { createFileRoute, Link, useNavigate } from "@tanstack/react-router";
import { useEffect, useState } from "react";
import { ArrowLeft, Lock } from "lucide-react";
import { useSession } from "@/hooks/use-session";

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
  const [animations, setAnimations] = useState(() => typeof window === "undefined" || localStorage.getItem("jiv:animations") !== "off");
  const [reduced, setReduced] = useState(() => typeof window !== "undefined" && localStorage.getItem("jiv:reduced-motion") === "on");
  useEffect(() => {
    if (session === null) navigate({ to: "/auth" });
  }, [session, navigate]);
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
          <div className="mt-4 rounded-2xl bg-cream/65 p-4 ring-1 ring-line">
            <div className="flex items-center justify-between gap-3"><p className="font-display text-lg italic">Coming soon 🔒</p><span className="rounded-full bg-butter/70 px-2.5 py-1 font-mono text-[9px] uppercase tracking-[0.16em] text-ink-soft">Soon</span></div>
            <p className="mt-2 text-xs leading-relaxed text-ink-soft">Full Jiv App Lock is being polished for a proper, reliable release. It is temporarily unavailable.</p>
          </div>
        </section>
        <section className={`${card} mt-4 bg-cream/55`}>
          <p className={mono}>general</p>
          <div className="mt-3 space-y-2"><Link to="/profile" className="flex items-center justify-between rounded-2xl bg-paper/60 px-4 py-3 ring-1 ring-line"><span>Profile & account</span><span>›</span></Link><Link to="/security" className="flex items-center justify-between rounded-2xl bg-paper/60 px-4 py-3 ring-1 ring-line"><span>Password & security</span><span>›</span></Link></div>
        </section>
      </div>
    </div>
  );
}
