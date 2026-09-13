import { createFileRoute, useNavigate } from "@tanstack/react-router";
import { useEffect, useMemo, useState } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { format, formatDistanceToNowStrict, parseISO } from "date-fns";
import { toast } from "sonner";
import { ArrowLeft, CalendarHeart, Clock3, Heart, LockKeyhole, Mail, Plus, Trash2 } from "lucide-react";
import { supabase } from "@/integrations/supabase/client";
import { useSession } from "@/hooks/use-session";
import { fetchHome } from "@/lib/jiv";
import { JivLogo } from "@/components/jiv-logo";

export const Route = createFileRoute("/love-letters")({
  head: () => ({ meta: [{ title: "Love Letters · Jiv" }] }),
  component: LoveLettersRoute,
});

type Letter = {
  id: string;
  pair_id: string;
  sender_id: string | null;
  author_id: string | null;
  title: string;
  body: string;
  deliver_at: string | null;
  is_draft: boolean | null;
  created_at: string | null;
  letter_type: string | null;
};

const PRESETS = [
  { title: "Open when you miss me", type: "miss-you" },
  { title: "Open on our anniversary", type: "anniversary" },
  { title: "Open on your birthday", type: "birthday" },
];

function LoveLettersRoute() {
  const navigate = useNavigate();
  const session = useSession();
  const userId = session?.user.id;
  const [pairId, setPairId] = useState<string | null>(null);
  const [editing, setEditing] = useState<Letter | null>(null);
  const [title, setTitle] = useState("");
  const [body, setBody] = useState("");
  const [deliverAt, setDeliverAt] = useState("");
  const [draft, setDraft] = useState(false);
  const queryClient = useQueryClient();

  useEffect(() => {
    if (session === null) navigate({ to: "/auth" });
  }, [session, navigate]);

  useEffect(() => {
    if (!userId) return;
    fetchHome(userId).then((home) => {
      if (!home.pair) navigate({ to: "/onboarding" });
      else setPairId(home.pair.id);
    });
  }, [userId, navigate]);

  const lettersQuery = useQuery({
    queryKey: ["love-letters", pairId],
    enabled: !!pairId,
    queryFn: async () => {
      const { data, error } = await supabase.from("love_letters").select("*").eq("pair_id", pairId!).order("deliver_at", { ascending: true, nullsFirst: true });
      if (error) throw error;
      return (data ?? []) as Letter[];
    },
    refetchInterval: 30000,
  });

  const saveMutation = useMutation({
    mutationFn: async () => {
      if (!pairId || !userId || !title.trim() || !body.trim()) throw new Error("Please add a title and letter.");
      const payload = {
        pair_id: pairId,
        sender_id: userId,
        author_id: userId,
        title: title.trim(),
        body: body.trim(),
        deliver_at: draft ? null : (deliverAt ? new Date(deliverAt).toISOString() : new Date().toISOString()),
        is_draft: draft,
        letter_type: "scheduled-love-letter",
      };
      if (editing) {
        const { error } = await supabase.from("love_letters").update(payload).eq("id", editing.id);
        if (error) throw error;
      } else {
        const { error } = await supabase.from("love_letters").insert(payload);
        if (error) throw error;
      }
    },
    onSuccess: () => {
      toast.success(editing ? "Letter updated ✨" : draft ? "Draft saved" : "Letter sealed 💌");
      queryClient.invalidateQueries({ queryKey: ["love-letters", pairId] });
      resetForm();
    },
    onError: (error) => toast.error(error instanceof Error ? error.message : "Could not save letter"),
  });

  const deleteMutation = useMutation({
    mutationFn: async (id: string) => {
      const { error } = await supabase.from("love_letters").delete().eq("id", id);
      if (error) throw error;
    },
    onSuccess: () => {
      toast.success("Letter removed");
      queryClient.invalidateQueries({ queryKey: ["love-letters", pairId] });
    },
    onError: () => toast.error("Could not remove letter"),
  });

  function resetForm() {
    setEditing(null); setTitle(""); setBody(""); setDeliverAt(""); setDraft(false);
  }

  function startEdit(letter: Letter) {
    setEditing(letter); setTitle(letter.title); setBody(letter.body); setDraft(!!letter.is_draft);
    setDeliverAt(letter.deliver_at ? format(parseISO(letter.deliver_at), "yyyy-MM-dd'T'HH:mm") : "");
    window.scrollTo({ top: 0, behavior: "smooth" });
  }

  function choosePreset(preset: typeof PRESETS[number]) {
    setTitle(preset.title); setBody(""); setDraft(false);
    setDeliverAt("");
  }

  if (session === undefined || !pairId) {
    return <div className="min-h-screen bg-paper flex items-center justify-center text-ink-soft">Loading your letters…</div>;
  }

  return (
    <main className="min-h-screen bg-paper px-4 py-6 text-ink sm:px-6">
      <div className="mx-auto w-full max-w-3xl">
        <header className="mb-8 flex items-center justify-between gap-3">
          <button onClick={() => navigate({ to: "/" })} className="inline-flex items-center gap-2 rounded-full px-3 py-2 text-xs uppercase tracking-[0.16em] text-ink-soft hover:bg-cream/70"><ArrowLeft className="size-4" /> Home</button>
          <JivLogo />
          <div className="w-16" />
        </header>

        <section className="mb-8 text-center">
          <div className="mx-auto mb-3 flex size-14 items-center justify-center rounded-full bg-rose/60 text-ink"><Mail className="size-6" /></div>
          <p className="font-mono text-[10px] uppercase tracking-[0.24em] text-ink-soft">just for us</p>
          <h1 className="mt-2 font-serif text-4xl">Love Letters</h1>
          <p className="mx-auto mt-2 max-w-xl text-sm text-ink-soft">Write it now. Seal it. Let your favourite person open it when the moment arrives.</p>
        </section>

        <section className="mb-8 rounded-3xl border border-cream bg-cream/40 p-5 shadow-sm sm:p-7">
          <div className="mb-5 flex items-center justify-between gap-3"><div><h2 className="font-serif text-2xl">{editing ? "Edit your letter" : "Write a letter"}</h2><p className="mt-1 text-xs text-ink-soft">Choose a moment or pick your own date.</p></div>{editing && <button onClick={resetForm} className="text-xs text-ink-soft underline">cancel</button>}</div>
          <div className="mb-5 grid gap-2 sm:grid-cols-3">
            {PRESETS.map((preset) => <button key={preset.type} onClick={() => choosePreset(preset)} className="rounded-2xl border border-cream bg-paper px-3 py-3 text-left text-xs leading-5 transition hover:-translate-y-0.5 hover:shadow-sm"><CalendarHeart className="mb-1 size-4" />{preset.title}</button>)}
          </div>
          <div className="grid gap-4">
            <input value={title} onChange={(e) => setTitle(e.target.value)} placeholder="Letter title" className="rounded-2xl border border-cream bg-paper px-4 py-3 font-serif text-lg outline-none focus:ring-2 focus:ring-rose/50" />
            <textarea value={body} onChange={(e) => setBody(e.target.value)} placeholder="Write something they'll want to keep…" rows={7} className="resize-y rounded-2xl border border-cream bg-paper px-4 py-3 text-sm leading-6 outline-none focus:ring-2 focus:ring-rose/50" />
            <div className="grid gap-3 sm:grid-cols-[1fr_auto] sm:items-end">
              <label className="grid gap-2 text-xs text-ink-soft"><span className="inline-flex items-center gap-2 uppercase tracking-[0.14em]"><Clock3 className="size-3.5" /> Open on</span><input type="datetime-local" value={deliverAt} onChange={(e) => setDeliverAt(e.target.value)} disabled={draft} className="rounded-2xl border border-cream bg-paper px-4 py-3 text-sm disabled:opacity-50" /></label>
              <label className="flex items-center gap-2 rounded-2xl border border-cream bg-paper px-4 py-3 text-xs"><input type="checkbox" checked={draft} onChange={(e) => setDraft(e.target.checked)} /> Save as draft</label>
            </div>
            <button disabled={saveMutation.isPending || !title.trim() || !body.trim() || (!draft && !deliverAt)} onClick={() => saveMutation.mutate()} className="inline-flex items-center justify-center gap-2 rounded-2xl bg-ink px-5 py-3 text-sm text-paper transition hover:opacity-90 disabled:cursor-not-allowed disabled:opacity-40"><Heart className="size-4" />{saveMutation.isPending ? "Saving…" : editing ? "Save changes" : draft ? "Save draft" : "Seal this letter"}</button>
          </div>
        </section>

        <section className="grid gap-4 pb-12">
          <div className="flex items-end justify-between"><div><p className="font-mono text-[10px] uppercase tracking-[0.2em] text-ink-soft">your little time capsules</p><h2 className="font-serif text-2xl">Letters</h2></div><span className="text-xs text-ink-soft">{lettersQuery.data?.length ?? 0}</span></div>
          {lettersQuery.isLoading && <p className="py-10 text-center text-sm text-ink-soft">Opening the drawer…</p>}
          {!lettersQuery.isLoading && !(lettersQuery.data?.length) && <div className="rounded-3xl border border-dashed border-cream p-10 text-center"><Plus className="mx-auto mb-3 size-5" /><p className="font-serif text-xl">No letters yet.</p><p className="mt-1 text-sm text-ink-soft">Your first one could be for a day they need a little extra love.</p></div>}
          {lettersQuery.data?.map((letter) => <LetterCard key={letter.id} letter={letter} userId={userId!} onEdit={startEdit} onDelete={(id) => deleteMutation.mutate(id)} />)}
        </section>
      </div>
    </main>
  );
}

function LetterCard({ letter, userId, onEdit, onDelete }: { letter: Letter; userId: string; onEdit: (letter: Letter) => void; onDelete: (id: string) => void }) {
  const isAuthor = letter.author_id === userId || letter.sender_id === userId;
  const unlockAt = letter.deliver_at ? parseISO(letter.deliver_at) : null;
  const locked = !isAuthor && !!unlockAt && unlockAt.getTime() > Date.now();
  const countdown = useMemo(() => locked && unlockAt ? formatDistanceToNowStrict(unlockAt) : "", [locked, unlockAt]);

  return <article className={`rounded-3xl border border-cream p-5 shadow-sm sm:p-6 ${locked ? "bg-sage/30" : "bg-rose/20"}`}>
    <div className="flex items-start justify-between gap-4"><div className="flex items-center gap-3"><div className="flex size-10 items-center justify-center rounded-full bg-paper"><>{locked ? <LockKeyhole className="size-4" /> : <Heart className="size-4" />}</></div><div><h3 className="font-serif text-xl">{locked ? "A letter waiting for you" : letter.title}</h3><p className="text-[11px] uppercase tracking-[0.14em] text-ink-soft">{letter.is_draft ? "draft" : unlockAt && unlockAt.getTime() > Date.now() ? `opens ${format(unlockAt, "d MMM yyyy · h:mm a")}` : "opened"}</p></div></div>{isAuthor && <div className="flex gap-1"><button onClick={() => onEdit(letter)} className="rounded-full px-3 py-1.5 text-xs hover:bg-paper">edit</button><button onClick={() => onDelete(letter.id)} className="rounded-full p-2 text-ink-soft hover:bg-paper"><Trash2 className="size-3.5" /></button></div>}</div>
    {locked ? <div className="mt-6 rounded-2xl border border-cream/80 bg-paper/60 p-5 text-center"><LockKeyhole className="mx-auto mb-2 size-5" /><p className="font-serif text-lg">Sealed with love.</p><p className="mt-1 text-sm text-ink-soft">This letter unlocks in {countdown}.</p></div> : <div className="mt-5 whitespace-pre-wrap rounded-2xl bg-paper/70 p-5 text-sm leading-7">{letter.body}</div>}
  </article>;
}
