import { createFileRoute, useNavigate, Link } from "@tanstack/react-router";
import { useEffect, useState } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { format } from "date-fns";
import { toast } from "sonner";
import { ArrowLeft, Check } from "lucide-react";
import { supabase } from "@/integrations/supabase/client";
import { useSession } from "@/hooks/use-session";
import { fetchHome, todayUtc } from "@/lib/jiv";
import { JivLogo } from "@/components/jiv-logo";

type FunAnswer = {
  id: string;
  pair_id: string;
  user_id: string;
  activity: string;
  prompt_id: string;
  choice: string;
};

type FunChallenge = {
  id: string;
  pair_id: string;
  day: string;
  prompt_id: string;
  completed_by: string | null;
  completed_at: string | null;
};

const QUIZ: { id: string; question: string; options: string[] }[] = [
  { id: "q1", question: "Who is more likely to plan the whole trip?", options: ["Me", "You"] },
  { id: "q2", question: "Our perfect evening is…", options: ["Out somewhere", "Home together"] },
  { id: "q3", question: "Who says sorry first after a silly argument?", options: ["Me", "You"] },
  { id: "q4", question: "What do we argue about most?", options: ["Food", "Directions", "Nothing much"] },
  { id: "q5", question: "Our love language leans towards…", options: ["Words", "Time", "Small gifts"] },
  { id: "q6", question: "Who wakes up in a better mood?", options: ["Me", "You"] },
  { id: "q7", question: "Ideal weekend weather for us?", options: ["Rain indoors", "Bright sun"] },
  { id: "q8", question: "Who is the better cook, honestly?", options: ["Me", "You", "Neither of us"] },
];

const WYR: { id: string; a: string; b: string }[] = [
  { id: "w1", a: "A quiet cabin in the hills", b: "A noisy city weekend" },
  { id: "w2", a: "Breakfast in bed every Sunday", b: "A midnight walk every Friday" },
  { id: "w3", a: "Relive our first date", b: "Fast-forward to our tenth year" },
  { id: "w4", a: "Cook together at home", b: "Try a new restaurant" },
  { id: "w5", a: "Handwritten letters", b: "Long phone calls" },
  { id: "w6", a: "Sunrise by the sea", b: "Sunset on a rooftop" },
  { id: "w7", a: "A slow road trip", b: "A spontaneous flight" },
  { id: "w8", a: "Matching tattoos", b: "Matching playlists" },
];

const CHALLENGES = [
  "Tell each other one thing you noticed and loved today.",
  "Send a photo of what you're looking at right now.",
  "Share a memory from before you met.",
  "Do one small chore for the other without being asked.",
  "Write down one thing you're grateful for about them.",
  "Have a ten-minute conversation with no phones.",
  "Plan one tiny thing for next week together.",
  "Say the first thing that made you fall for them.",
  "Send a song that reminds you of them.",
  "Ask them one question you've never asked before.",
  "Recreate a small moment from your first month.",
  "Give a two-minute hug, no talking.",
  "Compliment something they did, not how they look.",
  "Dream up your next trip out loud together.",
];

export const Route = createFileRoute("/fun")({
  head: () => ({
    meta: [
      { title: "Fun · Jiv — Just Two of Us" },
      { name: "description", content: "Little quizzes, would-you-rathers and a daily challenge for the two of you." },
      { property: "og:title", content: "Fun · Jiv — Just Two of Us" },
      { property: "og:description", content: "Little quizzes, would-you-rathers and a daily challenge for the two of you." },
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary" },
    ],
  }),
  component: FunRoute,
});

const mono = "font-mono text-[10px] uppercase tracking-[0.22em] text-ink-soft";

function FunRoute() {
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
    <Fun
      pairId={data.pair.id}
      userId={userId!}
      partnerName={data.partner?.display_name ?? null}
    />
  );
}

function Fun({ pairId, userId, partnerName }: { pairId: string; userId: string; partnerName: string | null }) {
  const queryClient = useQueryClient();
  const day = todayUtc();
  const [quizCursor, setQuizCursor] = useState<string | null>(null);
  const [wyrCursor, setWyrCursor] = useState<string | null>(null);

  const answersKey = ["fun-answers", pairId] as const;
  const challengeKey = ["fun-challenge", pairId, day] as const;

  const { data: answers = [], isLoading } = useQuery({
    queryKey: answersKey,
    queryFn: async () => {
      const { data, error } = await supabase.from("fun_answers").select("*").eq("pair_id", pairId);
      if (error) throw error;
      return data as FunAnswer[];
    },
  });

  const { data: challenge } = useQuery({
    queryKey: challengeKey,
    queryFn: async () => {
      const { data, error } = await supabase
        .from("fun_challenges")
        .select("*")
        .eq("pair_id", pairId)
        .eq("day", day)
        .maybeSingle();
      if (error) throw error;
      return (data ?? null) as FunChallenge | null;
    },
  });

  // Live sync between the two partners.
  useEffect(() => {
    const channel = supabase
      .channel(`fun:${pairId}`)
      .on(
        "postgres_changes",
        { event: "*", schema: "public", table: "fun_answers", filter: `pair_id=eq.${pairId}` },
        () => queryClient.invalidateQueries({ queryKey: answersKey }),
      )
      .on(
        "postgres_changes",
        { event: "*", schema: "public", table: "fun_challenges", filter: `pair_id=eq.${pairId}` },
        () => queryClient.invalidateQueries({ queryKey: challengeKey }),
      )
      .subscribe();
    return () => {
      supabase.removeChannel(channel);
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [pairId, queryClient, day]);

  const answer = useMutation({
    mutationFn: async (v: { activity: "quiz" | "wyr"; prompt_id: string; choice: string }) => {
      const { error } = await supabase
        .from("fun_answers")
        .upsert(
          { pair_id: pairId, user_id: userId, activity: v.activity, prompt_id: v.prompt_id, choice: v.choice },
          { onConflict: "pair_id,user_id,activity,prompt_id" },
        );
      if (error) throw error;
    },
    onSuccess: () => queryClient.invalidateQueries({ queryKey: answersKey }),
    onError: (e: Error) => toast.error(e.message),
  });

  const challengePrompt =
    CHALLENGES[Math.floor(Date.parse(`${day}T00:00:00Z`) / 86400000) % CHALLENGES.length]!;

  const complete = useMutation({
    mutationFn: async () => {
      const { error } = await supabase
        .from("fun_challenges")
        .upsert(
          {
            pair_id: pairId,
            day,
            prompt_id: challengePrompt,
            completed_by: userId,
            completed_at: new Date().toISOString(),
          },
          { onConflict: "pair_id,day" },
        );
      if (error) throw error;
    },
    onSuccess: () => queryClient.invalidateQueries({ queryKey: challengeKey }),
    onError: (e: Error) => toast.error(e.message),
  });

  const pick = (activity: "quiz" | "wyr", promptId: string, who: string) =>
    answers.find((a) => a.activity === activity && a.prompt_id === promptId && a.user_id === who)?.choice ?? null;

  const bothDone = (activity: "quiz" | "wyr", promptId: string) =>
    !!pick(activity, promptId, userId) && answers.some((a) => a.activity === activity && a.prompt_id === promptId && a.user_id !== userId);

  const quizItem = QUIZ.find((q) => q.id === quizCursor) ?? QUIZ.find((q) => !bothDone("quiz", q.id)) ?? null;
  const wyrItem = WYR.find((w) => w.id === wyrCursor) ?? WYR.find((w) => !bothDone("wyr", w.id)) ?? null;
  const quizDone = QUIZ.length - QUIZ.filter((q) => !bothDone("quiz", q.id)).length;
  const wyrDone = WYR.length - WYR.filter((w) => !bothDone("wyr", w.id)).length;
  const them = partnerName ?? "them";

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
            <p className="font-display text-xl italic leading-none">Fun</p>
            <p className={`mt-1.5 ${mono}`}>{format(new Date(), "EEEE, MMMM d")}</p>
          </div>
        </header>

        {isLoading ? (
          <p className="mt-12 text-center font-display text-lg italic text-ink-soft">Setting things up…</p>
        ) : (
          <div className="space-y-5 px-4">
            {/* Daily challenge */}
            <section className="rise card-tint rounded-[28px] bg-butter/45 p-6">
              <p className={mono}>today&rsquo;s challenge</p>
              <p className="mt-3 font-display text-xl italic leading-snug">{challengePrompt}</p>
              {challenge?.completed_at ? (
                <p className="mt-4 flex items-center gap-2 font-mono text-[10px] uppercase tracking-[0.18em] text-ink-soft">
                  <Check className="size-3.5 text-terra" />
                  done{" "}
                  {challenge.completed_by === userId ? "— you marked it" : `— marked by ${them}`}
                </p>
              ) : (
                <button
                  onClick={() => complete.mutate()}
                  disabled={complete.isPending}
                  className="mt-5 rounded-2xl bg-cream/70 px-4 py-2.5 font-mono text-[10px] uppercase tracking-[0.18em] text-ink-soft ring-1 ring-cream/60 transition-colors hover:bg-cream disabled:opacity-45"
                >
                  {complete.isPending ? "saving…" : "mark complete"}
                </button>
              )}
            </section>

            {/* Couple quiz */}
            <section className="rise card-tint rounded-[28px] bg-rose/35 p-6 [animation-delay:80ms]">
              <div className="flex items-baseline justify-between">
                <p className={mono}>couple quiz</p>
                <p className={mono}>
                  {quizDone}/{QUIZ.length}
                </p>
              </div>
              {quizItem ? (
                <QuestionCard
                  question={quizItem.question}
                  options={quizItem.options}
                  mine={pick("quiz", quizItem.id, userId)}
                  theirs={answers.find((a) => a.activity === "quiz" && a.prompt_id === quizItem.id && a.user_id !== userId)?.choice ?? null}
                  them={them}
                  pending={answer.isPending}
                  onPick={(choice) => {
                    setQuizCursor(quizItem.id);
                    answer.mutate({ activity: "quiz", prompt_id: quizItem.id, choice });
                  }}
                  onNext={() => setQuizCursor(null)}
                />
              ) : (
                <p className="mt-3 font-display text-lg italic">
                  You&rsquo;ve been through every question together. More soon.
                </p>
              )}
            </section>

            {/* Would you rather */}
            <section className="rise card-tint rounded-[28px] bg-sage/35 p-6 [animation-delay:160ms]">
              <div className="flex items-baseline justify-between">
                <p className={mono}>would you rather</p>
                <p className={mono}>
                  {wyrDone}/{WYR.length}
                </p>
              </div>
              {wyrItem ? (
                <QuestionCard
                  question="Would you rather…"
                  options={[wyrItem.a, wyrItem.b]}
                  mine={pick("wyr", wyrItem.id, userId)}
                  theirs={answers.find((a) => a.activity === "wyr" && a.prompt_id === wyrItem.id && a.user_id !== userId)?.choice ?? null}
                  them={them}
                  pending={answer.isPending}
                  onPick={(choice) => {
                    setWyrCursor(wyrItem.id);
                    answer.mutate({ activity: "wyr", prompt_id: wyrItem.id, choice });
                  }}
                  onNext={() => setWyrCursor(null)}
                />
              ) : (
                <p className="mt-3 font-display text-lg italic">That&rsquo;s all of them, for now.</p>
              )}
            </section>
          </div>
        )}
      </div>
    </div>
  );
}

function QuestionCard({
  question,
  options,
  mine,
  theirs,
  them,
  pending,
  onPick,
  onNext,
}: {
  question: string;
  options: string[];
  mine: string | null;
  theirs: string | null;
  them: string;
  pending: boolean;
  onPick: (choice: string) => void;
  onNext: () => void;
}) {
  const [revealed, setRevealed] = useState(false);
  const both = !!mine && !!theirs;
  useEffect(() => {
    setRevealed(false);
  }, [question]);

  return (
    <div>
      <p className="mt-3 font-display text-xl italic leading-snug">{question}</p>
      <div className="mt-4 space-y-2">
        {options.map((o) => {
          const isMine = mine === o;
          const isTheirs = both && theirs === o;
          return (
            <button
              key={o}
              onClick={() => onPick(o)}
              disabled={pending}
              className={`w-full rounded-2xl px-4 py-3 text-left leading-relaxed ring-1 transition-colors ${
                isMine ? "bg-cream/85 ring-terra/30" : "bg-cream/45 ring-cream/60 hover:bg-cream/70"
              } disabled:opacity-60`}
            >
              <span>{o}</span>
              {(isMine || isTheirs) && (
                <span className="ml-2 font-mono text-[9px] uppercase tracking-[0.18em] text-ink-soft">
                  {isMine ? "you" : ""}
                  {isMine && isTheirs ? " · " : ""}
                  {isTheirs ? them : ""}
                </span>
              )}
            </button>
          );
        })}
      </div>

      {!mine ? (
        <p className={`mt-4 ${mono}`}>pick one to see what they said</p>
      ) : !both ? (
        <p className={`mt-4 ${mono}`}>answered — waiting for {them}</p>
      ) : !revealed ? (
        <button
          onClick={() => setRevealed(true)}
          className="mt-4 rounded-2xl bg-cream/70 px-4 py-2.5 font-mono text-[10px] uppercase tracking-[0.18em] text-ink-soft ring-1 ring-cream/60 transition-colors hover:bg-cream"
        >
          both answered — reveal
        </button>
      ) : (
        <div className="mt-4">
          <p className="font-display text-lg italic">
            {mine === theirs ? "You both said the same thing." : `You said “${mine}”, ${them} said “${theirs}”.`}
          </p>
          <button
            onClick={onNext}
            className="mt-4 rounded-2xl bg-cream/70 px-4 py-2.5 font-mono text-[10px] uppercase tracking-[0.18em] text-ink-soft ring-1 ring-cream/60 transition-colors hover:bg-cream"
          >
            next one
          </button>
        </div>
      )}
    </div>
  );
}
