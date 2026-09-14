import { createFileRoute, Link, useNavigate } from "@tanstack/react-router";
import { useEffect, useState } from "react";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { ArrowLeft, Check } from "lucide-react";
import { toast } from "sonner";
import { JivDoll } from "@/components/jiv-doll";
import { JivLogo } from "@/components/jiv-logo";
import { useSession } from "@/hooks/use-session";
import { supabase } from "@/integrations/supabase/client";
import { JIV_DOLLS } from "@/lib/jiv-dolls";

export const Route = createFileRoute("/jivlings")({
  head: () => ({ meta: [{ title: "Jivlings — Jiv" }] }),
  component: JivlingsPage,
});

const mono = "font-mono text-[10px] uppercase tracking-[0.22em] text-ink-soft";

function JivlingsPage() {
  const session = useSession();
  const userId = session?.user.id;
  const navigate = useNavigate();
  const qc = useQueryClient();
  const [saving, setSaving] = useState<number | null>(null);

  useEffect(() => {
    if (session === null) navigate({ to: "/auth" });
  }, [session, navigate]);

  const { data: profile, isLoading } = useQuery({
    queryKey: ["profile", userId],
    enabled: !!userId,
    queryFn: async () => {
      const { data, error } = await supabase
        .from("profiles")
        .select("id, pair_id, gender, doll_id")
        .eq("id", userId!)
        .single();
      if (error) throw error;
      return data;
    },
  });

  const choose = async (dollId: number) => {
    if (!profile || profile.doll_id === dollId) return;
    setSaving(dollId);
    const { error } = await supabase.from("profiles").update({ doll_id: dollId }).eq("id", userId!);
    setSaving(null);
    if (error) {
      toast.error(error.message);
      return;
    }
    qc.setQueryData(["profile", userId], { ...profile, doll_id: dollId });
    qc.invalidateQueries({ queryKey: ["home", userId] });
    if (profile.pair_id) {
      const { data: auth } = await supabase.auth.getSession();
      if (auth.session?.access_token) await supabase.realtime.setAuth(auth.session.access_token);
      const channel = supabase.channel(`chat:${profile.pair_id}`, { config: { private: true } });
      channel.subscribe(async (status) => {
        if (status !== "SUBSCRIBED") return;
        await channel.send({
          type: "broadcast",
          event: "doll_changed",
          payload: { userId, dollId, gender: profile.gender },
        });
        await supabase.removeChannel(channel);
      });
    }
    toast.success("Your Jivling is ready ♡");
  };

  if (session === undefined || isLoading || !profile) {
    return (
      <div className="flex min-h-screen items-center justify-center bg-paper">
        <JivLogo className="h-24 w-24 opacity-50" />
      </div>
    );
  }

  return (
    <div className="min-h-screen paper-grain bg-paper px-4 pb-16 pt-6 text-ink">
      <div className="mx-auto w-full max-w-4xl">
        <header className="flex items-center justify-between gap-4">
          <Link
            to="/profile"
            className="inline-flex items-center gap-1.5 rounded-full bg-cream/65 px-3 py-2 font-mono text-[10px] uppercase tracking-[.18em] text-ink-soft ring-1 ring-line"
          >
            <ArrowLeft className="size-3" /> profile
          </Link>
          <span className={mono}>your living companion</span>
        </header>

        <div className="mt-7 text-center">
          <p className={mono}>meet the jivlings</p>
          <h1 className="mt-2 font-display text-4xl italic">Pick the one that feels like you.</h1>
          <p className="mx-auto mt-2 max-w-xl text-sm leading-relaxed text-ink-soft">
            Your Jivling appears beside your name for your person and reacts to online, typing,
            message and seen moments.
          </p>
        </div>

        <div className="mt-7 grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-5">
          {JIV_DOLLS.map((doll) => {
            const selected = profile.doll_id === doll.id;
            return (
              <button
                key={doll.id}
                type="button"
                disabled={saving !== null}
                onClick={() => void choose(doll.id)}
                className={`group relative flex min-h-[190px] flex-col items-center justify-end rounded-[28px] p-4 transition-all ${selected ? "bg-cream ring-2 ring-terra shadow-sm" : "bg-paper/70 ring-1 ring-line hover:-translate-y-1 hover:bg-cream/80"}`}
              >
                {selected && (
                  <span className="absolute right-3 top-3 grid size-6 place-items-center rounded-full bg-terra text-paper">
                    <Check className="size-3.5" />
                  </span>
                )}
                <JivDoll
                  id={doll.id}
                  gender={doll.gender}
                  state={selected ? "online" : "sleeping"}
                  size="lg"
                  className="transition-transform group-hover:scale-105"
                />
                <span className="mt-2 font-display text-xl italic">{doll.name}</span>
                <span className="mt-0.5 font-mono text-[9px] uppercase tracking-[.17em] text-ink-soft">
                  {doll.vibe}
                </span>
              </button>
            );
          })}
        </div>
      </div>
    </div>
  );
}
