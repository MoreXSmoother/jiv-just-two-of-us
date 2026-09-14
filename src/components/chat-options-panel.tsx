import { useEffect, useState } from "react";
import { X } from "lucide-react";
import {
  getChatTheme,
  getExpiry,
  setChatTheme,
  setExpiry,
  type ChatTheme,
  type ExpiryOption,
} from "@/lib/chat-preferences";

export function ChatOptionsPanel({ pairId, onClose }: { pairId: string; onClose: () => void }) {
  const [expiry, setExpiryState] = useState<ExpiryOption>(() => getExpiry(pairId));
  const [theme, setThemeState] = useState<ChatTheme>(() => getChatTheme(pairId));
  useEffect(() => {
    const refresh = () => {
      setExpiryState(getExpiry(pairId));
      setThemeState(getChatTheme(pairId));
    };
    window.addEventListener("jiv:chat-preferences", refresh);
    return () => window.removeEventListener("jiv:chat-preferences", refresh);
  }, [pairId]);
  const expiryOptions: [ExpiryOption, string][] = [["off", "Off"], ["1h", "1 hour"], ["24h", "24 hours"], ["7d", "7 days"]];
  const themes: [ChatTheme, string][] = [["default", "Paper"], ["rose", "Rose"], ["sage", "Sage"], ["butter", "Butter"]];
  return (
    <div className="absolute inset-x-3 top-[68px] z-50 rounded-[24px] bg-cream p-4 shadow-lg ring-1 ring-line sm:inset-x-auto sm:right-4 sm:w-80">
      <div className="flex items-center justify-between"><p className="font-display text-xl italic">Chat settings</p><button onClick={onClose} aria-label="Close"><X className="size-4 text-ink-soft" /></button></div>
      <p className="mt-4 font-mono text-[9px] uppercase tracking-[0.2em] text-ink-soft">Disappearing messages</p>
      <div className="mt-2 grid grid-cols-4 gap-1.5">{expiryOptions.map(([value, label]) => <button key={value} onClick={() => { setExpiry(pairId, value); setExpiryState(value); }} className={`rounded-xl px-2 py-2 text-xs ring-1 ring-line ${expiry === value ? "bg-butter" : "bg-paper/60"}`}>{label}</button>)}</div>
      <p className="mt-4 font-mono text-[9px] uppercase tracking-[0.2em] text-ink-soft">Chat paper</p>
      <div className="mt-2 grid grid-cols-4 gap-1.5">{themes.map(([value, label]) => <button key={value} onClick={() => { setChatTheme(pairId, value); setThemeState(value); }} className={`rounded-xl px-2 py-2 text-xs ring-1 ring-line ${theme === value ? "bg-butter" : "bg-paper/60"}`}>{label}</button>)}</div>
      <p className="mt-3 text-[10px] leading-relaxed text-ink-soft">Expiry is applied to new messages. Chat paper stays private to this device.</p>
    </div>
  );
}
