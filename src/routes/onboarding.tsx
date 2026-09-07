import { createFileRoute, useNavigate } from "@tanstack/react-router";
import { useEffect, useState } from "react";
import { toast } from "sonner";
import { useQueryClient } from "@tanstack/react-query";
import { supabase } from "@/integrations/supabase/client";
import { useSession } from "@/hooks/use-session";

export const Route = createFileRoute("/onboarding")({
  head: () => ({
    meta: [
      { title: "Open your space — Jiv" },
      { name: "description", content: "Create your private space for two, or join your partner's." },
      { property: "og:title", content: "Open your space — Jiv" },
      { property: "og:description", content: "Create your private space for two, or join your partner's." },
    ],
  }),
  component: OnboardingPage,
});

function OnboardingPage() {
  const navigate = useNavigate();
  const queryClient = useQueryClient();
  const session = useSession();
  const [tab, setTab] = useState<"create" | "join">("create");
  const [name, setName] = useState("");
  const [since, setSince] = useState("");
  const [code, setCode] = useState("");
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    if (session === null) navigate({ to: "/auth" });
  }, [session, navigate]);

  async function saveName(userId: string) {
    if (!name.trim()) return;
    await supabase.from("profiles").update({ display_name: name.trim() }).eq("id", userId);
  }

  async function createSpace(e: React.FormEvent) {
    e.preventDefault();
    if (!session) return;
    setBusy(true);
    try {
      await saveName(session.user.id);
      const { data: pair, error } = await supabase
        .from("pairs")
        .insert({ together_since: since || null })
        .select("id")
        .single();
      if (error) throw error;
      const { error: linkErr } = await supabase
        .from("profiles")
        .update({ pair_id: pair.id })
        .eq("id", session.user.id);
      if (linkErr) throw linkErr;
      await queryClient.invalidateQueries();
      navigate({ to: "/" });
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Something went wrong");
    } finally {
      setBusy(false);
    }
  }

  async function joinSpace(e: React.FormEvent) {
    e.preventDefault();
    if (!session) return;
    setBusy(true);
    try {
      await saveName(session.user.id);
      const { error } = await supabase.rpc("join_pair_by_code", { _code: code });
      if (error) throw error;
      await queryClient.invalidateQueries();
      navigate({ to: "/" });
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Something went wrong");
    } finally {
      setBusy(false);
    }
  }

  const inputCls =
    "w-full rounded-2xl bg-paper/70 ring-1 ring-line px-4 py-3 text-sm text-ink placeholder:text-ink-soft/70 placeholder:italic placeholder:font-display focus:outline-none focus:ring-terra";

  return (
    <div className="min-h-screen paper-grain bg-paper text-ink flex items-center justify-center px-4 py-10">
      <div className="w-full max-w-sm">
        <div className="text-center rise">
          <p className="font-display italic text-3xl leading-none">Almost there</p>
          <p className="mt-3 text-sm text-ink-soft">
            Jiv is a space for exactly two. Open one and share the code, or join with your partner's.
          </p>
        </div>

        <div className="mt-7 rounded-[28px] bg-cream/55 card-tint p-6 rise [animation-delay:120ms]">
          <div className="grid grid-cols-2 gap-1 rounded-2xl bg-paper-2/70 p-1">
            {(["create", "join"] as const).map((t) => (
              <button
                key={t}
                onClick={() => setTab(t)}
                className={`rounded-xl py-2 text-xs font-medium transition-colors ${
                  tab === t ? "bg-cream text-ink shadow-sm" : "text-ink-soft"
                }`}
              >
                {t === "create" ? "Open a space" : "Join with a code"}
              </button>
            ))}
          </div>

          {tab === "create" ? (
            <form onSubmit={createSpace} className="mt-5 space-y-3">
              <input
                className={inputCls}
                placeholder="what should they call you?"
                value={name}
                onChange={(e) => setName(e.target.value)}
              />
              <div>
                <label className="mb-1.5 block font-mono text-[10px] uppercase tracking-[0.2em] text-ink-soft">
                  together since
                </label>
                <input
                  className={inputCls}
                  type="date"
                  value={since}
                  onChange={(e) => setSince(e.target.value)}
                />
              </div>
              <button
                type="submit"
                disabled={busy}
                className="w-full rounded-2xl bg-terra py-3 text-sm font-medium text-paper transition-colors hover:bg-terra/90 disabled:opacity-60"
              >
                {busy ? "Preparing…" : "Open our space"}
              </button>
              <p className="text-center text-xs text-ink-soft">
                You'll get a private invite code to share with one person.
              </p>
            </form>
          ) : (
            <form onSubmit={joinSpace} className="mt-5 space-y-3">
              <input
                className={inputCls}
                placeholder="what should they call you?"
                value={name}
                onChange={(e) => setName(e.target.value)}
              />
              <input
                className={`${inputCls} font-mono uppercase tracking-[0.3em] text-center`}
                placeholder="INVITE CODE"
                value={code}
                onChange={(e) => setCode(e.target.value)}
                required
                maxLength={12}
              />
              <button
                type="submit"
                disabled={busy}
                className="w-full rounded-2xl bg-terra py-3 text-sm font-medium text-paper transition-colors hover:bg-terra/90 disabled:opacity-60"
              >
                {busy ? "Knocking…" : "Join them"}
              </button>
            </form>
          )}
        </div>
      </div>
    </div>
  );
}
