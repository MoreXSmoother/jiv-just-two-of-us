import { createFileRoute, useNavigate, Link } from "@tanstack/react-router";
import { useEffect, useRef, useState } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { format, isSameDay } from "date-fns";
import { toast } from "sonner";
import { ArrowLeft, Send } from "lucide-react";
import { supabase } from "@/integrations/supabase/client";
import { useSession } from "@/hooks/use-session";
import { fetchHome } from "@/lib/jiv";
import { JivLogo } from "@/components/jiv-logo";

type Message = {
  id: string;
  pair_id: string;
  sender_id: string;
  body: string;
  created_at: string;
};

export const Route = createFileRoute("/chat")({
  head: () => ({
    meta: [
      { title: "Chat · Jiv — Just Two of Us" },
      {
        name: "description",
        content: "A private, real-time conversation just between the two of you.",
      },
      { property: "og:title", content: "Chat · Jiv — Just Two of Us" },
      {
        property: "og:description",
        content: "A private, real-time conversation just between the two of you.",
      },
    ],
  }),
  component: ChatRoute,
});

const mono = "font-mono text-[10px] uppercase tracking-[0.22em] text-ink-soft";

function ChatRoute() {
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
    <Chat
      pairId={data.pair.id}
      userId={userId!}
      partnerName={data.partner?.display_name ?? null}
    />
  );
}

function Chat({
  pairId,
  userId,
  partnerName,
}: {
  pairId: string;
  userId: string;
  partnerName: string | null;
}) {
  const queryClient = useQueryClient();
  const [draft, setDraft] = useState("");
  const bottomRef = useRef<HTMLDivElement>(null);

  const key = ["messages", pairId] as const;

  const { data: messages = [], isLoading } = useQuery({
    queryKey: key,
    queryFn: async () => {
      const { data, error } = await supabase
        .from("messages")
        .select("*")
        .eq("pair_id", pairId)
        .order("created_at", { ascending: true });
      if (error) throw error;
      return data as Message[];
    },
  });

  // Real-time sync between the two partners.
  useEffect(() => {
    const channel = supabase
      .channel(`messages:${pairId}`)
      .on(
        "postgres_changes",
        { event: "INSERT", schema: "public", table: "messages", filter: `pair_id=eq.${pairId}` },
        (payload) => {
          const incoming = payload.new as Message;
          queryClient.setQueryData<Message[]>(key, (prev) => {
            if (!prev) return [incoming];
            if (prev.some((m) => m.id === incoming.id)) return prev;
            return [...prev, incoming];
          });
        },
      )
      .subscribe();

    return () => {
      supabase.removeChannel(channel);
    };
  }, [pairId, queryClient]);

  const send = useMutation({
    mutationFn: async (body: string) => {
      const { data, error } = await supabase
        .from("messages")
        .insert({ pair_id: pairId, sender_id: userId, body })
        .select()
        .single();
      if (error) throw error;
      return data as Message;
    },
    onSuccess: (row) => {
      setDraft("");
      queryClient.setQueryData<Message[]>(key, (prev) => {
        if (!prev) return [row];
        if (prev.some((m) => m.id === row.id)) return prev;
        return [...prev, row];
      });
    },
    onError: (e: Error) => toast.error(e.message),
  });

  useEffect(() => {
    bottomRef.current?.scrollIntoView({ behavior: "smooth", block: "end" });
  }, [messages.length, send.isPending]);

  const submit = () => {
    const body = draft.trim();
    if (!body || send.isPending) return;
    send.mutate(body);
  };

  return (
    <div className="flex min-h-screen flex-col paper-grain bg-paper text-ink text-sm">
      <div className="mx-auto flex w-full max-w-3xl grow flex-col">
        <header className="flex items-center justify-between px-5 pb-4 pt-6">
          <Link
            to="/"
            className="flex items-center gap-1 font-mono text-[10px] uppercase tracking-[0.15em] text-ink-soft transition-colors hover:text-terra"
          >
            <ArrowLeft className="size-3" /> home
          </Link>
          <div className="text-right">
            <p className="font-display text-xl italic leading-none">Chat</p>
            <p className="mt-1.5 font-mono text-[10px] uppercase tracking-[0.22em] text-ink-soft">
              {partnerName ? `with ${partnerName}` : "just two of us"}
            </p>
          </div>
        </header>

        <div className="grow px-4 pb-4">
          {isLoading ? (
            <p className="mt-10 text-center font-display text-lg italic text-ink-soft">
              Opening your conversation…
            </p>
          ) : messages.length === 0 ? (
            <div className="rise card-tint mt-6 rounded-[28px] bg-butter/45 p-6 text-center">
              <p className={mono}>no words yet</p>
              <p className="mt-3 font-display text-lg italic">
                This page is only ever the two of you. Say the first thing.
              </p>
            </div>
          ) : (
            <div className="flex flex-col gap-2">
              {messages.map((m, i) => {
                const prev = messages[i - 1];
                const showDate =
                  !prev || !isSameDay(new Date(prev.created_at), new Date(m.created_at));
                const mine = m.sender_id === userId;
                return (
                  <div key={m.id}>
                    {showDate && (
                      <p className={`${mono} my-4 text-center`}>
                        {format(new Date(m.created_at), "EEEE, MMMM d")}
                      </p>
                    )}
                    <div className={`flex ${mine ? "justify-end" : "justify-start"}`}>
                      <div
                        className={`max-w-[78%] rounded-[22px] px-4 py-2.5 ring-1 ring-cream/50 ${
                          mine ? "bg-rose/45" : "bg-sage/35"
                        }`}
                      >
                        <p className="whitespace-pre-wrap break-words leading-relaxed">{m.body}</p>
                        <p className="mt-1 font-mono text-[9px] uppercase tracking-[0.18em] text-ink-soft">
                          {format(new Date(m.created_at), "h:mm a")}
                        </p>
                      </div>
                    </div>
                  </div>
                );
              })}
              {send.isPending && (
                <div className="flex justify-end">
                  <div className="max-w-[78%] rounded-[22px] bg-rose/25 px-4 py-2.5 ring-1 ring-cream/40">
                    <p className="whitespace-pre-wrap break-words leading-relaxed text-ink-soft">
                      {send.variables}
                    </p>
                    <p className="mt-1 font-mono text-[9px] uppercase tracking-[0.18em] text-ink-soft">
                      sending…
                    </p>
                  </div>
                </div>
              )}
            </div>
          )}
          <div ref={bottomRef} />
        </div>

        <div className="sticky bottom-0 bg-paper/90 px-4 pb-5 pt-3 backdrop-blur-[2px]">
          <form
            onSubmit={(e) => {
              e.preventDefault();
              submit();
            }}
            className="flex items-end gap-2"
          >
            <input
              value={draft}
              onChange={(e) => setDraft(e.target.value)}
              placeholder="Write something to them…"
              className="grow rounded-2xl bg-cream/60 px-4 py-3 font-display text-base italic outline-none ring-1 ring-cream/50 placeholder:text-ink-soft focus:bg-cream/80"
            />
            <button
              type="submit"
              disabled={!draft.trim() || send.isPending}
              aria-label="Send message"
              className="rounded-2xl bg-butter/80 p-3 ring-1 ring-cream/60 transition-colors hover:bg-butter disabled:opacity-45"
            >
              <Send className="size-4 text-ink-soft" />
            </button>
          </form>
        </div>
      </div>
    </div>
  );
}
