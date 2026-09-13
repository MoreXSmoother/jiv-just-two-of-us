import { createFileRoute, useNavigate, Link } from "@tanstack/react-router";
import { useEffect, useState } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { format } from "date-fns";
import { toast } from "sonner";
import { ArrowLeft, Lock } from "lucide-react";
import { supabase } from "@/integrations/supabase/client";
import { useSession } from "@/hooks/use-session";
import { fetchHome, todayUtc } from "@/lib/jiv";
import { JivLogo } from "@/components/jiv-logo";

type DailyAnswer = {
  id: string;
  pair_id: string;
  user_id: string;
  day: string;
  prompt_id: string;
  answer: string;
};



const QUESTIONS = [
  "What small thing did I do lately that you keep thinking about?",
  "Where do you feel most at home with me?",
  "What is one thing you'd like us to do more of?",
  "What did you need today that you didn't ask for?",
  "Which version of us do you love most — quiet or loud?",
  "What made you smile today?",
  "What are you looking forward to with me?",
  "What is something you've never told me about that day we met?",
  "If today had a colour, what colour was it?",
  "What do you want me to remind you of tomorrow?",
  "Which of our habits do you hope we never lose?",
  "What is one thing you're proud of us for?",
  "What song feels like us this week?",
  "What do you wish we did slower?",
];

export const Route = createFileRoute("/daily")({
  head: () => ({
    meta: [
      { title: "Daily · Jiv — Just Two of Us" },
      {
        name: "description",
        content: "One question a day and love letters kept just between the two of you.",
      },
      { property: "og:title", content: "Daily · Jiv — Just Two of Us" },
      {
        property: "og:description",
        content: "One question a day and love letters kept just between the two of you.",
      },
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary" },
    ],
  }),
  component: DailyRoute,
});

const mono = "font-mono text-[10px] uppercase tracking-[0.22em] text-ink-soft";
const chip =
  "rounded-2xl bg-cream/70 px-4 py-2.5 font-mono text-[10px] uppercase tracking-[0.18em] text-ink-soft ring-1 ring-cream/60 transition-colors hover:bg-cream disabled:opacity-45";
const field =
  "w-full rounded-2xl bg-cream/55 px-4 py-3 leading-relaxed text-ink ring-1 ring-cream/60 outline-none placeholder:text-ink-soft/70 focus:ring-terra/30";

function DailyRoute() {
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
    <Daily pairId={data.pair.id} userId={userId!} partnerName={data.partner?.display_name ?? null} />
  );
}

function Daily({
  pairId,
  userId,
  partnerName,
}: {
  pairId: string;
  userId: string;
  partnerName: string | null;
}) {
  const queryClient = useQueryClient();
  const day = todayUtc();
  const them = partnerName ?? "them";

  const promptIndex = Math.floor(Date.parse(`${day}T00:00:00Z`) / 86400000) % QUESTIONS.length;
  const promptId = `d${promptIndex}`;
  const question = QUESTIONS[promptIndex]!;

  const answersKey = ["daily-answers", pairId, day] as const;
  // Deliver any scheduled letters whose time has come (creates the alert once).
  useEffect(() => {
    void supabase.rpc("deliver_due_letters");
  }, []);

  const { data: answers = [], isLoading } = useQuery({
    queryKey: answersKey,
    queryFn: async () => {
      const { data, error } = await supabase
        .from("daily_answers")
        .select("*")
        .eq("pair_id", pairId)
        .eq("day", day);
      if (error) throw error;
      return data as DailyAnswer[];
    },
  });



  useEffect(() => {
    const channel = supabase
      .channel(`daily:${pairId}`)
      .on(
        "postgres_changes",
        { event: "*", schema: "public", table: "daily_answers", filter: `pair_id=eq.${pairId}` },
        () => queryClient.invalidateQueries({ queryKey: answersKey }),
      )
      .subscribe();
    return () => {
      supabase.removeChannel(channel);
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [pairId, queryClient, day]);

  const mine = answers.find((a) => a.user_id === userId) ?? null;
  const theirs = answers.find((a) => a.user_id !== userId) ?? null;

  const [draftAnswer, setDraftAnswer] = useState("");

  const saveAnswer = useMutation({
    mutationFn: async (text: string) => {
      const { error } = await supabase
        .from("daily_answers")
        .upsert(
          { pair_id: pairId, user_id: userId, day, prompt_id: promptId, answer: text },
          { onConflict: "pair_id,user_id,day" },
        );
      if (error) throw error;
    },
    onSuccess: () => {
      setDraftAnswer("");
      queryClient.invalidateQueries({ queryKey: answersKey });
    },
    onError: (e: Error) => toast.error(e.message),
  });



  return (
    <div className="min-h-screen paper-grain bg-paper text-ink text-sm">
      <div className="mx-auto w-full max-w-3xl pb-16">
        <header className="flex items-center justify-between px-5 pb-4 pt-6">
          <Link
            to="/"
            className="flex items-center gap-1 font-mono text-[10px] uppercase tracking-[0.15em] text-ink-soft transition-colors hover:text-terra"
          >
            <ArrowLeft className="size-3" /> home
          </Link>
          <div className="text-right">
            <p className="font-display text-xl italic leading-none">Daily</p>
            <p className={`mt-1.5 ${mono}`}>{format(new Date(), "EEEE, MMMM d")}</p>
          </div>
        </header>

        {isLoading ? (
          <p className="mt-12 text-center font-display text-lg italic text-ink-soft">Opening the page…</p>
        ) : (
          <div className="space-y-5 px-4">
            {/* Question of the day */}
            <section className="rise card-tint rounded-[28px] bg-rose/35 p-6">
              <p className={mono}>question of the day</p>
              <p className="mt-3 font-display text-xl italic leading-snug">{question}</p>

              {!mine ? (
                <div className="mt-4 space-y-3">
                  <textarea
                    value={draftAnswer}
                    onChange={(e) => setDraftAnswer(e.target.value)}
                    rows={3}
                    placeholder="Just for the two of you…"
                    className={field}
                  />
                  <button
                    onClick={() => saveAnswer.mutate(draftAnswer.trim())}
                    disabled={!draftAnswer.trim() || saveAnswer.isPending}
                    className={chip}
                  >
                    {saveAnswer.isPending ? "saving…" : "answer"}
                  </button>
                  <p className={mono}>you&rsquo;ll see {them}&rsquo;s answer once you&rsquo;ve written yours</p>
                </div>
              ) : (
                <div className="mt-4 space-y-3">
                  <div className="rounded-2xl bg-cream/70 px-4 py-3">
                    <p className={mono}>you</p>
                    <p className="mt-1.5 leading-relaxed">{mine.answer}</p>
                  </div>
                  {theirs ? (
                    <div className="rounded-2xl bg-cream/70 px-4 py-3">
                      <p className={mono}>{them}</p>
                      <p className="mt-1.5 leading-relaxed">{theirs.answer}</p>
                    </div>
                  ) : (
                    <p className={`flex items-center gap-2 ${mono}`}>
                      <Lock className="size-3" /> waiting for {them} to answer
                    </p>
                  )}
                </div>
              )}
            </section>


          </div>
        )}
      </div>


    </div>
  );
}
