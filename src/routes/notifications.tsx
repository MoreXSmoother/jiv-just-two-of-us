import { createFileRoute, useNavigate, Link } from "@tanstack/react-router";
import { useEffect } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { format, isToday, isYesterday, parseISO } from "date-fns";
import { ArrowLeft, Bell } from "lucide-react";
import { supabase } from "@/integrations/supabase/client";
import { useSession } from "@/hooks/use-session";
import { fetchHome } from "@/lib/jiv";
import { JivLogo } from "@/components/jiv-logo";

type Notification = {
  id: string;
  kind: string;
  title: string;
  body: string | null;
  link: string | null;
  read_at: string | null;
  created_at: string;
};

export const Route = createFileRoute("/notifications")({
  head: () => ({
    meta: [
      { title: "Notifications · Jiv — Just Two of Us" },
      { name: "description", content: "Everything your person has been up to, kept quietly in one place." },
      { property: "og:title", content: "Notifications · Jiv — Just Two of Us" },
      { property: "og:description", content: "Everything your person has been up to, kept quietly in one place." },
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary" },
    ],
  }),
  component: NotificationsRoute,
});

const mono = "font-mono text-[10px] uppercase tracking-[0.22em] text-ink-soft";

function NotificationsRoute() {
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

  return <Notifications pairId={data.pair.id} userId={userId!} />;
}

function dayLabel(iso: string) {
  const d = parseISO(iso);
  if (isToday(d)) return "Today";
  if (isYesterday(d)) return "Yesterday";
  return format(d, "EEEE, d MMMM");
}

function Notifications({ pairId, userId }: { pairId: string; userId: string }) {
  const queryClient = useQueryClient();
  const key = ["notifications", userId] as const;

  const { data: items = [], isLoading } = useQuery({
    queryKey: key,
    queryFn: async () => {
      await supabase.rpc("ensure_date_reminders");
      const { data, error } = await supabase
        .from("notifications")
        .select("id, kind, title, body, link, read_at, created_at")
        .order("created_at", { ascending: false })
        .limit(200);
      if (error) throw error;
      return data as Notification[];
    },
  });

  useEffect(() => {
    const channel = supabase
      .channel(`notifications:${userId}`)
      .on(
        "postgres_changes",
        { event: "*", schema: "public", table: "notifications", filter: `recipient_id=eq.${userId}` },
        () => queryClient.invalidateQueries({ queryKey: key }),
      )
      .subscribe();
    return () => {
      supabase.removeChannel(channel);
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [userId, pairId, queryClient]);

  const markRead = useMutation({
    mutationFn: async (id: string) => {
      const { error } = await supabase
        .from("notifications")
        .update({ read_at: new Date().toISOString() })
        .eq("id", id)
        .is("read_at", null);
      if (error) throw error;
    },
    onSuccess: () => queryClient.invalidateQueries({ queryKey: key }),
  });

  const markAll = useMutation({
    mutationFn: async () => {
      const { error } = await supabase
        .from("notifications")
        .update({ read_at: new Date().toISOString() })
        .eq("recipient_id", userId)
        .is("read_at", null);
      if (error) throw error;
    },
    onSuccess: () => queryClient.invalidateQueries({ queryKey: key }),
  });

  const unread = items.filter((n) => !n.read_at).length;

  const groups: { label: string; rows: Notification[] }[] = [];
  for (const n of items) {
    const label = dayLabel(n.created_at);
    const last = groups[groups.length - 1];
    if (last && last.label === label) last.rows.push(n);
    else groups.push({ label, rows: [n] });
  }

  return (
    <div className="min-h-screen paper-grain bg-paper text-ink text-sm">
      <div className="mx-auto w-full max-w-3xl pb-16">
        <header className="flex items-end justify-between px-5 pb-5 pt-6">
          <div className="rise">
            <Link to="/" className={`inline-flex items-center gap-1 ${mono} hover:text-ink`}>
              <ArrowLeft className="size-3" /> home
            </Link>
            <p className="mt-2 font-display text-2xl italic leading-none">Notifications</p>
            <p className={`mt-1.5 ${mono}`}>
              {unread > 0 ? `${unread} unread` : "all caught up"}
            </p>
          </div>
          {unread > 0 && (
            <button
              type="button"
              onClick={() => markAll.mutate()}
              disabled={markAll.isPending}
              className={`rounded-full bg-cream/60 px-3 py-1.5 ring-1 ring-cream/50 transition-colors hover:bg-cream ${mono} disabled:opacity-60`}
            >
              mark all read
            </button>
          )}
        </header>

        <main className="space-y-6 px-5">
          {isLoading && <p className={mono}>loading…</p>}

          {!isLoading && items.length === 0 && (
            <div className="rise rounded-3xl bg-cream/50 p-8 text-center ring-1 ring-cream/60">
              <Bell className="mx-auto size-5 text-ink-soft" />
              <p className="mt-3 font-display text-xl italic">Nothing yet</p>
              <p className="mt-1.5 text-ink-soft">
                When your person writes, shares or plans something, it will land here.
              </p>
            </div>
          )}

          {groups.map((group) => (
            <section key={group.label} className="space-y-2.5">
              <p className={mono}>{group.label}</p>
              {group.rows.map((n) => {
                const inner = (
                  <div
                    className={`rounded-2xl p-4 text-left ring-1 transition-colors ${
                      n.read_at
                        ? "bg-cream/40 ring-cream/50"
                        : "bg-rose-soft/60 ring-rose-soft"
                    }`}
                  >
                    <div className="flex items-start justify-between gap-3">
                      <p className="font-display text-lg italic leading-tight">{n.title}</p>
                      <span className={`${mono} shrink-0 pt-1`}>
                        {format(parseISO(n.created_at), "HH:mm")}
                      </span>
                    </div>
                    {n.body && <p className="mt-1 text-ink-soft">{n.body}</p>}
                    {!n.read_at && (
                      <span className={`mt-2 inline-block ${mono} text-ink`}>unread</span>
                    )}
                  </div>
                );

                const onOpen = () => {
                  if (!n.read_at) markRead.mutate(n.id);
                };

                return n.link ? (
                  <Link
                    key={n.id}
                    to={n.link}
                    onClick={onOpen}
                    aria-label={`Open ${n.title}`}
                    className="block"
                  >
                    {inner}
                  </Link>
                ) : (
                  <button key={n.id} type="button" onClick={onOpen} className="block w-full">
                    {inner}
                  </button>
                );
              })}
            </section>
          ))}
        </main>
      </div>
    </div>
  );
}
