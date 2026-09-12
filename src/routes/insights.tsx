import { createFileRoute, useNavigate, Link } from "@tanstack/react-router";
import { useEffect } from "react";
import { useQuery } from "@tanstack/react-query";
import { differenceInCalendarDays, format, parseISO, subDays } from "date-fns";
import { ArrowLeft } from "lucide-react";
import { supabase } from "@/integrations/supabase/client";
import { useSession } from "@/hooks/use-session";
import { fetchHome, todayUtc } from "@/lib/jiv";
import { JivLogo } from "@/components/jiv-logo";

export const Route = createFileRoute("/insights")({
  head: () => ({
    meta: [
      { title: "Insights · Jiv — Just Two of Us" },
      {
        name: "description",
        content: "A gentle look at the two of you: days together, moods over time and the quiet rhythm of your shared days.",
      },
      { property: "og:title", content: "Insights · Jiv — Just Two of Us" },
      {
        property: "og:description",
        content: "A gentle look at the two of you: days together, moods over time and the quiet rhythm of your shared days.",
      },
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary" },
    ],
  }),
  component: InsightsRoute,
});

const mono = "font-mono text-[10px] uppercase tracking-[0.22em] text-ink-soft";

function InsightsRoute() {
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
    <Insights
      pairId={data.pair.id}
      userId={userId!}
      togetherSince={data.pair.together_since}
      you={data.profile?.display_name ?? "You"}
      them={data.partner?.display_name ?? "Them"}
      partnerId={data.partner?.id ?? null}
    />
  );
}

type Counts = {
  memories: number;
  messages: number;
  goals: number;
  tasks: number;
  letters: number;
  fun: number;
};

type MoodRow = { user_id: string; day: string; mood: string };
type UsDateRow = { id: string; title: string; on_date: string; kind: string; recurring: boolean };
type Stamp = { created_at: string };

async function count(table: "memories" | "messages", pairId: string) {
  const { count: c, error } = await supabase
    .from(table)
    .select("id", { count: "exact", head: true })
    .eq("pair_id", pairId);
  if (error) throw error;
  return c ?? 0;
}

async function fetchInsights(pairId: string) {
  const since = subDays(new Date(), 89).toISOString().slice(0, 10);

  const [memories, messages, goals, tasks, letters, funAns, funCh, moods, dates, memStamps, msgStamps, planStamps, letterStamps] =
    await Promise.all([
      count("memories", pairId),
      count("messages", pairId),
      supabase.from("plan_goals").select("id", { count: "exact", head: true }).eq("pair_id", pairId).not("completed_at", "is", null),
      supabase.from("plan_tasks").select("id", { count: "exact", head: true }).eq("pair_id", pairId).not("completed_at", "is", null),
      supabase.from("love_letters").select("id", { count: "exact", head: true }).eq("pair_id", pairId).eq("status", "sent"),
      supabase.from("fun_answers").select("id", { count: "exact", head: true }).eq("pair_id", pairId),
      supabase.from("fun_challenges").select("id", { count: "exact", head: true }).eq("pair_id", pairId).not("completed_at", "is", null),
      supabase.from("moods").select("user_id, day, mood").eq("pair_id", pairId).gte("day", since).order("day"),
      supabase.from("us_dates").select("id, title, on_date, kind, recurring").eq("pair_id", pairId).order("on_date"),
      // timestamps only — never message or letter content
      supabase.from("memories").select("created_at").eq("pair_id", pairId).gte("created_at", since),
      supabase.from("messages").select("created_at").eq("pair_id", pairId).gte("created_at", since),
      supabase.from("plan_events").select("created_at").eq("pair_id", pairId).gte("created_at", since),
      supabase.from("love_letters").select("created_at").eq("pair_id", pairId).eq("status", "sent").gte("created_at", since),
    ]);

  const counts: Counts = {
    memories,
    messages,
    goals: goals.count ?? 0,
    tasks: tasks.count ?? 0,
    letters: letters.count ?? 0,
    fun: (funAns.count ?? 0) + (funCh.count ?? 0),
  };

  return {
    counts,
    moods: (moods.data ?? []) as MoodRow[],
    dates: (dates.data ?? []) as UsDateRow[],
    stamps: {
      memories: (memStamps.data ?? []) as Stamp[],
      messages: (msgStamps.data ?? []) as Stamp[],
      plans: (planStamps.data ?? []) as Stamp[],
      letters: (letterStamps.data ?? []) as Stamp[],
    },
  };
}

const MOOD_TONE: Record<string, string> = {
  calm: "bg-sage/60",
  busy: "bg-butter/60",
  grateful: "bg-rose/55",
  tired: "bg-cream",
};

function withinDays(iso: string, days: number) {
  return Date.parse(iso) >= Date.now() - days * 86400000;
}

function Insights({
  pairId,
  userId,
  partnerId,
  togetherSince,
  you,
  them,
}: {
  pairId: string;
  userId: string;
  partnerId: string | null;
  togetherSince: string | null;
  you: string;
  them: string;
}) {
  const { data, isLoading } = useQuery({
    queryKey: ["insights", pairId],
    queryFn: () => fetchInsights(pairId),
  });

  const daysTogether = togetherSince
    ? Math.max(0, differenceInCalendarDays(parseISO(todayUtc()), parseISO(togetherSince)) + 1)
    : null;

  const overview: Array<[string, string]> = [
    ["days together", daysTogether === null ? "—" : String(daysTogether)],
    ["memories", String(data?.counts.memories ?? 0)],
    ["messages", String(data?.counts.messages ?? 0)],
    ["goals done", String(data?.counts.goals ?? 0)],
    ["tasks done", String(data?.counts.tasks ?? 0)],
    ["letters", String(data?.counts.letters ?? 0)],
    ["fun moments", String(data?.counts.fun ?? 0)],
  ];

  const moodsFor = (id: string | null) => (id ? (data?.moods ?? []).filter((m) => m.user_id === id) : []);
  const commonMood = (rows: MoodRow[]) => {
    const tally = new Map<string, number>();
    rows.forEach((r) => tally.set(r.mood, (tally.get(r.mood) ?? 0) + 1));
    const best = [...tally.entries()].sort((a, b) => b[1] - a[1])[0];
    return best ? best[0] : null;
  };

  const last14 = Array.from({ length: 14 }, (_, i) => subDays(new Date(), 13 - i).toISOString().slice(0, 10));

  const activity = (rows: Stamp[]) => ({
    week: rows.filter((r) => withinDays(r.created_at, 7)).length,
    month: rows.filter((r) => withinDays(r.created_at, 30)).length,
  });

  const activityRows: Array<[string, { week: number; month: number }]> = [
    ["memories", activity(data?.stamps.memories ?? [])],
    ["messages", activity(data?.stamps.messages ?? [])],
    ["plans", activity(data?.stamps.plans ?? [])],
    ["letters", activity(data?.stamps.letters ?? [])],
  ];

  const milestones = (data?.dates ?? []).slice(0, 8);

  return (
    <div className="min-h-screen paper-grain bg-paper text-ink text-sm">
      <div className="mx-auto w-full max-w-3xl px-5 pb-16 pt-6">
        <header className="rise flex items-center justify-between">
          <Link to="/" className={`inline-flex items-center gap-1.5 ${mono}`}>
            <ArrowLeft className="size-3" /> home
          </Link>
          <p className="font-display text-2xl italic leading-none">Insights</p>
        </header>

        <p className="rise mt-3 text-[13px] leading-relaxed text-ink-soft [animation-delay:60ms]">
          A quiet look at the two of you — gathered from what you've already written together.
        </p>

        {/* Overview */}
        <section className="rise mt-6 [animation-delay:100ms]">
          <p className={mono}>the two of you</p>
          <div className="mt-3 grid grid-cols-2 gap-2.5">
            {overview.map(([label, value], i) => (
              <div
                key={label}
                className={`rounded-3xl px-4 py-3.5 ring-1 ring-cream/60 ${
                  i === 0 ? "col-span-2 bg-rose/35" : "bg-cream/60"
                }`}
              >
                <p className="font-display text-3xl leading-none">{isLoading ? "·" : value}</p>
                <p className={`mt-1.5 ${mono}`}>{label}</p>
              </div>
            ))}
          </div>
        </section>

        {/* Moods */}
        <section className="rise mt-8 [animation-delay:140ms]">
          <p className={mono}>moods, gently</p>
          {[
            { id: userId, name: you },
            { id: partnerId, name: them },
          ].map(({ id, name }) => {
            const rows = moodsFor(id);
            const byDay = new Map(rows.map((r) => [r.day, r.mood]));
            const common = commonMood(rows);
            return (
              <div key={name} className="mt-3 rounded-3xl bg-cream/60 px-4 py-4 ring-1 ring-cream/60">
                <div className="flex items-baseline justify-between">
                  <p className="font-display text-lg italic">{name}</p>
                  <p className={mono}>{common ? `mostly ${common}` : "nothing yet"}</p>
                </div>
                <div className="mt-3 flex gap-1">
                  {last14.map((d) => {
                    const mood = byDay.get(d);
                    return (
                      <span
                        key={d}
                        title={mood ? `${format(parseISO(d), "d MMM")} · ${mood}` : format(parseISO(d), "d MMM")}
                        className={`h-7 flex-1 rounded-lg ring-1 ring-cream/70 ${
                          mood ? (MOOD_TONE[mood] ?? "bg-cream") : "bg-paper"
                        }`}
                      />
                    );
                  })}
                </div>
                <div className="mt-2 flex justify-between">
                  <p className={mono}>14 days ago</p>
                  <p className={mono}>today</p>
                </div>
                <p className="mt-3 text-[12px] leading-relaxed text-ink-soft">
                  {rows.filter((r) => withinDays(`${r.day}T12:00:00Z`, 7)).length} noted this week ·{" "}
                  {rows.filter((r) => withinDays(`${r.day}T12:00:00Z`, 30)).length} this month
                </p>
              </div>
            );
          })}
        </section>

        {/* Activity */}
        <section className="rise mt-8 [animation-delay:180ms]">
          <p className={mono}>your rhythm</p>
          <div className="mt-3 rounded-3xl bg-cream/60 px-4 py-2 ring-1 ring-cream/60">
            {activityRows.map(([label, v]) => {
              const width = Math.min(100, v.month === 0 ? 0 : Math.round((v.week / Math.max(v.month, 1)) * 100));
              return (
                <div key={label} className="border-b border-cream/70 py-3 last:border-none">
                  <div className="flex items-baseline justify-between">
                    <p className="text-[13px]">{label}</p>
                    <p className={mono}>
                      {v.week} this week · {v.month} this month
                    </p>
                  </div>
                  <div className="mt-2 h-1.5 rounded-full bg-paper">
                    <div className="h-1.5 rounded-full bg-sage/70" style={{ width: `${width}%` }} />
                  </div>
                </div>
              );
            })}
          </div>
          <p className="mt-2 text-[12px] leading-relaxed text-ink-soft">
            Only counts — never what you wrote to each other.
          </p>
        </section>

        {/* Milestones */}
        <section className="rise mt-8 [animation-delay:220ms]">
          <div className="flex items-baseline justify-between">
            <p className={mono}>milestones</p>
            <Link to="/us" className={mono}>
              us →
            </Link>
          </div>
          <div className="mt-3 space-y-2">
            {togetherSince && (
              <div className="rounded-3xl bg-butter/40 px-4 py-3 ring-1 ring-cream/60">
                <p className="text-[13px]">Together since</p>
                <p className={`mt-1 ${mono}`}>{format(parseISO(togetherSince), "d MMMM yyyy")}</p>
              </div>
            )}
            {milestones.map((d) => (
              <div key={d.id} className="rounded-3xl bg-cream/60 px-4 py-3 ring-1 ring-cream/60">
                <p className="text-[13px]">{d.title}</p>
                <p className={`mt-1 ${mono}`}>
                  {format(parseISO(d.on_date), "d MMMM yyyy")} · {d.kind}
                  {d.recurring ? " · yearly" : ""}
                </p>
              </div>
            ))}
            {!togetherSince && milestones.length === 0 && (
              <p className="text-[13px] leading-relaxed text-ink-soft">
                Add dates in Us and they'll gather here.
              </p>
            )}
          </div>
        </section>
      </div>
    </div>
  );
}
