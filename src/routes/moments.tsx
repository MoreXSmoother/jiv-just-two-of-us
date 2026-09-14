import { createFileRoute, Link, useNavigate } from "@tanstack/react-router";
import { useEffect, useMemo, useState } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { format, parseISO } from "date-fns";
import { ArrowLeft, Heart, RefreshCw, Sparkles } from "lucide-react";
import { toast } from "sonner";
import { supabase } from "@/integrations/supabase/client";
import { useSession } from "@/hooks/use-session";
import { fetchHome, fetchMemories, todayUtc, type MemoryWithUrl } from "@/lib/jiv";
import { JivLogo } from "@/components/jiv-logo";

export const Route = createFileRoute("/moments")({ component: MomentsPage });

const mono = "font-mono text-[10px] uppercase tracking-[0.22em] text-ink-soft";
const chip = "rounded-2xl bg-cream/70 px-4 py-2.5 font-mono text-[10px] uppercase tracking-[0.18em] text-ink-soft ring-1 ring-cream/60 transition-colors hover:bg-cream disabled:opacity-45";
type Note = { id: string; body: string; author_id: string; created_at: string };
type Mood = { user_id: string; mood: string; day: string };
type Daily = { user_id: string; answer: string; day: string; prompt_id: string };
type UsDate = { id: string; title: string; on_date: string; kind: string; note: string | null };

const COUPLE_PROMPTS = [
  "Tell them one tiny thing you noticed about them today.",
  "What ordinary moment with them would you keep forever?",
  "Send them a memory that still makes you smile.",
  "What should the two of you do together before this month ends?",
  "What is something they do that makes a hard day softer?",
  "Describe your ideal completely unplanned day together.",
  "What is one thing you want your future selves to remember about now?",
  "Give them one sincere compliment you have never said out loud.",
  "Which little ritual of yours deserves to become a tradition?",
  "What are you quietly excited to experience together next?",
];

function MomentsPage() {
  const navigate = useNavigate();
  const session = useSession();
  const userId = session?.user.id;
  useEffect(() => { if (session === null) navigate({ to: "/auth" }); }, [session, navigate]);
  const { data: home, isFetching } = useQuery({ queryKey: ["home", userId], queryFn: () => fetchHome(userId!), enabled: !!userId });
  useEffect(() => { if (home && !home.pair && !isFetching) navigate({ to: "/onboarding" }); }, [home, isFetching, navigate]);
  const pairId = home?.pair?.id;
  const { data: memories = [] } = useQuery({ queryKey: ["moments-memories", pairId], queryFn: () => fetchMemories(pairId!), enabled: !!pairId });
  const { data: notes = [] } = useQuery({ queryKey: ["moments-notes", pairId], queryFn: async () => { const { data, error } = await supabase.from("notes").select("id,body,author_id,created_at").eq("pair_id", pairId!).order("created_at", { ascending: false }).limit(60); if (error) throw error; return data as Note[]; }, enabled: !!pairId });
  const { data: moods = [] } = useQuery({ queryKey: ["moments-moods", pairId], queryFn: async () => { const { data, error } = await supabase.from("moods").select("user_id,mood,day").eq("pair_id", pairId!).order("day", { ascending: false }).limit(90); if (error) throw error; return data as Mood[]; }, enabled: !!pairId });
  const { data: daily = [] } = useQuery({ queryKey: ["moments-daily", pairId], queryFn: async () => { const { data, error } = await supabase.from("daily_answers").select("user_id,answer,day,prompt_id").eq("pair_id", pairId!).order("day", { ascending: false }).limit(120); if (error) throw error; return data as Daily[]; }, enabled: !!pairId });
  const { data: dates = [] } = useQuery({ queryKey: ["moments-dates", pairId], queryFn: async () => { const { data, error } = await supabase.from("us_dates").select("id,title,on_date,kind,note").eq("pair_id", pairId!).order("on_date", { ascending: false }); if (error) throw error; return data as UsDate[]; }, enabled: !!pairId });
  if (session === undefined || !pairId || !home?.pair) return <div className="flex min-h-screen items-center justify-center bg-paper"><JivLogo className="h-24 w-24 opacity-50" /></div>;
  return <Moments userId={userId!} partnerName={home.partner?.display_name ?? "your person"} memories={memories} notes={notes} moods={moods} daily={daily} dates={dates} pairId={pairId} />;
}

function Moments({ userId, partnerName, memories, notes, moods, daily, dates, pairId }: { userId: string; partnerName: string; memories: MemoryWithUrl[]; notes: Note[]; moods: Mood[]; daily: Daily[]; dates: UsDate[]; pairId: string }) {
  const queryClient = useQueryClient();
  const today = todayUtc();
  const [dropIndex, setDropIndex] = useState(() => { try { return Number(localStorage.getItem(`jiv:drop:${pairId}`) ?? "-1"); } catch { return -1; } });
  const promptIndex = useMemo(() => Math.floor(Date.parse(`${today}T00:00:00Z`) / 86400000) % COUPLE_PROMPTS.length, [today]);
  const meaningfulDays = useMemo(() => new Set([...daily.map((x) => x.day), ...moods.filter((x) => x.user_id === userId).map((x) => x.day)]), [daily, moods, userId]);
  const meaningfulStreak = useMemo(() => streakFromDays(meaningfulDays, today), [meaningfulDays, today]);
  const sharedDays = useMemo(() => { const byDay = new Map<string, Set<string>>(); daily.forEach((x) => { const set = byDay.get(x.day) ?? new Set<string>(); set.add(x.user_id); byDay.set(x.day, set); }); return [...byDay.values()].filter((set) => set.size > 1).length; }, [daily]);
  const onThisDay = memories.filter((m) => m.happened_on.slice(5) === today.slice(5));
  const capsule = memories.length ? memories[(Math.floor(Date.parse(`${today}T00:00:00Z`) / 86400000) % memories.length)]! : null;
  const latestMemory = memories[0];
  const latestNote = notes[0];
  const upcoming = dates.filter((d) => d.on_date >= today).sort((a, b) => a.on_date.localeCompare(b.on_date))[0];
  const myMood = moods.find((m) => m.user_id === userId && m.day === today);
  const theirMood = moods.find((m) => m.user_id !== userId && m.day === today);
  const sharedAnswer = daily.filter((x) => x.day === today).length > 1;
  const selectedDrop = dropIndex >= 0 ? COUPLE_PROMPTS[dropIndex % COUPLE_PROMPTS.length] : null;

  const drop = useMutation({ mutationFn: async (text: string) => { const { error } = await supabase.from("notes").insert({ pair_id: pairId, author_id: userId, body: `✨ Surprise drop · ${text}` }); if (error) throw error; }, onSuccess: () => { toast.success("Dropped a little surprise for you two"); } , onError: (e: Error) => toast.error(e.message) });
  const answer = useMutation({ mutationFn: async (text: string) => { const { error } = await supabase.from("daily_answers").upsert({ pair_id: pairId, user_id: userId, day: today, prompt_id: `jiv-couple-${promptIndex}`, answer: text }, { onConflict: "pair_id,user_id,day" }); if (error) throw error; }, onSuccess: () => { queryClient.invalidateQueries({ queryKey: ["moments-daily", pairId] }); toast.success("Saved between the two of you"); }, onError: (e: Error) => toast.error(e.message) });
  const [promptDraft, setPromptDraft] = useState("");
  const alreadyAnsweredPrompt = daily.some((x) => x.user_id === userId && x.day === today && x.prompt_id === `jiv-couple-${promptIndex}`);

  function newDrop() { const next = Math.floor(Math.random() * COUPLE_PROMPTS.length); setDropIndex(next); try { localStorage.setItem(`jiv:drop:${pairId}`, String(next)); } catch {} }

  return <div className="min-h-screen paper-grain bg-paper text-ink text-sm"><div className="mx-auto w-full max-w-3xl pb-20">
    <header className="flex items-center justify-between px-5 pb-5 pt-7"><Link to="/" className="flex items-center gap-1.5 text-ink-soft hover:text-terra"><ArrowLeft className="size-4" /><span className={mono}>home</span></Link><div className="text-right"><p className="font-display text-xl italic">Jiv Moments</p><p className={`mt-1 ${mono}`}>only the two of you</p></div></header>
    <div className="space-y-4 px-4">
      <section className="rise rounded-[30px] bg-rose/35 p-6 ring-1 ring-cream/50"><div className="flex items-center justify-between"><p className={mono}>today, together</p><Sparkles className="size-4 text-terra" /></div><p className="mt-3 font-display text-2xl italic leading-snug">A little page made from your real life.</p><div className="mt-5 grid grid-cols-2 gap-2 sm:grid-cols-4"><Stat label="showing up" value={`${meaningfulStreak} days`} /><Stat label="shared days" value={String(sharedDays)} /><Stat label="our memories" value={String(memories.length)} /><Stat label="notes kept" value={String(notes.length)} /></div></section>
      <section className="rise rounded-[28px] bg-sage/30 p-6 [animation-delay:60ms]"><p className={mono}>your little pulse</p><div className="mt-3 flex flex-wrap gap-2"><Pulse label="you" value={myMood?.mood ?? "not checked in"} /><Pulse label={partnerName} value={theirMood?.mood ?? "not checked in"} /></div>{sharedAnswer && <p className="mt-4 font-display text-lg italic">You both showed up for today&rsquo;s question. That counts.</p>}</section>
      <section className="rise rounded-[28px] bg-butter/45 p-6 [animation-delay:100ms]"><div className="flex items-center justify-between"><p className={mono}>surprise drop</p><button onClick={newDrop} aria-label="New surprise drop" className="rounded-full bg-cream/65 p-2 ring-1 ring-line transition-transform hover:rotate-12"><RefreshCw className="size-3.5" /></button></div>{selectedDrop ? <><p className="mt-3 font-display text-xl italic leading-snug">{selectedDrop}</p><button onClick={() => drop.mutate(selectedDrop)} disabled={drop.isPending} className={`mt-4 ${chip}`}>{drop.isPending ? "dropping…" : "leave this for us"}</button></> : <><p className="mt-3 font-display text-lg italic text-ink-soft">A tiny unexpected thing, just for your two.</p><button onClick={newDrop} className={`mt-4 ${chip}`}>open a drop</button></>}</section>
      <section className="rise rounded-[28px] bg-rose/25 p-6 [animation-delay:140ms]"><p className={mono}>couple prompt</p><p className="mt-3 font-display text-xl italic leading-snug">{COUPLE_PROMPTS[promptIndex]}</p>{alreadyAnsweredPrompt ? <p className="mt-4 font-display italic text-ink-soft">You answered this one. Let the other half of you find it.</p> : <div className="mt-4 space-y-3"><textarea value={promptDraft} onChange={(e) => setPromptDraft(e.target.value)} rows={3} placeholder="Write the honest little answer…" className="w-full rounded-2xl bg-cream/65 px-4 py-3 leading-relaxed ring-1 ring-cream/60 outline-none placeholder:text-ink-soft/65 focus:ring-terra/30"/><button onClick={() => answer.mutate(promptDraft.trim())} disabled={!promptDraft.trim() || answer.isPending} className={chip}>{answer.isPending ? "saving…" : "answer privately between us"}</button></div>}</section>
      <section className="rise rounded-[28px] bg-cream/55 p-6 [animation-delay:180ms]"><div className="flex items-center justify-between"><p className={mono}>memory capsule</p><span className={mono}>{memories.length ? "opened from your story" : "waiting for your first memory"}</span></div>{capsule ? <><MemoryLine memory={capsule} /><p className="mt-3 text-xs leading-relaxed text-ink-soft">A little piece of your story, resurfaced on purpose. Come back another day and the capsule changes.</p></> : <p className="mt-3 font-display text-lg italic text-ink-soft">Add a memory and Jiv will start keeping these little capsules for you.</p>}</section>
      <section className="rise rounded-[28px] bg-butter/45 p-6 [animation-delay:220ms]"><p className={mono}>on this day</p>{onThisDay.length ? onThisDay.map((m) => <MemoryLine key={m.id} memory={m} />) : <p className="mt-3 font-display text-lg italic text-ink-soft">Nothing tucked here yet. One day, this page will surprise you.</p>}</section>
      <section className="rise rounded-[28px] bg-cream/55 p-6 [animation-delay:260ms]"><p className={mono}>the latest little things</p>{latestNote && <div className="mt-3 rounded-2xl bg-paper/65 p-4"><p className="font-display text-lg italic">{latestNote.body}</p><p className={`mt-2 ${mono}`}>a note</p></div>}{latestMemory && <MemoryLine memory={latestMemory} />}</section>
      <section className="rise rounded-[28px] bg-cream/55 p-6 [animation-delay:300ms]"><p className={mono}>next little thing</p>{upcoming ? <><p className="mt-2 font-display text-lg italic">{upcoming.title}</p><p className="mt-1 text-ink-soft">{format(parseISO(upcoming.on_date), "d MMMM yyyy")}</p></> : <p className="mt-2 font-display italic text-ink-soft">Nothing scheduled yet.</p>}</section>
      <div className="grid grid-cols-2 gap-2 sm:grid-cols-4"><QuickLink to="/daily" label="daily" /><QuickLink to="/fun" label="play together" /><QuickLink to="/memories" label="memories" /><QuickLink to="/us" label="our story" /></div>
    </div></div></div>;
}

function streakFromDays(days: Set<string>, today: string) { let n = 0; for (let i = 0; i < 366; i++) { const d = new Date(Date.parse(`${today}T00:00:00Z`) - i * 86400000).toISOString().slice(0, 10); if (!days.has(d)) break; n++; } return n; }
function Stat({ label, value }: { label: string; value: string }) { return <div className="rounded-2xl bg-cream/55 p-3 text-center ring-1 ring-cream/60"><p className={mono}>{label}</p><p className="mt-1 font-display text-xl italic">{value}</p></div>; }
function Pulse({ label, value }: { label: string; value: string }) { return <div className="rounded-2xl bg-cream/60 px-4 py-3 ring-1 ring-cream/60"><p className={mono}>{label}</p><p className="mt-1 font-display italic">{value}</p></div>; }
function MemoryLine({ memory }: { memory: MemoryWithUrl }) { return <Link to="/memories" className="mt-3 flex items-center gap-3 rounded-2xl bg-paper/65 p-3 transition-transform hover:-translate-y-0.5">{memory.photo_url ? <img src={memory.photo_url} alt="" className="size-14 rounded-xl object-cover" /> : <div className="grid size-14 place-items-center rounded-xl bg-rose/35"><Heart className="size-5 text-terra" /></div>}<div className="min-w-0"><p className="truncate font-display text-lg italic">{memory.title}</p><p className={mono}>{format(parseISO(memory.happened_on), "d MMMM yyyy")}</p></div></Link>; }
function QuickLink({ to, label }: { to: "/daily" | "/fun" | "/memories" | "/us"; label: string }) { return <Link to={to} className="rounded-2xl bg-cream/55 px-3 py-3 text-center font-mono text-[10px] uppercase tracking-[0.15em] text-ink-soft ring-1 ring-line transition-colors hover:bg-cream hover:text-ink">{label}</Link>; }
