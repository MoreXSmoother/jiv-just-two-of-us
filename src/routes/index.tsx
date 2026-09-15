import { createFileRoute, useNavigate, Link } from "@tanstack/react-router";
import { useEffect, useRef, useState } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { format, differenceInCalendarDays, formatDistanceToNowStrict } from "date-fns";
import { toast } from "sonner";
import {
  Bell,
  CalendarDays,
  Copy,
  Droplet,
  Feather,
  Heart,
  ImagePlus,
  LineChart,
  Mail,
  MessageCircle,
  LogOut,
  Pencil,
  Plus,
  Sparkles,
  Trash2,
  UserRound,
  X,
} from "lucide-react";
import { supabase } from "@/integrations/supabase/client";
import { useSession } from "@/hooks/use-session";
import { fetchHome, MOOD_OPTIONS, todayUtc, type HomeData } from "@/lib/jiv";
import { Dialog, DialogContent, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { JivLogo } from "@/components/jiv-logo";
import { DefaultAvatar } from "@/components/default-avatar";

export const Route = createFileRoute("/")({
  head: () => ({
    meta: [
      { title: "Jiv — Just Two of Us" },
      {
        name: "description",
        content:
          "Your private space for two: love notes, shared memories, mood check-ins, and a countdown to the next date.",
      },
      { property: "og:title", content: "Jiv — Just Two of Us" },
      {
        property: "og:description",
        content:
          "Your private space for two: love notes, shared memories, mood check-ins, and a countdown to the next date.",
      },
    ],
  }),
  component: Index,
});

function Index() {
  const navigate = useNavigate();
  const session = useSession();
  const userId = session?.user.id;

  useEffect(() => {
    if (session === null) navigate({ to: "/auth" });
  }, [session, navigate]);

  const { data, isLoading, isFetching } = useQuery({
    queryKey: ["home", userId],
    queryFn: () => fetchHome(userId!),
    enabled: !!userId,
  });

  useEffect(() => {
    // Wait for any in-flight refetch: a stale cache entry from before pairing
    // must not bounce a freshly paired user back to onboarding.
    if (data && !data.pair && !isFetching) navigate({ to: "/onboarding" });
  }, [data, isFetching, navigate]);

  if (session === undefined || isLoading || !data || !data.pair) {
    return (
      <div className="flex min-h-screen items-center justify-center bg-paper">
        <JivLogo className="h-24 w-24 object-contain opacity-50" />
      </div>
    );
  }

  return <Journal data={data} userId={userId!} />;
}

/* ---------- small helpers ---------- */

const mono = "font-mono text-[10px] uppercase tracking-[0.22em] text-ink-soft";

function daysTogether(since: string | null): number | null {
  if (!since) return null;
  const d = differenceInCalendarDays(new Date(), new Date(since + "T00:00:00"));
  return d >= 0 ? d : null;
}

function daysUntil(iso: string | null): number | null {
  if (!iso) return null;
  return differenceInCalendarDays(new Date(iso), new Date());
}

/* ---------- main journal ---------- */

function Journal({ data, userId }: { data: HomeData; userId: string }) {
  const queryClient = useQueryClient();
  const { partner, notes, moods, memories } = data;
  const profile = data.profile!;
  const pair = data.pair!;

  const invalidate = () => queryClient.invalidateQueries({ queryKey: ["home", userId] });

  const myMood = moods.find((m) => m.user_id === userId) ?? null;
  const partnerMood = partner ? (moods.find((m) => m.user_id === partner.id) ?? null) : null;
  const latestNote = notes.find((n) => n.author_id !== userId) ?? notes[0] ?? null;
  const together = daysTogether(pair.together_since);
  const inDays = daysUntil(pair.next_date_at);

  const [noteDraft, setNoteDraft] = useState("");
  const [dateOpen, setDateOpen] = useState(false);
  const [memoryOpen, setMemoryOpen] = useState(false);

  const sendNote = useMutation({
    mutationFn: async (body: string) => {
      const { error } = await supabase
        .from("notes")
        .insert({ pair_id: pair.id, author_id: userId, body });
      if (error) throw error;
    },
    onSuccess: () => {
      setNoteDraft("");
      invalidate();
    },
    onError: (e) => toast.error(e.message),
  });

  const setMood = useMutation({
    mutationFn: async (mood: string) => {
      const { error } = await supabase
        .from("moods")
        .upsert(
          { pair_id: pair.id, user_id: userId, day: todayUtc(), mood },
          { onConflict: "user_id,day" },
        );
      if (error) throw error;
    },
    onSuccess: invalidate,
    onError: (e) => toast.error(e.message),
  });

  const deleteNote = useMutation({
    mutationFn: async (id: string) => {
      const { error } = await supabase.from("notes").delete().eq("id", id);
      if (error) throw error;
    },
    onSuccess: invalidate,
  });

  const deleteMemory = useMutation({
    mutationFn: async (id: string) => {
      const { error } = await supabase.from("memories").delete().eq("id", id);
      if (error) throw error;
    },
    onSuccess: invalidate,
  });

  async function signOut() {
    await supabase.auth.signOut();
  }

  const partnerName = partner?.display_name ?? "your person";

  return (
    <div className="min-h-screen paper-grain bg-paper text-ink text-sm">
      <div className="mx-auto w-full max-w-3xl">
        {/* Header */}
        <header className="flex flex-col gap-4 px-4 pb-5 pt-[max(1.5rem,env(safe-area-inset-top))] sm:px-5 sm:pb-5 sm:pt-6 lg:flex-row lg:items-end lg:justify-between">
          <div className="rise">
            <JivLogo className="h-10 w-10 text-ink" />
            <p className="mt-1.5 font-mono text-[10px] uppercase tracking-[0.25em] text-ink-soft">
              just two of us
            </p>
            <div className="mt-2 flex flex-wrap gap-2">
              <Link
                to="/chat"
                className="inline-flex items-center gap-1 rounded-full bg-cream/60 px-3 py-1.5 font-mono text-[10px] uppercase tracking-[0.18em] text-ink-soft ring-1 ring-cream/50 transition-colors hover:bg-cream"
              >
                <MessageCircle className="size-3" /> chat
              </Link>
              <Link
                to="/daily"
                className="inline-flex items-center gap-1 rounded-full bg-cream/60 px-3 py-1.5 font-mono text-[10px] uppercase tracking-[0.18em] text-ink-soft ring-1 ring-cream/50 transition-colors hover:bg-cream"
              >
                <Feather className="size-3" /> daily
              </Link>
              <Link
                to="/fun"
                className="inline-flex items-center gap-1 rounded-full bg-cream/60 px-3 py-1.5 font-mono text-[10px] uppercase tracking-[0.18em] text-ink-soft ring-1 ring-cream/50 transition-colors hover:bg-cream"
              >
                <Sparkles className="size-3" /> fun
              </Link>

              <Link
                to="/plans"
                className="inline-flex items-center gap-1 rounded-full bg-cream/60 px-3 py-1.5 font-mono text-[10px] uppercase tracking-[0.18em] text-ink-soft ring-1 ring-cream/50 transition-colors hover:bg-cream"
              >
                <CalendarDays className="size-3" /> plans
              </Link>
              <Link
                to="/love-letters"
                className="inline-flex items-center gap-1 rounded-full bg-cream/60 px-3 py-1.5 font-mono text-[10px] uppercase tracking-[0.18em] text-ink-soft ring-1 ring-cream/50 transition-colors hover:bg-cream"
              >
                <Mail className="size-3" /> love letters
              </Link>
              <Link
                to="/us"
                className="inline-flex items-center gap-1 rounded-full bg-cream/60 px-3 py-1.5 font-mono text-[10px] uppercase tracking-[0.18em] text-ink-soft ring-1 ring-cream/50 transition-colors hover:bg-cream"
              >
                <Heart className="size-3" /> us
              </Link>
              <Link
                to="/insights"
                className="inline-flex items-center gap-1 rounded-full bg-cream/60 px-3 py-1.5 font-mono text-[10px] uppercase tracking-[0.18em] text-ink-soft ring-1 ring-cream/50 transition-colors hover:bg-cream"
              >
                <LineChart className="size-3" /> insights
              </Link>
              <Link
                to="/moments"
                className="inline-flex items-center gap-1 rounded-full bg-rose/35 px-3 py-1.5 font-mono text-[10px] uppercase tracking-[0.18em] text-ink-soft ring-1 ring-cream/50 transition-colors hover:bg-rose/50"
              >
                <Sparkles className="size-3" /> moments
              </Link>
              <CycleNavLink userId={userId} />
              <NotificationsNavLink />

              <Link
                to="/profile"
                className="inline-flex items-center gap-1 rounded-full bg-cream/60 px-3 py-1.5 font-mono text-[10px] uppercase tracking-[0.18em] text-ink-soft ring-1 ring-cream/50 transition-colors hover:bg-cream"
              >
                <UserRound className="size-3" /> you
              </Link>
            </div>
          </div>
          <div className="rise text-left lg:text-right [animation-delay:80ms]">
            <p className="font-display text-lg italic leading-tight">
              {profile.display_name} &amp; {partner?.display_name ?? "…"}
            </p>
            {together !== null && (
              <>
                <p className="mt-1 font-mono text-[10px] uppercase tracking-[0.18em] text-ink-soft">
                  together
                </p>
                <p className="mt-0.5 font-display text-3xl font-semibold leading-none">
                  {together}{" "}
                  <span className="text-base font-medium italic text-ink-soft">days</span>
                </p>
              </>
            )}
          </div>
        </header>

        {/* Waiting for partner */}
        {!partner && (
          <section className="rise px-4 [animation-delay:120ms]">
            <div className="card-tint rounded-[28px] bg-butter/50 p-5">
              <p className={mono}>waiting for your person</p>
              <p className="mt-2 font-display text-lg italic leading-snug">
                Share this private code — it works exactly once, for one heart.
              </p>
              <button
                onClick={() => {
                  navigator.clipboard.writeText(pair.invite_code);
                  toast.success("Invite code copied");
                }}
                className="mt-3 flex w-full items-center justify-center gap-2 rounded-2xl bg-cream/70 py-3 ring-1 ring-line transition-colors hover:bg-cream"
              >
                <span className="font-mono text-sm uppercase tracking-[0.35em]">
                  {pair.invite_code}
                </span>
                <Copy className="size-4 text-ink-soft" />
              </button>
            </div>
          </section>
        )}

        {/* Next date countdown */}
        <section className="rise mt-4 px-4 [animation-delay:140ms]">
          <div className="card-tint relative overflow-hidden rounded-[28px] bg-rose/35 p-5">
            <div className="absolute -right-6 -top-8 size-28 rounded-full bg-butter/50 blur-2xl" />
            <div className="relative flex items-center justify-between">
              <p className={mono}>{pair.next_date_at ? "next date · in" : "plan your next date"}</p>
              <button
                onClick={() => setDateOpen(true)}
                aria-label="Edit next date"
                className="rounded-full bg-cream/60 p-2 ring-1 ring-cream/50 transition-colors hover:bg-cream"
              >
                <Pencil className="size-3.5 text-ink-soft" />
              </button>
            </div>
            {pair.next_date_at ? (
              <>
                <div className="relative mt-2 flex items-end gap-4">
                  <p className="font-display text-5xl font-semibold leading-none">
                    {inDays !== null && inDays >= 0 ? inDays : 0}
                  </p>
                  <p className="pb-1 font-display text-2xl italic leading-none text-ink-soft">
                    {inDays === 1 ? "day" : "days"}
                  </p>
                </div>
                <p className="relative mt-3 font-display text-lg italic">
                  {format(new Date(pair.next_date_at), "EEEE, MMMM d")}
                  {pair.next_date_title ? ` · ${pair.next_date_title}` : ""}
                </p>
                {pair.next_date_note && (
                  <div className="relative mt-3 flex items-center gap-2">
                    <span className="size-2 rounded-full bg-terra" />
                    <span className="font-mono text-[10px] uppercase tracking-[0.15em] text-ink-soft">
                      {format(new Date(pair.next_date_at), "h:mm a")} · {pair.next_date_note}
                    </span>
                  </div>
                )}
              </>
            ) : (
              <p className="relative mt-3 font-display text-lg italic text-ink-soft">
                Tap the pencil to mark the next evening that belongs to you two.
              </p>
            )}
          </div>
        </section>

        {/* Mood check-in */}
        <section className="rise mt-4 px-4 [animation-delay:200ms]">
          <div className="card-tint rounded-[28px] bg-sage/30 p-5">
            <div className="flex items-center justify-between">
              <p className={mono}>today's mood</p>
              <p className="font-mono text-[10px] text-ink-soft">{format(new Date(), "h:mm a")}</p>
            </div>

            <div className="mt-4">
              <p className="font-display text-base italic">{profile.display_name} — you</p>
              <div className="mt-2 flex gap-2">
                {MOOD_OPTIONS.map((m) => (
                  <button
                    key={m}
                    onClick={() => setMood.mutate(m)}
                    className={`grow rounded-2xl py-2.5 text-xs ring-1 transition-colors ${
                      myMood?.mood === m
                        ? "bg-butter/80 font-semibold ring-cream/60"
                        : "bg-cream/55 font-medium ring-cream/50 hover:bg-cream/70"
                    }`}
                  >
                    {m}
                  </button>
                ))}
              </div>
            </div>

            {partner ? (
              <div className="mt-4 flex items-center gap-3 rounded-2xl bg-cream/45 p-3 ring-1 ring-cream/50">
                <img
                  src={partner.avatar_url ?? undefined}
                  alt={partner.display_name}
                  width={512}
                  height={512}
                  loading="lazy"
                  className={`size-11 shrink-0 rounded-full object-cover outline-1 -outline-offset-1 outline-ink/5 ${partner.avatar_url ? "" : "hidden"}`}
                />
                {!partner.avatar_url && (
                  <div className="size-11 shrink-0 overflow-hidden rounded-full">
                    <DefaultAvatar gender={partner.gender} />
                  </div>
                )}
                <div>
                  <p className="font-mono text-[9px] uppercase tracking-[0.18em] text-ink-soft">
                    {partner.display_name} · today
                  </p>
                  <p className="mt-0.5 font-display text-base italic">
                    {partnerMood
                      ? `${partnerMood.mood}${partnerMood.note ? ` — ${partnerMood.note}` : ""}`
                      : "hasn't checked in yet"}
                  </p>
                </div>
              </div>
            ) : null}
          </div>
        </section>

        {/* Latest note */}
        {latestNote && (
          <section className="rise mt-4 px-4 [animation-delay:260ms]">
            <div className="card-tint rounded-[24px] bg-butter/45 p-5">
              <div className="flex items-center justify-between">
                <p className={mono}>
                  latest note · from {latestNote.author_id === userId ? "you" : partnerName}
                </p>
                {latestNote.author_id === userId && (
                  <button
                    onClick={() => deleteNote.mutate(latestNote.id)}
                    aria-label="Delete note"
                    className="rounded-full p-1 text-ink-soft transition-colors hover:text-terra"
                  >
                    <Trash2 className="size-3.5" />
                  </button>
                )}
              </div>
              <p className="mt-2 font-display text-[22px] italic leading-snug">{latestNote.body}</p>
              <p className="mt-3 font-mono text-[10px] text-ink-soft">
                {format(new Date(latestNote.created_at), "MMM d · h:mm a")}
              </p>
            </div>
          </section>
        )}

        {/* Memories */}
        <section className="rise mt-6 px-4 [animation-delay:320ms]">
          <div className="flex items-center justify-between">
            <Link
              to="/memories"
              className="font-display text-xl italic transition-colors hover:text-terra"
            >
              Memories
            </Link>
            <div className="flex items-center gap-2">
              <Link
                to="/memories"
                className="rounded-full bg-cream/60 px-3 py-1.5 font-mono text-[10px] uppercase tracking-[0.15em] text-ink-soft ring-1 ring-line transition-colors hover:bg-cream"
              >
                see all
              </Link>
              <button
                onClick={() => setMemoryOpen(true)}
                className="flex items-center gap-1.5 rounded-full bg-cream/60 px-3 py-1.5 font-mono text-[10px] uppercase tracking-[0.15em] text-ink-soft ring-1 ring-line transition-colors hover:bg-cream"
              >
                <Plus className="size-3" /> tuck one in
              </button>
            </div>
          </div>
          <p className="mt-1 font-mono text-[10px] uppercase tracking-[0.18em] text-ink-soft">
            tucked between pages
          </p>

          <div className="mt-4 grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-3">
            {memories.length === 0 && (
              <p className="rounded-2xl bg-cream/45 p-5 text-center font-display text-base italic text-ink-soft ring-1 ring-cream/50">
                No pages yet — add the first photograph you never want to lose.
              </p>
            )}
            {memories.map((m) => (
              <div key={m.id} className="flex items-start gap-3">
                <div className="w-16 shrink-0 pt-2">
                  <p className="font-mono text-[10px] text-ink-soft">
                    {format(new Date(m.happened_on + "T00:00:00"), "MMM")}
                  </p>
                  <p className="font-display text-lg font-semibold leading-none">
                    {format(new Date(m.happened_on + "T00:00:00"), "d")}
                  </p>
                </div>
                <div className="card-tint flex-1 rounded-2xl bg-cream/45 p-2.5">
                  {m.photo_url && m.media_type === "video" ? (
                    <video
                      src={m.photo_url}
                      controls
                      playsInline
                      preload="metadata"
                      className="aspect-square w-full rounded-xl object-cover outline-1 -outline-offset-1 outline-ink/5"
                    />
                  ) : m.photo_url ? (
                    <img
                      src={m.photo_url}
                      alt={m.title}
                      width={1024}
                      height={1024}
                      loading="lazy"
                      className="aspect-square w-full rounded-xl object-cover outline-1 -outline-offset-1 outline-ink/5"
                    />
                  ) : null}
                  <div className="mt-2.5 flex items-start justify-between gap-2">
                    <div>
                      <p className="font-display text-base italic">{m.title}</p>
                      {m.caption && (
                        <p className="mt-0.5 font-mono text-[10px] text-ink-soft">{m.caption}</p>
                      )}
                    </div>
                    {m.author_id === userId && (
                      <button
                        onClick={() => deleteMemory.mutate(m.id)}
                        aria-label="Delete memory"
                        className="rounded-full p-1 text-ink-soft transition-colors hover:text-terra"
                      >
                        <Trash2 className="size-3.5" />
                      </button>
                    )}
                  </div>
                </div>
              </div>
            ))}
          </div>
        </section>

        {/* Compose note */}
        <section className="rise mt-6 px-4 [animation-delay:380ms]">
          <div className="card-tint rounded-[26px] bg-cream/50 p-4">
            <p className={mono}>leave a note for {partnerName}</p>
            <form
              className="mt-2.5 flex items-center gap-3"
              onSubmit={(e) => {
                e.preventDefault();
                if (noteDraft.trim()) sendNote.mutate(noteDraft.trim());
              }}
            >
              <input
                value={noteDraft}
                onChange={(e) => setNoteDraft(e.target.value)}
                placeholder="a few words, no rush…"
                className="flex-1 rounded-2xl bg-paper/70 px-4 py-3 font-display text-base italic text-ink ring-1 ring-line placeholder:text-ink-soft/70 focus:outline-none focus:ring-terra"
              />
              <button
                type="submit"
                disabled={sendNote.isPending || !noteDraft.trim()}
                className="rounded-2xl bg-terra px-5 py-3 text-sm font-medium text-paper transition-colors hover:bg-terra/90 disabled:opacity-60"
              >
                Send
              </button>
            </form>
          </div>
        </section>

        {/* Footer */}
        <footer className="flex items-center justify-center gap-4 px-5 py-7">
          <p className="font-mono text-[10px] uppercase tracking-[0.25em] text-ink-soft">
            two · private · always
          </p>
          <button
            onClick={signOut}
            className="flex items-center gap-1 font-mono text-[10px] uppercase tracking-[0.15em] text-ink-soft transition-colors hover:text-terra"
          >
            <LogOut className="size-3" /> step out
          </button>
        </footer>
      </div>

      <NextDateDialog open={dateOpen} onOpenChange={setDateOpen} pair={pair} onSaved={invalidate} />
      <MemoryDialog
        open={memoryOpen}
        onOpenChange={setMemoryOpen}
        pairId={pair.id}
        userId={userId}
        onSaved={invalidate}
      />
    </div>
  );
}

/* ---------- next date dialog ---------- */

function NextDateDialog({
  open,
  onOpenChange,
  pair,
  onSaved,
}: {
  open: boolean;
  onOpenChange: (v: boolean) => void;
  pair: NonNullable<HomeData["pair"]>;
  onSaved: () => void;
}) {
  const [when, setWhen] = useState("");
  const [title, setTitle] = useState("");
  const [note, setNote] = useState("");
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    if (open) {
      setWhen(pair.next_date_at ? format(new Date(pair.next_date_at), "yyyy-MM-dd'T'HH:mm") : "");
      setTitle(pair.next_date_title ?? "");
      setNote(pair.next_date_note ?? "");
    }
  }, [open, pair]);

  async function save(e: React.FormEvent) {
    e.preventDefault();
    setBusy(true);
    const { error } = await supabase
      .from("pairs")
      .update({
        next_date_at: when ? new Date(when).toISOString() : null,
        next_date_title: title || null,
        next_date_note: note || null,
      })
      .eq("id", pair.id);
    setBusy(false);
    if (error) {
      toast.error(error.message);
      return;
    }
    onSaved();
    onOpenChange(false);
  }

  const inputCls =
    "w-full rounded-2xl bg-paper/70 px-4 py-2.5 text-sm text-ink ring-1 ring-line focus:outline-none focus:ring-terra";

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="rounded-[24px] bg-paper">
        <DialogHeader>
          <DialogTitle className="font-display text-xl italic">The next date</DialogTitle>
        </DialogHeader>
        <form onSubmit={save} className="space-y-3">
          <input
            className={inputCls}
            type="datetime-local"
            value={when}
            onChange={(e) => setWhen(e.target.value)}
          />
          <input
            className={inputCls}
            placeholder="supper at our table"
            value={title}
            onChange={(e) => setTitle(e.target.value)}
          />
          <input
            className={inputCls}
            placeholder="a small note — who's driving?"
            value={note}
            onChange={(e) => setNote(e.target.value)}
          />
          <button
            type="submit"
            disabled={busy}
            className="w-full rounded-2xl bg-terra py-2.5 text-sm font-medium text-paper transition-colors hover:bg-terra/90 disabled:opacity-60"
          >
            {busy ? "Saving…" : "Mark it"}
          </button>
        </form>
      </DialogContent>
    </Dialog>
  );
}

/* ---------- memory dialog ---------- */

function MemoryDialog({
  open,
  onOpenChange,
  pairId,
  userId,
  onSaved,
}: {
  open: boolean;
  onOpenChange: (v: boolean) => void;
  pairId: string;
  userId: string;
  onSaved: () => void;
}) {
  const fileRef = useRef<HTMLInputElement>(null);
  const [file, setFile] = useState<File | null>(null);
  const [preview, setPreview] = useState<string | null>(null);
  const [title, setTitle] = useState("");
  const [caption, setCaption] = useState("");
  const [when, setWhen] = useState(todayUtc());
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    if (!open) {
      setFile(null);
      setPreview(null);
      setTitle("");
      setCaption("");
      setWhen(todayUtc());
    }
  }, [open]);

  function pick(f: File | undefined) {
    if (!f) return;
    if (!f.type.startsWith("image/")) {
      toast.error("Choose a photo");
      return;
    }
    setFile(f);
    setPreview(URL.createObjectURL(f));
  }

  async function save(e: React.FormEvent) {
    e.preventDefault();
    if (!title.trim()) {
      toast.error("Give it a title");
      return;
    }
    setBusy(true);
    try {
      let photo_path: string | null = null;
      if (file) {
        const ext = file.name.split(".").pop() ?? "jpg";
        photo_path = `${pairId}/${crypto.randomUUID()}.${ext}`;
        const { error: upErr } = await supabase.storage.from("memories").upload(photo_path, file);
        if (upErr) throw upErr;
      }
      const { error } = await supabase.from("memories").insert({
        pair_id: pairId,
        author_id: userId,
        title: title.trim(),
        caption: caption.trim() || null,
        photo_path,
        happened_on: when,
      });
      if (error) throw error;
      onSaved();
      onOpenChange(false);
      toast.success("Tucked between the pages");
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Something went wrong");
    } finally {
      setBusy(false);
    }
  }

  const inputCls =
    "w-full rounded-2xl bg-paper/70 px-4 py-2.5 text-sm text-ink ring-1 ring-line focus:outline-none focus:ring-terra";

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="rounded-[24px] bg-paper">
        <DialogHeader>
          <DialogTitle className="font-display text-xl italic">A memory to keep</DialogTitle>
        </DialogHeader>
        <form onSubmit={save} className="space-y-3">
          <button
            type="button"
            onClick={() => fileRef.current?.click()}
            className="relative flex aspect-[4/3] w-full items-center justify-center overflow-hidden rounded-2xl bg-paper-2 ring-1 ring-line transition-colors hover:bg-paper-2/70"
          >
            {preview ? (
              <>
                <img
                  src={preview}
                  alt="Chosen memory"
                  className="absolute inset-0 h-full w-full object-cover"
                />
                <span className="absolute right-2 top-2 rounded-full bg-paper/80 p-1.5">
                  <X className="size-3.5 text-ink" />
                </span>
              </>
            ) : (
              <span className="flex flex-col items-center gap-2 text-ink-soft">
                <ImagePlus className="size-6" />
                <span className="font-mono text-[10px] uppercase tracking-[0.2em]">
                  add a photo
                </span>
              </span>
            )}
          </button>
          <input
            ref={fileRef}
            type="file"
            accept="image/*"
            className="hidden"
            onChange={(e) => pick(e.target.files?.[0])}
          />
          <input
            className={inputCls}
            placeholder="first coffee run, 6:12 am"
            value={title}
            onChange={(e) => setTitle(e.target.value)}
          />
          <input
            className={inputCls}
            placeholder="a small caption"
            value={caption}
            onChange={(e) => setCaption(e.target.value)}
          />
          <input
            className={inputCls}
            type="date"
            value={when}
            onChange={(e) => setWhen(e.target.value)}
          />
          <button
            type="submit"
            disabled={busy}
            className="w-full rounded-2xl bg-terra py-2.5 text-sm font-medium text-paper transition-colors hover:bg-terra/90 disabled:opacity-60"
          >
            {busy ? "Tucking in…" : "Tuck it away"}
          </button>
        </form>
      </DialogContent>
    </Dialog>
  );
}

function NotificationsNavLink() {
  const { data: unread = 0 } = useQuery({
    queryKey: ["notifications-unread"],
    queryFn: async () => {
      const { count, error } = await supabase
        .from("notifications")
        .select("id", { count: "exact", head: true })
        .is("read_at", null);
      if (error) throw error;
      return count ?? 0;
    },
    refetchInterval: 30000,
  });

  return (
    <Link
      to="/notifications"
      className="inline-flex items-center gap-1 rounded-full bg-cream/60 px-3 py-1.5 font-mono text-[10px] uppercase tracking-[0.18em] text-ink-soft ring-1 ring-cream/50 transition-colors hover:bg-cream"
    >
      <Bell className="size-3" /> alerts
      {unread > 0 && (
        <span className="ml-0.5 inline-flex min-w-4 items-center justify-center rounded-full bg-rose-soft px-1 py-0.5 text-ink">
          {unread > 99 ? "99+" : unread}
        </span>
      )}
    </Link>
  );
}

/** Cycle is hers by default; her person only sees a link once she shares. */
function CycleNavLink({ userId }: { userId: string }) {
  const { data } = useQuery({
    queryKey: ["cycle-nav", userId],
    enabled: !!userId,
    queryFn: async () => {
      const [me, shared] = await Promise.all([
        supabase.from("profiles").select("gender").eq("id", userId).maybeSingle(),
        supabase.rpc("partner_cycle_summary"),
      ]);
      return {
        gender: (me.data?.gender ?? null) as string | null,
        shared: ((shared.data ?? []) as unknown[]).length > 0,
      };
    },
  });

  if (!data) return null;
  const mine = data.gender === "female";
  if (!mine && !data.shared) return null;

  return (
    <Link
      to="/cycle"
      className="inline-flex items-center gap-1 rounded-full bg-cream/60 px-3 py-1.5 font-mono text-[10px] uppercase tracking-[0.18em] text-ink-soft ring-1 ring-cream/50 transition-colors hover:bg-cream"
    >
      <Droplet className="size-3" /> {mine ? "cycle" : "their cycle"}
    </Link>
  );
}
