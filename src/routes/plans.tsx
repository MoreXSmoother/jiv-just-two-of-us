import { createFileRoute, useNavigate, Link } from "@tanstack/react-router";
import { useEffect, useState } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { format, parseISO } from "date-fns";
import { toast } from "sonner";
import { ArrowLeft, Check, Pencil, Plus, Trash2, X } from "lucide-react";
import { supabase } from "@/integrations/supabase/client";
import { useSession } from "@/hooks/use-session";
import { fetchHome, todayUtc } from "@/lib/jiv";
import { JivLogo } from "@/components/jiv-logo";

type PlanEvent = {
  id: string;
  pair_id: string;
  created_by: string;
  title: string;
  event_date: string;
  event_time: string | null;
  notes: string | null;
};

type PlanGoal = {
  id: string;
  pair_id: string;
  created_by: string;
  title: string;
  description: string | null;
  completed_at: string | null;
  completed_by: string | null;
};

type PlanTask = {
  id: string;
  pair_id: string;
  created_by: string;
  title: string;
  completed_at: string | null;
  completed_by: string | null;
  created_at: string;
};

const DATE_IDEAS = [
  "Cook one recipe neither of you has tried.",
  "Take a long walk with no destination.",
  "Picnic breakfast, even if it's on the floor.",
  "Watch the sunset somewhere new.",
  "Swap playlists and listen all the way through.",
  "Write each other a letter and read them aloud.",
];

export const Route = createFileRoute("/plans")({
  head: () => ({
    meta: [
      { title: "Plans · Jiv — Just Two of Us" },
      { name: "description", content: "A shared calendar, goals and little tasks for the two of you." },
      { property: "og:title", content: "Plans · Jiv — Just Two of Us" },
      { property: "og:description", content: "A shared calendar, goals and little tasks for the two of you." },
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary" },
    ],
  }),
  component: PlansRoute,
});

const mono = "font-mono text-[10px] uppercase tracking-[0.22em] text-ink-soft";
const softBtn =
  "rounded-2xl bg-cream/70 px-4 py-2.5 font-mono text-[10px] uppercase tracking-[0.18em] text-ink-soft ring-1 ring-cream/60 transition-colors hover:bg-cream disabled:opacity-45";
const field =
  "w-full rounded-2xl bg-cream/60 px-4 py-3 text-sm leading-relaxed text-ink ring-1 ring-cream/70 outline-none placeholder:text-ink-soft/70 focus:ring-terra/30";

function PlansRoute() {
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

  return <Plans pairId={data.pair.id} userId={userId!} />;
}

function Plans({ pairId, userId }: { pairId: string; userId: string }) {
  const qc = useQueryClient();
  const eventsKey = ["plan-events", pairId] as const;
  const goalsKey = ["plan-goals", pairId] as const;
  const tasksKey = ["plan-tasks", pairId] as const;

  const { data: events = [], isLoading } = useQuery({
    queryKey: eventsKey,
    queryFn: async () => {
      const { data, error } = await supabase
        .from("plan_events")
        .select("*")
        .eq("pair_id", pairId)
        .order("event_date", { ascending: true })
        .order("event_time", { ascending: true, nullsFirst: true });
      if (error) throw error;
      return data as PlanEvent[];
    },
  });

  const { data: goals = [] } = useQuery({
    queryKey: goalsKey,
    queryFn: async () => {
      const { data, error } = await supabase
        .from("plan_goals")
        .select("*")
        .eq("pair_id", pairId)
        .order("created_at", { ascending: false });
      if (error) throw error;
      return data as PlanGoal[];
    },
  });

  const { data: tasks = [] } = useQuery({
    queryKey: tasksKey,
    queryFn: async () => {
      const { data, error } = await supabase
        .from("plan_tasks")
        .select("*")
        .eq("pair_id", pairId)
        .order("created_at", { ascending: false });
      if (error) throw error;
      return data as PlanTask[];
    },
  });

  // Live sync between the two partners.
  useEffect(() => {
    const channel = supabase
      .channel(`plans:${pairId}`)
      .on("postgres_changes", { event: "*", schema: "public", table: "plan_events", filter: `pair_id=eq.${pairId}` }, () =>
        qc.invalidateQueries({ queryKey: eventsKey }),
      )
      .on("postgres_changes", { event: "*", schema: "public", table: "plan_goals", filter: `pair_id=eq.${pairId}` }, () =>
        qc.invalidateQueries({ queryKey: goalsKey }),
      )
      .on("postgres_changes", { event: "*", schema: "public", table: "plan_tasks", filter: `pair_id=eq.${pairId}` }, () =>
        qc.invalidateQueries({ queryKey: tasksKey }),
      )
      .subscribe();
    return () => {
      supabase.removeChannel(channel);
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [pairId, qc]);

  const fail = (e: Error) => toast.error(e.message);

  const saveEvent = useMutation({
    mutationFn: async (v: { id?: string | undefined; title: string; event_date: string; event_time: string | null; notes: string | null }) => {
      if (v.id) {
        const { error } = await supabase
          .from("plan_events")
          .update({ title: v.title, event_date: v.event_date, event_time: v.event_time, notes: v.notes })
          .eq("id", v.id);
        if (error) throw error;
      } else {
        const { error } = await supabase.from("plan_events").insert({
          pair_id: pairId,
          created_by: userId,
          title: v.title,
          event_date: v.event_date,
          event_time: v.event_time,
          notes: v.notes,
        });
        if (error) throw error;
      }
    },
    onSuccess: () => qc.invalidateQueries({ queryKey: eventsKey }),
    onError: fail,
  });

  const removeEvent = useMutation({
    mutationFn: async (id: string) => {
      const { error } = await supabase.from("plan_events").delete().eq("id", id);
      if (error) throw error;
    },
    onSuccess: () => qc.invalidateQueries({ queryKey: eventsKey }),
    onError: fail,
  });

  const addGoal = useMutation({
    mutationFn: async (v: { title: string; description: string | null }) => {
      const { error } = await supabase
        .from("plan_goals")
        .insert({ pair_id: pairId, created_by: userId, title: v.title, description: v.description });
      if (error) throw error;
    },
    onSuccess: () => qc.invalidateQueries({ queryKey: goalsKey }),
    onError: fail,
  });

  const toggleGoal = useMutation({
    mutationFn: async (g: PlanGoal) => {
      const { error } = await supabase
        .from("plan_goals")
        .update(
          g.completed_at
            ? { completed_at: null, completed_by: null }
            : { completed_at: new Date().toISOString(), completed_by: userId },
        )
        .eq("id", g.id);
      if (error) throw error;
    },
    onSuccess: () => qc.invalidateQueries({ queryKey: goalsKey }),
    onError: fail,
  });

  const removeGoal = useMutation({
    mutationFn: async (id: string) => {
      const { error } = await supabase.from("plan_goals").delete().eq("id", id);
      if (error) throw error;
    },
    onSuccess: () => qc.invalidateQueries({ queryKey: goalsKey }),
    onError: fail,
  });

  const addTask = useMutation({
    mutationFn: async (title: string) => {
      const { error } = await supabase.from("plan_tasks").insert({ pair_id: pairId, created_by: userId, title });
      if (error) throw error;
    },
    onSuccess: () => qc.invalidateQueries({ queryKey: tasksKey }),
    onError: fail,
  });

  const toggleTask = useMutation({
    mutationFn: async (t: PlanTask) => {
      const { error } = await supabase
        .from("plan_tasks")
        .update(
          t.completed_at
            ? { completed_at: null, completed_by: null }
            : { completed_at: new Date().toISOString(), completed_by: userId },
        )
        .eq("id", t.id);
      if (error) throw error;
    },
    onSuccess: () => qc.invalidateQueries({ queryKey: tasksKey }),
    onError: fail,
  });

  const removeTask = useMutation({
    mutationFn: async (id: string) => {
      const { error } = await supabase.from("plan_tasks").delete().eq("id", id);
      if (error) throw error;
    },
    onSuccess: () => qc.invalidateQueries({ queryKey: tasksKey }),
    onError: fail,
  });

  const [eventForm, setEventForm] = useState<null | { id?: string | undefined; title: string; date: string; time: string; notes: string }>(null);
  const [goalForm, setGoalForm] = useState<null | { title: string; description: string }>(null);
  const [taskTitle, setTaskTitle] = useState("");

  const today = todayUtc();
  const upcoming = events.filter((e) => e.event_date >= today);
  const past = events.filter((e) => e.event_date < today).reverse();
  const openTasks = tasks.filter((t) => !t.completed_at);
  const doneTasks = tasks.filter((t) => t.completed_at);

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
            <p className="font-display text-xl italic leading-none">Plans</p>
            <p className={`mt-1.5 ${mono}`}>{format(new Date(), "EEEE, MMMM d")}</p>
          </div>
        </header>

        {isLoading ? (
          <p className="mt-12 text-center font-display text-lg italic text-ink-soft">Gathering your plans…</p>
        ) : (
          <div className="space-y-5 px-4">
            {/* Shared calendar */}
            <section className="rise card-tint rounded-[28px] bg-rose/35 p-6">
              <div className="flex items-baseline justify-between">
                <p className={mono}>shared calendar</p>
                <button
                  onClick={() => setEventForm({ title: "", date: today, time: "", notes: "" })}
                  className="flex items-center gap-1 font-mono text-[10px] uppercase tracking-[0.18em] text-ink-soft transition-colors hover:text-terra"
                >
                  <Plus className="size-3" /> add
                </button>
              </div>

              {eventForm && (
                <form
                  onSubmit={(e) => {
                    e.preventDefault();
                    if (!eventForm.title.trim()) return;
                    saveEvent.mutate(
                      {
                        id: eventForm.id,
                        title: eventForm.title.trim(),
                        event_date: eventForm.date,
                        event_time: eventForm.time ? eventForm.time : null,
                        notes: eventForm.notes.trim() ? eventForm.notes.trim() : null,
                      },
                      { onSuccess: () => setEventForm(null) },
                    );
                  }}
                  className="mt-4 space-y-2.5 rounded-3xl bg-cream/40 p-4 ring-1 ring-cream/60"
                >
                  <input
                    autoFocus
                    className={field}
                    placeholder="What are we doing?"
                    value={eventForm.title}
                    onChange={(e) => setEventForm({ ...eventForm, title: e.target.value })}
                  />
                  <div className="flex gap-2">
                    <input
                      type="date"
                      className={field}
                      value={eventForm.date}
                      onChange={(e) => setEventForm({ ...eventForm, date: e.target.value })}
                    />
                    <input
                      type="time"
                      className={field}
                      value={eventForm.time}
                      onChange={(e) => setEventForm({ ...eventForm, time: e.target.value })}
                    />
                  </div>
                  <textarea
                    rows={2}
                    className={field}
                    placeholder="A note, if you like"
                    value={eventForm.notes}
                    onChange={(e) => setEventForm({ ...eventForm, notes: e.target.value })}
                  />
                  <div className="flex gap-2">
                    <button type="submit" disabled={saveEvent.isPending} className={softBtn}>
                      {saveEvent.isPending ? "saving…" : "save"}
                    </button>
                    <button type="button" onClick={() => setEventForm(null)} className={softBtn}>
                      cancel
                    </button>
                  </div>
                </form>
              )}

              {events.length === 0 && !eventForm ? (
                <p className="mt-3 font-display text-lg italic text-ink-soft">Nothing on the calendar yet.</p>
              ) : (
                <div className="mt-4 space-y-2.5">
                  {[...upcoming, ...past].map((e) => (
                    <div key={e.id} className="rounded-2xl bg-cream/55 px-4 py-3 ring-1 ring-cream/60">
                      <div className="flex items-start justify-between gap-3">
                        <div>
                          <p className={mono}>
                            {format(parseISO(e.event_date), "EEE, MMM d")}
                            {e.event_time ? ` · ${e.event_time.slice(0, 5)}` : ""}
                          </p>
                          <p className="mt-1.5 font-display text-lg italic leading-snug">{e.title}</p>
                          {e.notes && <p className="mt-1 leading-relaxed text-ink-soft">{e.notes}</p>}
                        </div>
                        <div className="flex shrink-0 gap-2 pt-1">
                          <button
                            aria-label="Edit event"
                            onClick={() =>
                              setEventForm({
                                id: e.id,
                                title: e.title,
                                date: e.event_date,
                                time: e.event_time ? e.event_time.slice(0, 5) : "",
                                notes: e.notes ?? "",
                              })
                            }
                            className="text-ink-soft transition-colors hover:text-terra"
                          >
                            <Pencil className="size-3.5" />
                          </button>
                          <button
                            aria-label="Delete event"
                            onClick={() => removeEvent.mutate(e.id)}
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

            {/* Couple goals */}
            <section className="rise card-tint rounded-[28px] bg-sage/35 p-6 [animation-delay:80ms]">
              <div className="flex items-baseline justify-between">
                <p className={mono}>couple goals</p>
                <button
                  onClick={() => setGoalForm({ title: "", description: "" })}
                  className="flex items-center gap-1 font-mono text-[10px] uppercase tracking-[0.18em] text-ink-soft transition-colors hover:text-terra"
                >
                  <Plus className="size-3" /> add
                </button>
              </div>

              {goalForm && (
                <form
                  onSubmit={(e) => {
                    e.preventDefault();
                    if (!goalForm.title.trim()) return;
                    addGoal.mutate(
                      { title: goalForm.title.trim(), description: goalForm.description.trim() || null },
                      { onSuccess: () => setGoalForm(null) },
                    );
                  }}
                  className="mt-4 space-y-2.5 rounded-3xl bg-cream/40 p-4 ring-1 ring-cream/60"
                >
                  <input
                    autoFocus
                    className={field}
                    placeholder="Something we want to do together"
                    value={goalForm.title}
                    onChange={(e) => setGoalForm({ ...goalForm, title: e.target.value })}
                  />
                  <textarea
                    rows={2}
                    className={field}
                    placeholder="A little more about it (optional)"
                    value={goalForm.description}
                    onChange={(e) => setGoalForm({ ...goalForm, description: e.target.value })}
                  />
                  <div className="flex gap-2">
                    <button type="submit" disabled={addGoal.isPending} className={softBtn}>
                      {addGoal.isPending ? "saving…" : "save"}
                    </button>
                    <button type="button" onClick={() => setGoalForm(null)} className={softBtn}>
                      cancel
                    </button>
                  </div>
                </form>
              )}

              {goals.length === 0 && !goalForm ? (
                <p className="mt-3 font-display text-lg italic text-ink-soft">No goals written down yet.</p>
              ) : (
                <div className="mt-4 space-y-2.5">
                  {goals.map((g) => (
                    <div key={g.id} className="rounded-2xl bg-cream/55 px-4 py-3 ring-1 ring-cream/60">
                      <div className="flex items-start justify-between gap-3">
                        <button
                          onClick={() => toggleGoal.mutate(g)}
                          className="flex items-start gap-3 text-left"
                          aria-label="Toggle goal"
                        >
                          <span
                            className={`mt-1 flex size-4 shrink-0 items-center justify-center rounded-full ring-1 ${
                              g.completed_at ? "bg-terra/20 ring-terra/40" : "ring-ink-soft/30"
                            }`}
                          >
                            {g.completed_at && <Check className="size-2.5 text-terra" />}
                          </span>
                          <span>
                            <span
                              className={`font-display text-lg italic leading-snug ${
                                g.completed_at ? "text-ink-soft line-through" : ""
                              }`}
                            >
                              {g.title}
                            </span>
                            {g.description && <span className="mt-1 block leading-relaxed text-ink-soft">{g.description}</span>}
                          </span>
                        </button>
                        <button
                          aria-label="Delete goal"
                          onClick={() => removeGoal.mutate(g.id)}
                          className="shrink-0 pt-1 text-ink-soft transition-colors hover:text-terra"
                        >
                          <X className="size-3.5" />
                        </button>
                      </div>
                    </div>
                  ))}
                </div>
              )}
            </section>

            {/* Shared tasks */}
            <section className="rise card-tint rounded-[28px] bg-butter/45 p-6 [animation-delay:160ms]">
              <p className={mono}>shared tasks</p>
              <form
                onSubmit={(e) => {
                  e.preventDefault();
                  if (!taskTitle.trim()) return;
                  addTask.mutate(taskTitle.trim(), { onSuccess: () => setTaskTitle("") });
                }}
                className="mt-4 flex gap-2"
              >
                <input
                  className={field}
                  placeholder="Add something to do"
                  value={taskTitle}
                  onChange={(e) => setTaskTitle(e.target.value)}
                />
                <button type="submit" disabled={addTask.isPending || !taskTitle.trim()} className={softBtn}>
                  {addTask.isPending ? "…" : "add"}
                </button>
              </form>

              {tasks.length === 0 ? (
                <p className="mt-4 font-display text-lg italic text-ink-soft">Nothing on the list right now.</p>
              ) : (
                <div className="mt-4 space-y-2">
                  {[...openTasks, ...doneTasks].map((t) => (
                    <div key={t.id} className="flex items-center justify-between gap-3 rounded-2xl bg-cream/55 px-4 py-2.5 ring-1 ring-cream/60">
                      <button onClick={() => toggleTask.mutate(t)} className="flex items-center gap-3 text-left" aria-label="Toggle task">
                        <span
                          className={`flex size-4 shrink-0 items-center justify-center rounded-full ring-1 ${
                            t.completed_at ? "bg-terra/20 ring-terra/40" : "ring-ink-soft/30"
                          }`}
                        >
                          {t.completed_at && <Check className="size-2.5 text-terra" />}
                        </span>
                        <span className={`leading-relaxed ${t.completed_at ? "text-ink-soft line-through" : ""}`}>{t.title}</span>
                      </button>
                      <button
                        aria-label="Delete task"
                        onClick={() => removeTask.mutate(t.id)}
                        className="shrink-0 text-ink-soft transition-colors hover:text-terra"
                      >
                        <X className="size-3.5" />
                      </button>
                    </div>
                  ))}
                </div>
              )}
            </section>

            {/* Date ideas */}
            <section className="rise card-tint rounded-[28px] bg-rose/25 p-6 [animation-delay:240ms]">
              <p className={mono}>date ideas</p>
              <ul className="mt-3 space-y-2">
                {DATE_IDEAS.map((idea) => (
                  <li key={idea} className="flex items-start justify-between gap-3 leading-relaxed">
                    <span className="font-display text-lg italic">{idea}</span>
                    <button
                      onClick={() => setEventForm({ title: idea, date: today, time: "", notes: "" })}
                      className="shrink-0 pt-1 font-mono text-[9px] uppercase tracking-[0.18em] text-ink-soft transition-colors hover:text-terra"
                    >
                      plan it
                    </button>
                  </li>
                ))}
              </ul>
            </section>
          </div>
        )}
      </div>
    </div>
  );
}
