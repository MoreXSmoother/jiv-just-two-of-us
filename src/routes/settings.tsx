import { createFileRoute, Link, useNavigate } from "@tanstack/react-router";
import { useEffect, useState } from "react";
import { ArrowLeft, Eye, Lock, Moon, Palette } from "lucide-react";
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
  const [animations, setAnimations] = useState(
    () => typeof window === "undefined" || localStorage.getItem("jiv:animations") !== "off",
  );
  const [reduced, setReduced] = useState(
    () => typeof window !== "undefined" && localStorage.getItem("jiv:reduced-motion") === "on",
  );
  const [theme, setTheme] = useState(() =>
    typeof window !== "undefined" ? localStorage.getItem("jiv:theme") || "paper" : "paper",
  );
  const [eyeComfort, setEyeComfort] = useState(
    () => typeof window !== "undefined" && localStorage.getItem("jiv:eye-comfort") === "on",
  );
  useEffect(() => {
    if (session === null) navigate({ to: "/auth" });
  }, [session, navigate]);
  const applyTheme = (next: string) => {
    setTheme(next);
    localStorage.setItem("jiv:theme", next);
    window.dispatchEvent(new Event("jiv:appearance-settings"));
  };
  const saveEyeComfort = (on: boolean) => {
    setEyeComfort(on);
    localStorage.setItem("jiv:eye-comfort", on ? "on" : "off");
    window.dispatchEvent(new Event("jiv:appearance-settings"));
  };
  const saveAnimations = (on: boolean, reduce: boolean) => {
    setAnimations(on);
    setReduced(reduce);
    localStorage.setItem("jiv:animations", on ? "on" : "off");
    localStorage.setItem("jiv:reduced-motion", reduce ? "on" : "off");
    window.dispatchEvent(new Event("jiv:animation-settings"));
  };
  if (!session) return <div className="min-h-screen bg-paper" />;
  return (
    <div className="min-h-screen paper-grain bg-paper text-ink">
      <div className="mx-auto w-full max-w-3xl px-4 pb-16 pt-6">
        <header className="flex items-center justify-between">
          <Link
            to="/"
            className={`${mono} inline-flex items-center gap-1.5 rounded-full bg-cream/60 px-3 py-2 ring-1 ring-line`}
          >
            <ArrowLeft className="size-3" /> home
          </Link>
          <p className="font-display text-2xl italic">Settings</p>
        </header>
        <section className={`${card} mt-5 bg-cream/60`}>
          <div className="flex items-center gap-3">
            <span className="grid size-11 place-items-center rounded-2xl bg-butter/60 ring-1 ring-line">
              <Palette className="size-5 text-terra" />
            </span>
            <div>
              <p className={mono}>appearance</p>
              <p className="font-display text-xl italic">Make Jiv yours</p>
            </div>
          </div>
          <div className="mt-4 grid grid-cols-2 gap-2 sm:grid-cols-3">
            {[
              ["paper", "Original", "📖"],
              ["rose", "Rose", "🌹"],
              ["sage", "Sage", "🌿"],
              ["lavender", "Lavender", "💜"],
              ["night", "Night", "🌙"],
            ].map(([id, label, emoji]) => (
              <button
                key={id}
                type="button"
                onClick={() => applyTheme(id)}
                className={`rounded-2xl px-3 py-3 text-left ring-1 ring-line ${theme === id ? "bg-terra text-paper ring-terra" : "bg-paper/70 text-ink hover:bg-cream"}`}
              >
                <span className="text-lg">{emoji}</span>
                <span className="mt-1 block text-xs font-medium">{label}</span>
              </button>
            ))}
          </div>
          <label className="mt-4 flex items-center justify-between gap-3 rounded-2xl bg-paper/60 px-4 py-3 ring-1 ring-line">
            <span className="flex items-center gap-2">
              <Eye className="size-4 text-terra" />
              <span>
                <b className="font-display text-lg italic font-medium">Eye comfort</b>
                <span className="block text-xs text-ink-soft">
                  Softer warmth for longer sessions.
                </span>
              </span>
            </span>
            <input
              type="checkbox"
              className={toggle}
              checked={eyeComfort}
              onChange={(e) => saveEyeComfort(e.target.checked)}
            />
          </label>
          {theme === "night" && (
            <p className="mt-2 flex items-center gap-1.5 text-[11px] text-ink-soft">
              <Moon className="size-3" /> Softer dark contrast, not harsh black.
            </p>
          )}
        </section>
        <section className={`${card} mt-5 bg-butter/35`}>
          <p className={mono}>motion & feel</p>
          <label className="mt-4 flex items-center justify-between gap-3">
            <span>
              <b className="font-display text-lg italic font-medium">Animations</b>
              <span className="block text-xs text-ink-soft">Keep Jiv soft, alive and playful.</span>
            </span>
            <input
              type="checkbox"
              className={toggle}
              checked={animations}
              onChange={(e) => saveAnimations(e.target.checked, reduced)}
            />
          </label>
          <label className="mt-4 flex items-center justify-between gap-3">
            <span>
              <b className="font-display text-lg italic font-medium">Reduced motion</b>
              <span className="block text-xs text-ink-soft">
                Prefer calmer transitions and movement.
              </span>
            </span>
            <input
              type="checkbox"
              className={toggle}
              checked={reduced}
              onChange={(e) => saveAnimations(animations, e.target.checked)}
            />
          </label>
        </section>
        <section className={`${card} mt-4 bg-sage/25`}>
          <div className="flex items-center gap-3">
            <span className="grid size-11 place-items-center rounded-2xl bg-cream ring-1 ring-line">
              <Palette className="size-5 text-terra" />
            </span>
            <div>
              <p className={mono}>appearance</p>
              <p className="font-display text-xl italic">Make Jiv yours</p>
            </div>
          </div>
          <div className="mt-4 grid grid-cols-2 gap-2 sm:grid-cols-5">
            {[
              ["paper", "📖 Original"],
              ["rose", "🌹 Rose"],
              ["sage", "🌿 Sage"],
              ["lavender", "💜 Lavender"],
              ["night", "🌙 Night"],
            ].map(([value, label]) => (
              <button
                key={value}
                type="button"
                onClick={() => {
                  setTheme(value);
                  localStorage.setItem("jiv:theme", value);
                  window.dispatchEvent(new Event("jiv:appearance-settings"));
                }}
                className={`rounded-2xl px-3 py-3 text-xs ring-1 ring-line ${theme === value ? "bg-terra text-paper" : "bg-cream/60"}`}
              >
                {label}
              </button>
            ))}
          </div>
          <label className="mt-4 flex items-center justify-between gap-3">
            <span className="flex items-center gap-2">
              <Eye className="size-4" />
              <span>
                <b className="font-display text-lg italic font-medium">Eye comfort</b>
                <span className="block text-xs text-ink-soft">
                  Warmer contrast for late-night Jiv.
                </span>
              </span>
            </span>
            <input
              type="checkbox"
              className={toggle}
              checked={eyeComfort}
              onChange={(e) => {
                setEyeComfort(e.target.checked);
                localStorage.setItem("jiv:eye-comfort", e.target.checked ? "on" : "off");
                window.dispatchEvent(new Event("jiv:appearance-settings"));
              }}
            />
          </label>
        </section>
        <section className={`${card} mt-4 bg-rose/30`}>
          <div className="flex items-center gap-3">
            <span className="grid size-11 place-items-center rounded-2xl bg-cream ring-1 ring-line">
              <Lock className="size-5 text-terra" />
            </span>
            <div>
              <p className={mono}>privacy</p>
              <p className="font-display text-xl italic">App Lock</p>
            </div>
          </div>
          <div className="mt-4 rounded-2xl bg-cream/65 p-4 ring-1 ring-line">
            <div className="flex items-center justify-between gap-3">
              <p className="font-display text-lg italic">Coming soon 🔒</p>
              <span className="rounded-full bg-butter/70 px-2.5 py-1 font-mono text-[9px] uppercase tracking-[0.16em] text-ink-soft">
                Soon
              </span>
            </div>
            <p className="mt-2 text-xs leading-relaxed text-ink-soft">
              Full Jiv App Lock is being polished for a proper, reliable release. It is temporarily
              unavailable.
            </p>
          </div>
        </section>
        <section className={`${card} mt-4 bg-cream/55`}>
          <p className={mono}>general</p>
          <div className="mt-3 space-y-2">
            <Link
              to="/profile"
              className="flex items-center justify-between rounded-2xl bg-paper/60 px-4 py-3 ring-1 ring-line"
            >
              <span>Profile & account</span>
              <span>›</span>
            </Link>
            <Link
              to="/security"
              className="flex items-center justify-between rounded-2xl bg-paper/60 px-4 py-3 ring-1 ring-line"
            >
              <span>Password & security</span>
              <span>›</span>
            </Link>
          </div>
        </section>
      </div>
    </div>
  );
}
