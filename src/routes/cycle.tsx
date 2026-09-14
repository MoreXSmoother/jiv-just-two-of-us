import { createFileRoute, useNavigate, Link } from "@tanstack/react-router";
import { useEffect, useState } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { addDays, differenceInCalendarDays, format, parseISO } from "date-fns";
import { toast } from "sonner";
import { ArrowLeft, Pencil, Plus, Trash2 } from "lucide-react";
import { supabase } from "@/integrations/supabase/client";
import { useSession } from "@/hooks/use-session";
import { todayUtc } from "@/lib/jiv";
import { Dialog, DialogContent, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { JivLogo } from "@/components/jiv-logo";

export const Route = createFileRoute("/cycle")({
  head: () => ({
    meta: [
      { title: "Cycle — Jiv" },
      {
        name: "description",
        content:
          "A quiet, private place to note your cycle, symptoms and an estimated next period — shared only if you choose.",
      },
      { property: "og:title", content: "Cycle — Jiv" },
      {
        property: "og:description",
        content: "A quiet, private place to note your cycle and an estimated next period.",
      },
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary" },
    ],
  }),
  component: CyclePage,
});

const mono = "font-mono text-[10px] uppercase tracking-[0.22em] text-ink-soft";
const inputCls =
  "w-full rounded-2xl bg-paper/70 px-4 py-2.5 text-sm text-ink ring-1 ring-line focus:outline-none focus:ring-terra";

const SYMPTOMS = ["cramps", "headache", "bloating", "fatigue", "mood changes"] as const;

const MIN_CYCLE_LENGTH = 15;
const MAX_CYCLE_LENGTH = 60;
const MIN_PERIOD_LENGTH = 1;
const MAX_PERIOD_LENGTH = 15;
const MAX_PERIOD_SPAN = 31;
const MAX_NOTE_LENGTH = 500;

function validateCycleDates(start: string, end: string) {
  const today = todayUtc();
  if (!start) return "Please choose a start date";
  if (start > today) return "A period can't start in the future";
  if (end && end > today) return "The end date can't be in the future";
  if (end && end < start) return "The end date can't be before the start date";
  if (end && differenceInCalendarDays(parseISO(end), parseISO(start)) + 1 > MAX_PERIOD_SPAN) {
    return "That period looks too long — please check the dates";
  }
  return null;
}

type Entry = {
  id: string;
  user_id: string;
  start_date: string;
  end_date: string | null;
  symptoms: string[];
  note: string | null;
};

type Settings = {
  user_id: string;
  cycle_length: number;
  period_length: number;
  share_with_partner: boolean;
  reminder_enabled: boolean;
  checkin_snoozed_on: string | null;
  checkin_answered_on: string | null;
  estimate_delayed_from: string | null;
};

type PartnerSummary = {
  partner_id: string;
  cycle_length: number;
  period_length: number;
  last_start: string | null;
  estimated_next: string | null;
};

function CyclePage() {
  const navigate = useNavigate();
  const session = useSession();
  const userId = session?.user.id;
  const queryClient = useQueryClient();

  useEffect(() => {
    if (session === null) navigate({ to: "/auth" });
  }, [session, navigate]);

  const { data, isLoading } = useQuery({
    queryKey: ["cycle", userId],
    enabled: !!userId,
    queryFn: async () => {
      const [entriesRes, settingsRes, partnerRes, meRes] = await Promise.all([
        supabase.from("cycle_entries").select("*").order("start_date", { ascending: false }),
        supabase.from("cycle_settings").select("*").eq("user_id", userId!).maybeSingle(),
        supabase.rpc("partner_cycle_summary"),
        supabase.from("profiles").select("gender").eq("id", userId!).maybeSingle(),
      ]);
      if (entriesRes.error) throw entriesRes.error;
      if (settingsRes.error) throw settingsRes.error;
      const settings = (settingsRes.data as Settings | null) ?? {
        user_id: userId!,
        cycle_length: 28,
        period_length: 5,
        share_with_partner: false,
        reminder_enabled: false,
        checkin_snoozed_on: null,
        checkin_answered_on: null,
        estimate_delayed_from: null,
      };
      return {
        entries: (entriesRes.data ?? []) as Entry[],
        settings,
        partner: ((partnerRes.data ?? [])[0] ?? null) as PartnerSummary | null,
        gender: (meRes.data?.gender ?? null) as string | null,
      };
    },
  });

  const invalidate = () => queryClient.invalidateQueries({ queryKey: ["cycle", userId] });

  const saveSettings = useMutation({
    mutationFn: async (patch: Partial<Settings>) => {
      if (
        patch.cycle_length !== undefined &&
        (!Number.isInteger(patch.cycle_length) ||
          patch.cycle_length < MIN_CYCLE_LENGTH ||
          patch.cycle_length > MAX_CYCLE_LENGTH)
      ) {
        throw new Error(
          `Cycle length must be between ${MIN_CYCLE_LENGTH} and ${MAX_CYCLE_LENGTH} days`,
        );
      }
      if (
        patch.period_length !== undefined &&
        (!Number.isInteger(patch.period_length) ||
          patch.period_length < MIN_PERIOD_LENGTH ||
          patch.period_length > MAX_PERIOD_LENGTH)
      ) {
        throw new Error(
          `Bleeding duration must be between ${MIN_PERIOD_LENGTH} and ${MAX_PERIOD_LENGTH} days`,
        );
      }
      const { error } = await supabase
        .from("cycle_settings")
        .upsert({ ...data!.settings, ...patch, user_id: userId! }, { onConflict: "user_id" });
      if (error) throw error;
      if (patch.reminder_enabled) await supabase.rpc("ensure_cycle_reminder");
    },
    onSuccess: invalidate,
    onError: (e: Error) => toast.error(e.message),
  });

  const removeEntry = useMutation({
    mutationFn: async (id: string) => {
      const { error } = await supabase.from("cycle_entries").delete().eq("id", id);
      if (error) throw error;
    },
    onSuccess: () => {
      invalidate();
      toast.success("Removed");
    },
    onError: (e: Error) => toast.error(e.message),
  });

  const startedToday = useMutation({
    mutationFn: async () => {
      const today = todayUtc();
      const { data: existing, error: existingError } = await supabase
        .from("cycle_entries")
        .select("id")
        .eq("user_id", userId!)
        .eq("start_date", today)
        .maybeSingle();
      if (existingError) throw existingError;
      if (existing) throw new Error("Today is already recorded");
      const { error } = await supabase
        .from("cycle_entries")
        .insert({ user_id: userId!, start_date: today, symptoms: [] });
      if (error) throw error;
      const { error: sErr } = await supabase.from("cycle_settings").upsert(
        {
          ...data!.settings,
          user_id: userId!,
          checkin_answered_on: today,
          checkin_snoozed_on: null,
          estimate_delayed_from: null,
        },
        { onConflict: "user_id" },
      );
      if (sErr) throw sErr;
    },
    onSuccess: () => {
      invalidate();
      toast.success("Noted — take it gently today");
    },
    onError: (e: Error) => toast.error(e.message),
  });

  const [editing, setEditing] = useState<Entry | null>(null);
  const [open, setOpen] = useState(false);

  // Gentle reminder check on open.
  useEffect(() => {
    if (data?.settings.reminder_enabled) supabase.rpc("ensure_cycle_reminder");
  }, [data?.settings.reminder_enabled]);

  if (session === undefined || isLoading || !data) {
    return (
      <div className="flex min-h-screen items-center justify-center bg-paper">
        <JivLogo className="h-24 w-24 object-contain opacity-50" />
      </div>
    );
  }

  const { entries, settings, partner, gender } = data;

  // Only she keeps a cycle page; her person sees a limited view when she shares.
  if (gender !== "female") return <PartnerCycleView partner={partner} gender={gender} />;

  const last = entries[0] ?? null;
  const estimatedNext = last ? addDays(parseISO(last.start_date), settings.cycle_length) : null;
  const dayOfCycle = last
    ? differenceInCalendarDays(new Date(), parseISO(last.start_date)) + 1
    : null;
  const daysAway = estimatedNext ? differenceInCalendarDays(estimatedNext, new Date()) : null;

  const completedEntries = entries.filter((e) => e.end_date);
  const cycleGaps = entries
    .slice(0, -1)
    .map((e, i) => {
      const next = entries[i + 1];
      return next
        ? differenceInCalendarDays(parseISO(next.start_date), parseISO(e.start_date)) * -1
        : null;
    })
    .filter((days): days is number => days !== null && days > 0);
  const averageCycle = cycleGaps.length
    ? Math.round(cycleGaps.reduce((sum, days) => sum + days, 0) / cycleGaps.length)
    : null;
  const bleedingLengths = completedEntries.map(
    (e) => differenceInCalendarDays(parseISO(e.end_date!), parseISO(e.start_date)) + 1,
  );
  const averageBleeding = bleedingLengths.length
    ? Math.round(
        (bleedingLengths.reduce((sum, days) => sum + days, 0) / bleedingLengths.length) * 10,
      ) / 10
    : null;
  const cycleRange = cycleGaps.length > 1 ? Math.max(...cycleGaps) - Math.min(...cycleGaps) : null;
  const rhythm =
    cycleRange === null
      ? "more history will show your rhythm"
      : cycleRange <= 3
        ? "fairly steady lately"
        : cycleRange <= 7
          ? "a little variable lately"
          : "quite variable lately";

  const today = todayUtc();
  const estimateIso = estimatedNext ? format(estimatedNext, "yyyy-MM-dd") : null;
  const later = !!estimateIso && today > estimateIso;
  const askCheckin =
    !!estimateIso &&
    today >= estimateIso &&
    settings.checkin_snoozed_on !== today &&
    settings.checkin_answered_on !== today &&
    !entries.some((e) => e.start_date >= estimateIso);
  const delayedNoted = !!estimateIso && settings.estimate_delayed_from === estimateIso && later;

  return (
    <div className="min-h-screen paper-grain bg-paper text-ink text-sm">
      <div className="mx-auto w-full max-w-3xl pb-12">
        <header className="flex items-end justify-between px-5 pb-5 pt-6">
          <div className="rise">
            <Link
              to="/"
              className="inline-flex items-center gap-1 font-mono text-[10px] uppercase tracking-[0.18em] text-ink-soft transition-colors hover:text-terra"
            >
              <ArrowLeft className="size-3" /> home
            </Link>
            <p className="mt-2 font-display text-2xl italic leading-none">Cycle</p>
            <p className="mt-1.5 font-mono text-[10px] uppercase tracking-[0.25em] text-ink-soft">
              private to you
            </p>
          </div>
          <button
            onClick={() => {
              setEditing(null);
              setOpen(true);
            }}
            className="flex items-center gap-1.5 rounded-full bg-cream/60 px-3 py-1.5 font-mono text-[10px] uppercase tracking-[0.15em] text-ink-soft ring-1 ring-line transition-colors hover:bg-cream"
          >
            <Plus className="size-3" /> record
          </button>
        </header>

        {/* Later than the estimate */}
        {delayedNoted && (
          <section className="rise mb-4 px-4">
            <div className="card-tint rounded-[28px] bg-cream/50 p-5">
              <p className={mono}>a little later than the estimate</p>
              <p className="mt-2 font-display text-lg italic leading-snug">
                Your period hasn't started yet. Estimates simply shift sometimes — nothing here
                means anything more than that.
              </p>
              <button
                onClick={() => startedToday.mutate()}
                disabled={startedToday.isPending}
                className="mt-3 w-full rounded-2xl bg-terra py-2.5 text-sm font-medium text-paper transition-colors hover:bg-terra/90 disabled:opacity-60"
              >
                It started today
              </button>
            </div>
          </section>
        )}

        {/* Current status */}
        <section className="rise px-4">
          <div className="card-tint rounded-[28px] bg-rose/35 p-5">
            <p className={mono}>where you are</p>
            {last ? (
              <>
                <p className="mt-2 font-display text-4xl font-semibold leading-none">
                  day {dayOfCycle}
                </p>
                <p className="mt-2 font-display text-lg italic text-ink-soft">
                  last period began {format(parseISO(last.start_date), "MMMM d")}
                  {last.end_date ? ` · ended ${format(parseISO(last.end_date), "MMMM d")}` : ""}
                </p>
              </>
            ) : (
              <p className="mt-3 font-display text-lg italic text-ink-soft">
                Nothing noted yet — record a start date and this page will fill in gently.
              </p>
            )}
          </div>
        </section>

        {/* Estimate */}
        <section className="rise mt-4 px-4 [animation-delay:120ms]">
          <div className="card-tint rounded-[28px] bg-butter/45 p-5">
            <p className={mono}>estimated next period</p>
            {estimatedNext ? (
              <>
                <p className="mt-2 font-display text-2xl italic leading-snug">
                  around {format(estimatedNext, "EEEE, MMMM d")}
                </p>
                <p className="mt-1 font-mono text-[10px] uppercase tracking-[0.18em] text-ink-soft">
                  {daysAway !== null && daysAway >= 0
                    ? `in about ${daysAway} days`
                    : "expected already"}
                </p>
              </>
            ) : (
              <p className="mt-2 font-display text-lg italic text-ink-soft">
                Record one period and an estimate will appear here.
              </p>
            )}
            <p className="mt-3 font-mono text-[10px] leading-relaxed tracking-[0.08em] text-ink-soft">
              This is only an estimate based on what you've noted. It isn't medical advice and dates
              can shift.
            </p>
          </div>
        </section>

        {/* Rhythm snapshot */}
        <section className="rise mt-4 px-4 [animation-delay:180ms]">
          <div className="card-tint rounded-[28px] bg-cream/55 p-5 ring-1 ring-cream/50">
            <div className="flex items-end justify-between gap-4">
              <div>
                <p className={mono}>your rhythm</p>
                <p className="mt-2 font-display text-lg italic">{rhythm}</p>
              </div>
              <p className="font-mono text-[10px] uppercase tracking-[0.16em] text-ink-soft">
                {entries.length} {entries.length === 1 ? "period" : "periods"} noted
              </p>
            </div>
            <div className="mt-4 grid grid-cols-2 gap-2 sm:grid-cols-3">
              <div className="rounded-2xl bg-rose/25 p-3">
                <p className={mono}>average cycle</p>
                <p className="mt-1 font-display text-xl italic">
                  {averageCycle ? `${averageCycle} days` : "—"}
                </p>
              </div>
              <div className="rounded-2xl bg-butter/35 p-3">
                <p className={mono}>average bleeding</p>
                <p className="mt-1 font-display text-xl italic">
                  {averageBleeding ? `${averageBleeding} days` : "—"}
                </p>
              </div>
              <div className="col-span-2 rounded-2xl bg-sage/25 p-3 sm:col-span-1">
                <p className={mono}>based on</p>
                <p className="mt-1 font-display text-xl italic">
                  {cycleGaps.length ? `${cycleGaps.length} gaps` : "1 entry"}
                </p>
              </div>
            </div>
            <p className="mt-3 font-mono text-[10px] leading-relaxed tracking-[0.06em] text-ink-soft">
              A simple look at what you've logged — not a diagnosis or prediction. More entries make
              the snapshot more useful.
            </p>
          </div>
        </section>

        {/* Recent cycle timeline */}
        <section className="rise mt-4 px-4 [animation-delay:220ms]">
          <div className="card-tint rounded-[28px] bg-paper/60 p-5 ring-1 ring-cream/50">
            <div className="flex items-end justify-between gap-3">
              <div>
                <p className={mono}>recent cycles</p>
                <p className="mt-1 font-display text-lg italic">
                  a little timeline of what you've logged
                </p>
              </div>
              <span className="font-mono text-[10px] uppercase tracking-[0.16em] text-ink-soft">
                last {Math.min(entries.length, 6)}
              </span>
            </div>
            {entries.length > 0 ? (
              <div className="mt-4 space-y-3">
                {entries.slice(0, 6).map((e, index) => {
                  const duration = e.end_date
                    ? differenceInCalendarDays(parseISO(e.end_date), parseISO(e.start_date)) + 1
                    : null;
                  const next = entries[index + 1];
                  const gap =
                    index < entries.length - 1 && next
                      ? differenceInCalendarDays(parseISO(e.start_date), parseISO(next.start_date))
                      : null;
                  const differsFromUsual =
                    gap !== null && Math.abs(gap - settings.cycle_length) >= 8;
                  const width = duration ? Math.min(100, Math.max(18, duration * 10)) : 18;
                  return (
                    <div key={e.id} className="rounded-2xl bg-cream/45 p-3 ring-1 ring-cream/40">
                      <div className="flex items-center justify-between gap-3">
                        <p className="font-display text-sm italic">
                          {format(parseISO(e.start_date), "MMM d, yyyy")}
                        </p>
                        <div className="flex items-center gap-2 font-mono text-[9px] uppercase tracking-[0.13em] text-ink-soft">
                          {duration ? <span>{duration}d bleed</span> : <span>open</span>}
                          {gap !== null && <span>· {gap}d gap</span>}
                        </div>
                      </div>
                      <div className="mt-2 h-1.5 overflow-hidden rounded-full bg-sage/20">
                        <div
                          className="h-full rounded-full bg-terra/55"
                          style={{ width: `${width}%` }}
                        />
                      </div>
                      {differsFromUsual && (
                        <p className="mt-2 font-mono text-[9px] uppercase tracking-[0.12em] text-ink-soft">
                          different from your usual {settings.cycle_length}d cycle
                        </p>
                      )}
                    </div>
                  );
                })}
              </div>
            ) : (
              <p className="mt-4 rounded-2xl bg-cream/45 p-4 text-center font-display text-sm italic text-ink-soft">
                Your timeline will appear after your first entry.
              </p>
            )}
            <p className="mt-3 font-mono text-[9px] leading-relaxed tracking-[0.06em] text-ink-soft">
              The bars show recorded bleeding length; gaps compare start dates. This is just your
              logged history, not a medical interpretation.
            </p>
          </div>
        </section>

        {/* Cycle length + sharing */}
        <section className="rise mt-4 px-4 [animation-delay:260ms]">
          <div className="card-tint space-y-4 rounded-[28px] bg-sage/30 p-5">
            <div>
              <p className={mono}>your usual cycle</p>
              <div className="mt-2 flex items-center gap-3">
                <input
                  type="number"
                  min={15}
                  max={60}
                  value={settings.cycle_length}
                  onChange={(e) =>
                    saveSettings.mutate({ cycle_length: Number(e.target.value) || 28 })
                  }
                  className={inputCls + " max-w-24"}
                />
                <span className="font-display text-base italic text-ink-soft">
                  days between periods
                </span>
              </div>
              <div className="mt-2 flex items-center gap-3">
                <input
                  type="number"
                  min={1}
                  max={15}
                  value={settings.period_length}
                  onChange={(e) =>
                    saveSettings.mutate({ period_length: Number(e.target.value) || 5 })
                  }
                  className={inputCls + " max-w-24"}
                />
                <span className="font-display text-base italic text-ink-soft">
                  days of bleeding
                </span>
              </div>
            </div>

            <label className="flex items-start justify-between gap-3 rounded-2xl bg-cream/45 p-3 ring-1 ring-cream/50">
              <span>
                <span className="block font-display text-base italic">Share with my person</span>
                <span className="mt-0.5 block font-mono text-[10px] leading-relaxed text-ink-soft">
                  Off by default. When on, they see only your cycle length and estimated next date —
                  never your symptoms or notes.
                </span>
              </span>
              <input
                type="checkbox"
                checked={settings.share_with_partner}
                onChange={(e) => saveSettings.mutate({ share_with_partner: e.target.checked })}
                className="mt-1 size-4 shrink-0 accent-terra"
              />
            </label>

            <label className="flex items-start justify-between gap-3 rounded-2xl bg-cream/45 p-3 ring-1 ring-cream/50">
              <span>
                <span className="block font-display text-base italic">Remind me</span>
                <span className="mt-0.5 block font-mono text-[10px] leading-relaxed text-ink-soft">
                  A quiet alert in Jiv a few days before the estimated date. Only you see it.
                </span>
              </span>
              <input
                type="checkbox"
                checked={settings.reminder_enabled}
                onChange={(e) => saveSettings.mutate({ reminder_enabled: e.target.checked })}
                className="mt-1 size-4 shrink-0 accent-terra"
              />
            </label>
          </div>
        </section>

        {/* Partner's shared summary */}
        {partner && (
          <section className="rise mt-4 px-4 [animation-delay:320ms]">
            <div className="card-tint rounded-[28px] bg-cream/50 p-5">
              <p className={mono}>shared with you</p>
              <p className="mt-2 font-display text-lg italic leading-snug">
                {partner.estimated_next
                  ? `Your person's estimated next period is around ${format(
                      parseISO(partner.estimated_next),
                      "MMMM d",
                    )}.`
                  : "Your person is sharing, but hasn't recorded a period yet."}
              </p>
              <p className="mt-1 font-mono text-[10px] uppercase tracking-[0.18em] text-ink-soft">
                cycle · {partner.cycle_length} days · estimate only
              </p>
            </div>
          </section>
        )}

        {/* History */}
        <section className="rise mt-6 px-4 [animation-delay:380ms]">
          <p className="font-display text-xl italic">History</p>
          <div className="mt-3 space-y-3">
            {entries.length === 0 && (
              <p className="rounded-2xl bg-cream/45 p-5 text-center font-display text-base italic text-ink-soft ring-1 ring-cream/50">
                No entries yet.
              </p>
            )}
            {entries.map((e) => (
              <div key={e.id} className="card-tint rounded-2xl bg-cream/45 p-4">
                <div className="flex items-start justify-between gap-2">
                  <div>
                    <p className="font-display text-base italic">
                      {format(parseISO(e.start_date), "MMMM d, yyyy")}
                      {e.end_date ? ` – ${format(parseISO(e.end_date), "MMMM d")}` : ""}
                    </p>
                    <p className="mt-1 font-mono text-[10px] uppercase tracking-[0.14em] text-ink-soft">
                      {e.end_date
                        ? `${differenceInCalendarDays(parseISO(e.end_date), parseISO(e.start_date)) + 1} days recorded`
                        : "still open"}
                    </p>
                    {e.symptoms.length > 0 && (
                      <p className="mt-1 font-mono text-[10px] uppercase tracking-[0.15em] text-ink-soft">
                        {e.symptoms.join(" · ")}
                      </p>
                    )}
                    {e.note && (
                      <p className="mt-1.5 font-display text-base italic text-ink-soft">{e.note}</p>
                    )}
                  </div>
                  <div className="flex shrink-0 gap-1">
                    <button
                      onClick={() => {
                        setEditing(e);
                        setOpen(true);
                      }}
                      aria-label="Edit entry"
                      className="rounded-full p-1 text-ink-soft transition-colors hover:text-terra"
                    >
                      <Pencil className="size-3.5" />
                    </button>
                    <button
                      onClick={() => {
                        if (window.confirm("Remove this cycle entry?")) removeEntry.mutate(e.id);
                      }}
                      aria-label="Delete entry"
                      className="rounded-full p-1 text-ink-soft transition-colors hover:text-terra"
                    >
                      <Trash2 className="size-3.5" />
                    </button>
                  </div>
                </div>
              </div>
            ))}
          </div>
        </section>
      </div>

      <CheckinDialog
        open={askCheckin}
        settings={settings}
        userId={userId!}
        onStarted={() => startedToday.mutate()}
        estimateIso={estimateIso}
        onSaved={invalidate}
      />

      <EntryDialog
        open={open}
        onOpenChange={setOpen}
        userId={userId!}
        entry={editing}
        onSaved={invalidate}
      />
    </div>
  );
}

function EntryDialog({
  open,
  onOpenChange,
  userId,
  entry,
  onSaved,
}: {
  open: boolean;
  onOpenChange: (v: boolean) => void;
  userId: string;
  entry: Entry | null;
  onSaved: () => void;
}) {
  const [start, setStart] = useState(todayUtc());
  const [end, setEnd] = useState("");
  const [symptoms, setSymptoms] = useState<string[]>([]);
  const [note, setNote] = useState("");
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    if (!open) return;
    setStart(entry?.start_date ?? todayUtc());
    setEnd(entry?.end_date ?? "");
    setSymptoms(entry?.symptoms ?? []);
    setNote(entry?.note ?? "");
  }, [open, entry]);

  function toggle(s: string) {
    setSymptoms((cur) => (cur.includes(s) ? cur.filter((x) => x !== s) : [...cur, s]));
  }

  async function save(e: React.FormEvent) {
    e.preventDefault();
    const dateError = validateCycleDates(start, end);
    if (dateError) {
      toast.error(dateError);
      return;
    }
    if (note.trim().length > MAX_NOTE_LENGTH) {
      toast.error(`Keep the note under ${MAX_NOTE_LENGTH} characters`);
      return;
    }
    setBusy(true);
    if (!entry) {
      const { data: duplicate, error: duplicateError } = await supabase
        .from("cycle_entries")
        .select("id")
        .eq("user_id", userId)
        .eq("start_date", start)
        .maybeSingle();
      if (duplicateError) {
        setBusy(false);
        toast.error(duplicateError.message);
        return;
      }
      if (duplicate) {
        setBusy(false);
        toast.error("A period is already recorded for this start date");
        return;
      }
    }
    const payload = {
      user_id: userId,
      start_date: start,
      end_date: end || null,
      symptoms,
      note: note.trim() || null,
    };
    const { error } = entry
      ? await supabase.from("cycle_entries").update(payload).eq("id", entry.id)
      : await supabase.from("cycle_entries").insert(payload);
    setBusy(false);
    if (error) {
      toast.error(error.message);
      return;
    }
    onSaved();
    onOpenChange(false);
  }

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="rounded-[24px] bg-paper">
        <DialogHeader>
          <DialogTitle className="font-display text-xl italic">
            {entry ? "Edit this entry" : "Record a period"}
          </DialogTitle>
        </DialogHeader>
        <form onSubmit={save} className="space-y-3">
          <div>
            <p className={mono}>started</p>
            <input
              className={inputCls + " mt-1"}
              type="date"
              value={start}
              onChange={(ev) => setStart(ev.target.value)}
            />
          </div>
          <div>
            <p className={mono}>ended · optional</p>
            <input
              className={inputCls + " mt-1"}
              type="date"
              value={end}
              onChange={(ev) => setEnd(ev.target.value)}
            />
          </div>
          <div>
            <p className={mono}>how you felt</p>
            <div className="mt-1.5 flex flex-wrap gap-2">
              {SYMPTOMS.map((s) => (
                <button
                  type="button"
                  key={s}
                  onClick={() => toggle(s)}
                  className={`rounded-full px-3 py-1.5 text-xs ring-1 transition-colors ${
                    symptoms.includes(s)
                      ? "bg-butter/80 font-semibold ring-cream/60"
                      : "bg-cream/55 font-medium ring-cream/50 hover:bg-cream/70"
                  }`}
                >
                  {s}
                </button>
              ))}
            </div>
          </div>
          <input
            className={inputCls}
            placeholder="a quiet note, just for you"
            maxLength={MAX_NOTE_LENGTH}
            value={note}
            onChange={(ev) => setNote(ev.target.value)}
          />
          <button
            type="submit"
            disabled={busy}
            className="w-full rounded-2xl bg-terra py-2.5 text-sm font-medium text-paper transition-colors hover:bg-terra/90 disabled:opacity-60"
          >
            {busy ? "Saving…" : "Save"}
          </button>
        </form>
      </DialogContent>
    </Dialog>
  );
}

/** Gentle "did it start?" check-in on or after the estimated date. */
function CheckinDialog({
  open,
  settings,
  userId,
  estimateIso,
  onStarted,
  onSaved,
}: {
  open: boolean;
  settings: Settings;
  userId: string;
  estimateIso: string | null;
  onStarted: () => void;
  onSaved: () => void;
}) {
  const [busy, setBusy] = useState(false);

  async function answer(patch: Partial<Settings>) {
    setBusy(true);
    const { error } = await supabase
      .from("cycle_settings")
      .upsert({ ...settings, ...patch, user_id: userId }, { onConflict: "user_id" });
    setBusy(false);
    if (error) {
      toast.error(error.message);
      return;
    }
    onSaved();
  }

  return (
    <Dialog open={open} onOpenChange={() => answer({ checkin_snoozed_on: todayUtc() })}>
      <DialogContent className="rounded-[24px] bg-paper">
        <DialogHeader>
          <DialogTitle className="font-display text-xl italic">Did your period start?</DialogTitle>
        </DialogHeader>
        <p className="font-mono text-[10px] leading-relaxed text-ink-soft">
          Only you see this. Whatever you answer simply helps the estimate stay closer to you.
        </p>
        <div className="space-y-2">
          <button
            disabled={busy}
            onClick={onStarted}
            className="w-full rounded-2xl bg-terra py-2.5 text-sm font-medium text-paper transition-colors hover:bg-terra/90 disabled:opacity-60"
          >
            Yes, it started
          </button>
          <button
            disabled={busy}
            onClick={() =>
              answer({ checkin_answered_on: todayUtc(), estimate_delayed_from: estimateIso })
            }
            className="w-full rounded-2xl bg-cream/60 py-2.5 text-sm font-medium ring-1 ring-line transition-colors hover:bg-cream disabled:opacity-60"
          >
            Not yet
          </button>
          <button
            disabled={busy}
            onClick={() => answer({ checkin_snoozed_on: todayUtc() })}
            className="w-full rounded-2xl bg-paper/70 py-2.5 text-sm ring-1 ring-line transition-colors hover:bg-cream disabled:opacity-60"
          >
            Remind me later
          </button>
        </div>
      </DialogContent>
    </Dialog>
  );
}

/** What her person sees — only when she has turned sharing on. */
function PartnerCycleView({
  partner,
  gender,
}: {
  partner: PartnerSummary | null;
  gender: string | null;
}) {
  return (
    <div className="min-h-screen paper-grain bg-paper text-ink text-sm">
      <div className="mx-auto w-full max-w-3xl px-4 pb-12 pt-6">
        <Link
          to="/"
          className="inline-flex items-center gap-1 font-mono text-[10px] uppercase tracking-[0.18em] text-ink-soft transition-colors hover:text-terra"
        >
          <ArrowLeft className="size-3" /> home
        </Link>
        <p className="mt-2 font-display text-2xl italic leading-none">Their cycle</p>
        <p className="mt-1.5 font-mono text-[10px] uppercase tracking-[0.25em] text-ink-soft">
          only what they chose to share
        </p>

        <div className="card-tint mt-5 rounded-[28px] bg-rose/35 p-5">
          {partner ? (
            <>
              <p className={mono}>shared with you</p>
              <p className="mt-2 font-display text-xl italic leading-snug">
                {partner.estimated_next
                  ? `Their estimated next period is around ${format(
                      parseISO(partner.estimated_next),
                      "MMMM d",
                    )}.`
                  : "They're sharing, but haven't recorded a period yet."}
              </p>
              <p className="mt-1 font-mono text-[10px] uppercase tracking-[0.18em] text-ink-soft">
                cycle · {partner.cycle_length} days · estimate only
              </p>
              <p className="mt-3 font-mono text-[10px] leading-relaxed text-ink-soft">
                Symptoms and notes stay private. This is an estimate, not medical advice.
              </p>
            </>
          ) : (
            <>
              <p className={mono}>nothing shared</p>
              <p className="mt-2 font-display text-lg italic leading-snug">
                {gender === "male"
                  ? "This page stays empty unless your person turns sharing on."
                  : "Set whether you're female or male on your page to see your own cycle here."}
              </p>
            </>
          )}
        </div>
      </div>
    </div>
  );
}
