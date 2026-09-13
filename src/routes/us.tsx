import { createFileRoute, useNavigate, Link } from "@tanstack/react-router";
import { useEffect, useState } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { differenceInCalendarDays, format, parseISO } from "date-fns";
import { toast } from "sonner";
import { ArrowLeft, Pencil, Plus, Trash2 } from "lucide-react";
import { supabase } from "@/integrations/supabase/client";
import { useSession } from "@/hooks/use-session";
import { fetchHome, todayUtc } from "@/lib/jiv";
import { JivLogo } from "@/components/jiv-logo";

type UsDate = {
  id: string;
  pair_id: string;
  created_by: string;
  title: string;
  on_date: string;
  kind: "date" | "birthday" | "milestone";
  recurring: boolean;
  note: string | null;
};

export const Route = createFileRoute("/us")({
  head: () => ({
    meta: [
      { title: "Us · Jiv — Just Two of Us" },
      { name: "description", content: "Days together, birthdays, anniversaries and the milestones of the two of you." },
      { property: "og:title", content: "Us · Jiv — Just Two of Us" },
      { property: "og:description", content: "Days together, birthdays, anniversaries and the milestones of the two of you." },
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary" },
    ],
  }),
  component: UsRoute,
});

const mono = "font-mono text-[10px] uppercase tracking-[0.22em] text-ink-soft";
const softBtn =
  "rounded-2xl bg-cream/70 px-4 py-2.5 font-mono text-[10px] uppercase tracking-[0.18em] text-ink-soft ring-1 ring-cream/60 transition-colors hover:bg-cream disabled:opacity-45";
const field =
  "w-full rounded-2xl bg-cream/60 px-4 py-3 text-sm leading-relaxed text-ink ring-1 ring-cream/70 outline-none placeholder:text-ink-soft/70 focus:ring-terra/30";

function UsRoute() {
  const navigate = useNavigate();
  const session = useSession();
  const userId = session?.user.id;

  useEffect(() => {
    if (session === null) navigate({ to: "/auth" });
  }, [session, navigate]);

  const { data, isFetching } = useQuery({
    queryKey: ["home", userId],
    queryFn: () => fetchHome(userId!),
    enabled: !!userId,
  });

  useEffect(() => {
    if (data && !data.pair && !isFetching) navigate({ to: "/onboarding" });
  }, [data, isFetching, navigate]);

  if (session === undefined || !data?.pair) {
    return (
      <div className="flex min-h-screen items-center justify-center bg-paper">
        <JivLogo className="h-24 w-24 object-contain opacity-50" />
      </div>
    );
  }

  return (
    <Us
      pairId={data.pair.id}
      userId={userId!}
      togetherSince={data.pair.together_since}
      you={data.profile?.display_name ?? "You"}
      them={data.partner?.display_name ?? null}
    />
  );
}

/** Next occurrence of a date: the date itself if it doesn't repeat, else this or next year. */
function nextOccurrence(onDate: string, recurring: boolean, today: Date): Date {
  const d = parseISO(onDate);
  if (!recurring) return d;
  const candidate = new Date(Date.UTC(today.getUTCFullYear(), d.getUTCMonth(), d.getUTCDate()));
  if (differenceInCalendarDays(candidate, today) < 0) {
    return new Date(Date.UTC(today.getUTCFullYear() + 1, d.getUTCMonth(), d.getUTCDate()));
  }
  return candidate;
}

function Us({
  pairId,
  userId,
  togetherSince,
  you,
  them,
}: {
  pairId: string;
  userId: string;
  togetherSince: string | null;
  you: string;
  them: string | null;
}) {
  const qc = useQueryClient();
  const datesKey = ["us-dates", pairId] as const;
  const today = new Date();
  const todayIso = todayUtc();
  const todayUtcDate = parseISO(todayIso);

  const { data: dates = [], isLoading } = useQuery({
    queryKey: datesKey,
    queryFn: async () => {
      const { data, error } = await supabase
        .from("us_dates")
        .select("*")
        .eq("pair_id", pairId)
        .order("on_date", { ascending: true });
      if (error) throw error;
      return data as UsDate[];
    },
  });

  // Live sync between the two partners.
  useEffect(() => {
    const channel = supabase
      .channel(`us:${pairId}`)
      .on("postgres_changes", { event: "*", schema: "public", table: "us_dates", filter: `pair_id=eq.${pairId}` }, () =>
        qc.invalidateQueries({ queryKey: datesKey }),
      )
      .on("postgres_changes", { event: "*", schema: "public", table: "pairs", filter: `id=eq.${pairId}` }, () =>
        qc.invalidateQueries({ queryKey: ["home"] }),
      )
      .subscribe();
    return () => {
      supabase.removeChannel(channel);
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [pairId, qc]);

  const fail = (e: Error) => toast.error(e.message);

  const saveSince = useMutation({
    mutationFn: async (value: string) => {
      const { error } = await supabase.from("pairs").update({ together_since: value }).eq("id", pairId);
      if (error) throw error;
    },
    onSuccess: () => qc.invalidateQueries({ queryKey: ["home"] }),
    onError: fail,
  });

  const saveDate = useMutation({
    mutationFn: async (v: {
      id?: string | undefined;
      title: string;
      on_date: string;
      kind: UsDate["kind"];
      recurring: boolean;
      note: string | null;
    }) => {
      if (v.id) {
        const { error } = await supabase
          .from("us_dates")
          .update({ title: v.title, on_date: v.on_date, kind: v.kind, recurring: v.recurring, note: v.note })
          .eq("id", v.id);
        if (error) throw error;
      } else {
        const { error } = await supabase.from("us_dates").insert({
          pair_id: pairId,
          created_by: userId,
          title: v.title,
          on_date: v.on_date,
          kind: v.kind,
          recurring: v.recurring,
          note: v.note,
        });
        if (error) throw error;
      }
    },
    onSuccess: () => qc.invalidateQueries({ queryKey: datesKey }),
    onError: fail,
  });

  const removeDate = useMutation({
    mutationFn: async (id: string) => {
      const { error } = await supabase.from("us_dates").delete().eq("id", id);
      if (error) throw error;
    },
    onSuccess: () => qc.invalidateQueries({ queryKey: datesKey }),
    onError: fail,
  });

  const [form, setForm] = useState<null | {
    id?: string | undefined;
    title: string;
    on_date: string;
    kind: UsDate["kind"];
    recurring: boolean;
    note: string;
  }>(null);
  const [sinceDraft, setSinceDraft] = useState<string | null>(null);

  const days = togetherSince ? differenceInCalendarDays(todayUtcDate, parseISO(togetherSince)) : null;

  const upcoming = dates
    .filter((d) => d.kind !== "milestone")
    .map((d) => ({ d, when: nextOccurrence(d.on_date, d.recurring, todayUtcDate) }))
    .filter((x) => differenceInCalendarDays(x.when, todayUtcDate) >= 0)
    .sort((a, b) => a.when.getTime() - b.when.getTime());

  const milestones = dates
    .filter((d) => d.kind === "milestone")
    .sort((a, b) => (a.on_date < b.on_date ? 1 : -1));

  const startForm = (kind: UsDate["kind"], preset?: Partial<UsDate>) =>
    setForm({
      id: preset?.id,
      title: preset?.title ?? "",
      on_date: preset?.on_date ?? todayIso,
      kind: preset?.kind ?? kind,
      recurring: preset?.recurring ?? kind !== "milestone",
      note: preset?.note ?? "",
    });

  return (
    <div className="min-h-screen paper-grain bg-paper text-ink text-sm">
      <div className="mx-auto w-full max-w-3xl pb-14">
        <header className="flex items-center justify-between px-5 pb-4 pt-6">
          <Link
            to="/"
            className="flex items-center gap-1 font-mono text-[10px] uppercase tracking-[0.15em] text-ink-soft transition-colors hover:text-terra"
          >
            <ArrowLeft className="size-3" /> home
          </Link>
          <div className="text-right">
            <p className="font-display text-xl italic leading-none">Us</p>
            <p className={`mt-1.5 ${mono}`}>{format(today, "EEEE, MMMM d")}</p>
          </div>
        </header>

        {isLoading ? (
          <p className="mt-12 text-center font-display text-lg italic text-ink-soft">Turning the pages…</p>
        ) : (
          <div className="space-y-5 px-4">
            {/* Together counter */}
            <section className="rise card-tint rounded-[28px] bg-rose/35 p-7 text-center">
              <p className={mono}>the two of us</p>
              <p className="mt-3 font-display text-3xl italic leading-tight">
                {you} &amp; {them ?? "…"}
              </p>
              {days !== null ? (
                <>
                  <p className="mt-5 font-display text-5xl italic leading-none text-terra">{days}</p>
                  <p className={`mt-2 ${mono}`}>days together</p>
                  <p className="mt-3 leading-relaxed text-ink-soft">
                    since {format(parseISO(togetherSince!), "d MMMM yyyy")}
                  </p>
                </>
              ) : (
                <p className="mt-4 font-display text-lg italic text-ink-soft">
                  Add the day it all started to begin counting.
                </p>
              )}

              {sinceDraft === null ? (
                <button onClick={() => setSinceDraft(togetherSince ?? todayIso)} className={`mt-5 ${softBtn}`}>
                  {togetherSince ? "change the date" : "set our date"}
                </button>
              ) : (
                <form
                  onSubmit={(e) => {
                    e.preventDefault();
                    saveSince.mutate(sinceDraft, { onSuccess: () => setSinceDraft(null) });
                  }}
                  className="mt-5 space-y-2.5"
                >
                  <input type="date" className={field} value={sinceDraft} onChange={(e) => setSinceDraft(e.target.value)} />
                  <div className="flex justify-center gap-2">
                    <button type="submit" disabled={saveSince.isPending} className={softBtn}>
                      {saveSince.isPending ? "saving…" : "save"}
                    </button>
                    <button type="button" onClick={() => setSinceDraft(null)} className={softBtn}>
                      cancel
                    </button>
                  </div>
                </form>
              )}
            </section>

            {/* Add / edit form */}
            {form && (
              <form
                onSubmit={(e) => {
                  e.preventDefault();
                  if (!form.title.trim()) return;
                  saveDate.mutate(
                    {
                      id: form.id,
                      title: form.title.trim(),
                      on_date: form.on_date,
                      kind: form.kind,
                      recurring: form.kind === "milestone" ? false : form.recurring,
                      note: form.note.trim() ? form.note.trim() : null,
                    },
                    { onSuccess: () => setForm(null) },
                  );
                }}
                className="rise card-tint space-y-2.5 rounded-[28px] bg-cream/55 p-6"
              >
                <p className={mono}>{form.id ? "edit this date" : form.kind === "milestone" ? "new milestone" : "new important date"}</p>
                <input
                  autoFocus
                  className={field}
                  placeholder={form.kind === "birthday" ? "Whose birthday?" : "What are we remembering?"}
                  value={form.title}
                  onChange={(e) => setForm({ ...form, title: e.target.value })}
                />
                <input type="date" className={field} value={form.on_date} onChange={(e) => setForm({ ...form, on_date: e.target.value })} />
                <textarea
                  rows={2}
                  className={field}
                  placeholder="A note, if you like"
                  value={form.note}
                  onChange={(e) => setForm({ ...form, note: e.target.value })}
                />
                {form.kind !== "milestone" && (
                  <label className="flex items-center gap-2 px-1 font-mono text-[10px] uppercase tracking-[0.18em] text-ink-soft">
                    <input
                      type="checkbox"
                      className="size-3.5 accent-terra"
                      checked={form.recurring}
                      onChange={(e) => setForm({ ...form, recurring: e.target.checked })}
                    />
                    comes back every year
                  </label>
                )}
                <div className="flex gap-2">
                  <button type="submit" disabled={saveDate.isPending} className={softBtn}>
                    {saveDate.isPending ? "saving…" : "save"}
                  </button>
                  <button type="button" onClick={() => setForm(null)} className={softBtn}>
                    cancel
                  </button>
                </div>
              </form>
            )}

            {/* Important dates */}
            <section className="rise card-tint rounded-[28px] bg-sage/35 p-6 [animation-delay:80ms]">
              <div className="flex items-baseline justify-between">
                <p className={mono}>important dates</p>
                <div className="flex gap-3">
                  <button
                    onClick={() => startForm("birthday")}
                    className="flex items-center gap-1 font-mono text-[10px] uppercase tracking-[0.18em] text-ink-soft transition-colors hover:text-terra"
                  >
                    <Plus className="size-3" /> birthday
                  </button>
                  <button
                    onClick={() => startForm("date")}
                    className="flex items-center gap-1 font-mono text-[10px] uppercase tracking-[0.18em] text-ink-soft transition-colors hover:text-terra"
                  >
                    <Plus className="size-3" /> date
                  </button>
                </div>
              </div>

              {upcoming.length === 0 ? (
                <p className="mt-3 font-display text-lg italic text-ink-soft">
                  No dates to look forward to yet — add a birthday or an anniversary.
                </p>
              ) : (
                <div className="mt-4 space-y-2.5">
                  {upcoming.map(({ d, when }) => {
                    const away = differenceInCalendarDays(when, todayUtcDate);
                    return (
                      <div key={d.id} className="rounded-2xl bg-cream/55 px-4 py-3 ring-1 ring-cream/60">
                        <div className="flex items-start justify-between gap-3">
                          <div>
                            <p className={mono}>
                              {format(when, "EEE, d MMMM")} ·{" "}
                              {away === 0 ? "today" : away === 1 ? "tomorrow" : `in ${away} days`}
                            </p>
                            <p className="mt-1.5 font-display text-lg italic leading-snug">{d.title}</p>
                            {d.note && <p className="mt-1 leading-relaxed text-ink-soft">{d.note}</p>}
                          </div>
                          <div className="flex shrink-0 gap-2 pt-1">
                            <button
                              aria-label="Edit date"
                              onClick={() => startForm(d.kind, d)}
                              className="text-ink-soft transition-colors hover:text-terra"
                            >
                              <Pencil className="size-3.5" />
                            </button>
                            <button
                              aria-label="Delete date"
                              onClick={() => removeDate.mutate(d.id)}
                              className="text-ink-soft transition-colors hover:text-terra"
                            >
                              <Trash2 className="size-3.5" />
                            </button>
                          </div>
                        </div>
                      </div>
                    );
                  })}
                </div>
              )}
            </section>

            {/* Milestones */}
            <section className="rise card-tint rounded-[28px] bg-butter/45 p-6 [animation-delay:160ms]">
              <div className="flex items-baseline justify-between">
                <p className={mono}>our milestones</p>
                <button
                  onClick={() => startForm("milestone")}
                  className="flex items-center gap-1 font-mono text-[10px] uppercase tracking-[0.18em] text-ink-soft transition-colors hover:text-terra"
                >
                  <Plus className="size-3" /> add
                </button>
              </div>

              {milestones.length === 0 ? (
                <p className="mt-3 font-display text-lg italic text-ink-soft">
                  The first hello, the first trip — write them down here.
                </p>
              ) : (
                <div className="mt-4 space-y-3 border-l border-cream/70 pl-4">
                  {milestones.map((m) => (
                    <div key={m.id} className="relative">
                      <span className="absolute -left-[21px] top-2 size-1.5 rounded-full bg-terra/50" />
                      <div className="flex items-start justify-between gap-3">
                        <div>
                          <p className={mono}>{format(parseISO(m.on_date), "d MMMM yyyy")}</p>
                          <p className="mt-1 font-display text-lg italic leading-snug">{m.title}</p>
                          {m.note && <p className="mt-1 leading-relaxed text-ink-soft">{m.note}</p>}
                        </div>
                        <div className="flex shrink-0 gap-2 pt-1">
                          <button
                            aria-label="Edit milestone"
                            onClick={() => startForm("milestone", m)}
                            className="text-ink-soft transition-colors hover:text-terra"
                          >
                            <Pencil className="size-3.5" />
                          </button>
                          <button
                            aria-label="Delete milestone"
                            onClick={() => removeDate.mutate(m.id)}
                            className="text-ink-soft transition-colors hover:text-terra"
                          >
                            <Trash2 className="size-3.5" />
                          </button>
                        </div>
                      </div>
                    </div>
                  ))}
                </div>
              )}
            </section>
          </div>
        )}
      </div>
    </div>
  );
}
