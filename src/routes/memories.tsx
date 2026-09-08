import { createFileRoute, useNavigate, Link } from "@tanstack/react-router";
import { useEffect, useMemo, useRef, useState } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { format } from "date-fns";
import { toast } from "sonner";
import { ArrowLeft, ImagePlus, Pencil, Play, Plus, Trash2, X } from "lucide-react";
import { supabase } from "@/integrations/supabase/client";
import { useSession } from "@/hooks/use-session";
import { fetchHome, fetchMemories, todayUtc, type MemoryWithUrl } from "@/lib/jiv";
import { Dialog, DialogContent, DialogHeader, DialogTitle } from "@/components/ui/dialog";

export const Route = createFileRoute("/memories")({
  head: () => ({
    meta: [
      { title: "Memories — Jiv" },
      {
        name: "description",
        content: "A private timeline of the photos and videos the two of you never want to lose.",
      },
      { property: "og:title", content: "Memories — Jiv" },
      {
        property: "og:description",
        content: "A private timeline of the photos and videos the two of you never want to lose.",
      },
    ],
  }),
  component: MemoriesPage,
});

const mono = "font-mono text-[10px] uppercase tracking-[0.22em] text-ink-soft";
const inputCls =
  "w-full rounded-2xl bg-paper/70 px-4 py-2.5 text-sm text-ink ring-1 ring-line focus:outline-none focus:ring-terra";

function MemoriesPage() {
  const navigate = useNavigate();
  const session = useSession();
  const userId = session?.user.id;

  useEffect(() => {
    if (session === null) navigate({ to: "/auth" });
  }, [session, navigate]);

  const { data: home, isFetching } = useQuery({
    queryKey: ["home", userId],
    queryFn: () => fetchHome(userId!),
    enabled: !!userId,
  });

  useEffect(() => {
    if (home && !home.pair && !isFetching) navigate({ to: "/onboarding" });
  }, [home, isFetching, navigate]);

  const pairId = home?.pair?.id;
  const { data: memories, isLoading } = useQuery({
    queryKey: ["memories", pairId],
    queryFn: () => fetchMemories(pairId!),
    enabled: !!pairId,
  });

  if (session === undefined || !pairId || isLoading || !memories) {
    return (
      <div className="flex min-h-screen items-center justify-center bg-paper">
        <p className="font-display text-2xl italic text-ink-soft">Jiv</p>
      </div>
    );
  }

  return <Timeline memories={memories} pairId={pairId} userId={userId!} />;
}

function Timeline({
  memories,
  pairId,
  userId,
}: {
  memories: MemoryWithUrl[];
  pairId: string;
  userId: string;
}) {
  const queryClient = useQueryClient();
  const invalidate = () => {
    queryClient.invalidateQueries({ queryKey: ["memories", pairId] });
    queryClient.invalidateQueries({ queryKey: ["home", userId] });
  };

  const [addOpen, setAddOpen] = useState(false);
  const [viewing, setViewing] = useState<MemoryWithUrl | null>(null);
  const [editing, setEditing] = useState<MemoryWithUrl | null>(null);

  const groups = useMemo(() => {
    const map = new Map<string, MemoryWithUrl[]>();
    for (const m of memories) {
      const key = format(new Date(m.happened_on + "T00:00:00"), "MMMM yyyy");
      const list = map.get(key);
      if (list) list.push(m);
      else map.set(key, [m]);
    }
    return [...map.entries()];
  }, [memories]);

  const remove = useMutation({
    mutationFn: async (m: MemoryWithUrl) => {
      const { error } = await supabase.from("memories").delete().eq("id", m.id);
      if (error) throw error;
      if (m.photo_path) await supabase.storage.from("memories").remove([m.photo_path]);
    },
    onSuccess: () => {
      setViewing(null);
      invalidate();
    },
    onError: (e: Error) => toast.error(e.message),
  });

  // Keep the open viewer in sync after an edit.
  useEffect(() => {
    if (!viewing) return;
    const fresh = memories.find((m) => m.id === viewing.id);
    if (fresh && fresh !== viewing) setViewing(fresh);
  }, [memories, viewing]);

  return (
    <div className="paper-grain min-h-screen bg-paper text-ink">
      <div className="mx-auto max-w-md pb-20">
        <header className="rise flex items-center justify-between px-5 pt-8">
          <Link to="/" className="flex items-center gap-1.5 text-ink-soft transition-colors hover:text-terra">
            <ArrowLeft className="size-4" />
            <span className={mono}>home</span>
          </Link>
          <button
            onClick={() => setAddOpen(true)}
            className="flex items-center gap-1.5 rounded-full bg-cream/60 px-3 py-1.5 font-mono text-[10px] uppercase tracking-[0.15em] text-ink-soft ring-1 ring-line transition-colors hover:bg-cream"
          >
            <Plus className="size-3" /> tuck one in
          </button>
        </header>

        <section className="rise px-5 pt-6 [animation-delay:80ms]">
          <h1 className="font-display text-3xl italic">Memories</h1>
          <p className="mt-1 font-mono text-[10px] uppercase tracking-[0.18em] text-ink-soft">
            photographs and little films, kept for two
          </p>
        </section>

        {memories.length === 0 && (
          <p className="rise mx-5 mt-8 rounded-2xl bg-cream/45 p-6 text-center font-display text-base italic text-ink-soft ring-1 ring-cream/50">
            No pages yet — add the first photo or video you never want to lose.
          </p>
        )}

        {groups.map(([month, items], gi) => (
          <section key={month} className="rise mt-8 px-5" style={{ animationDelay: `${120 + gi * 60}ms` }}>
            <p className={mono}>{month}</p>
            <div className="mt-3 grid grid-cols-2 gap-3">
              {items.map((m) => (
                <button
                  key={m.id}
                  onClick={() => setViewing(m)}
                  className="card-tint overflow-hidden rounded-2xl bg-cream/50 p-2 text-left ring-1 ring-line transition-transform hover:-translate-y-0.5"
                >
                  <div className="relative aspect-square w-full overflow-hidden rounded-xl bg-paper-2">
                    {m.photo_url && m.media_type === "video" ? (
                      <>
                        <video
                          src={m.photo_url}
                          muted
                          playsInline
                          preload="metadata"
                          className="h-full w-full object-cover"
                        />
                        <span className="absolute bottom-2 right-2 rounded-full bg-paper/85 p-1.5 ring-1 ring-line">
                          <Play className="size-3 text-ink" />
                        </span>
                      </>
                    ) : m.photo_url ? (
                      <img
                        src={m.photo_url}
                        alt={m.title}
                        loading="lazy"
                        className="h-full w-full object-cover"
                      />
                    ) : (
                      <span className="flex h-full w-full items-center justify-center font-display text-3xl italic text-ink-soft">
                        {format(new Date(m.happened_on + "T00:00:00"), "d")}
                      </span>
                    )}
                  </div>
                  <p className="mt-2 truncate font-display text-base italic">{m.title}</p>
                  <p className="font-mono text-[10px] text-ink-soft">
                    {format(new Date(m.happened_on + "T00:00:00"), "MMM d, yyyy")}
                  </p>
                </button>
              ))}
            </div>
          </section>
        ))}
      </div>

      {/* Full-screen viewer */}
      <Dialog open={!!viewing} onOpenChange={(v) => !v && setViewing(null)}>
        <DialogContent
          showCloseButton={false}
          className="h-[100dvh] max-w-none rounded-none border-0 bg-paper p-0 sm:max-w-none"
        >
          {viewing && (
            <div className="paper-grain flex h-full flex-col">
              <DialogHeader className="flex-row items-center justify-between space-y-0 px-5 pt-5">
                <DialogTitle className={mono}>
                  {format(new Date(viewing.happened_on + "T00:00:00"), "EEEE, MMMM d, yyyy")}
                </DialogTitle>
                <button
                  onClick={() => setViewing(null)}
                  aria-label="Close"
                  className="rounded-full p-1.5 text-ink-soft transition-colors hover:text-terra"
                >
                  <X className="size-4" />
                </button>
              </DialogHeader>

              <div className="flex flex-1 items-center justify-center overflow-hidden px-5 py-4">
                {viewing.photo_url && viewing.media_type === "video" ? (
                  <video
                    src={viewing.photo_url}
                    controls
                    playsInline
                    className="max-h-full max-w-full rounded-2xl ring-1 ring-line"
                  />
                ) : viewing.photo_url ? (
                  <img
                    src={viewing.photo_url}
                    alt={viewing.title}
                    className="max-h-full max-w-full rounded-2xl object-contain ring-1 ring-line"
                  />
                ) : (
                  <p className="font-display text-2xl italic text-ink-soft">a memory without a picture</p>
                )}
              </div>

              <div className="card-tint mx-4 mb-5 rounded-[24px] bg-cream/55 p-4 ring-1 ring-line">
                <p className="font-display text-xl italic">{viewing.title}</p>
                {viewing.caption && (
                  <p className="mt-1.5 text-sm leading-relaxed text-ink-soft">{viewing.caption}</p>
                )}
                {viewing.author_id === userId && (
                  <div className="mt-3 flex items-center gap-4">
                    <button
                      onClick={() => setEditing(viewing)}
                      className="flex items-center gap-1.5 font-mono text-[10px] uppercase tracking-[0.15em] text-ink-soft transition-colors hover:text-terra"
                    >
                      <Pencil className="size-3" /> edit
                    </button>
                    <button
                      onClick={() => remove.mutate(viewing)}
                      disabled={remove.isPending}
                      className="flex items-center gap-1.5 font-mono text-[10px] uppercase tracking-[0.15em] text-ink-soft transition-colors hover:text-terra disabled:opacity-60"
                    >
                      <Trash2 className="size-3" /> {remove.isPending ? "removing…" : "remove"}
                    </button>
                  </div>
                )}
              </div>
            </div>
          )}
        </DialogContent>
      </Dialog>

      <AddMemoryDialog
        open={addOpen}
        onOpenChange={setAddOpen}
        pairId={pairId}
        userId={userId}
        onSaved={invalidate}
      />
      <EditMemoryDialog
        memory={editing}
        onClose={() => setEditing(null)}
        onSaved={invalidate}
      />
    </div>
  );
}

/* ---------- add ---------- */

function AddMemoryDialog({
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
  const [kind, setKind] = useState<"photo" | "video">("photo");
  const [title, setTitle] = useState("");
  const [caption, setCaption] = useState("");
  const [when, setWhen] = useState(todayUtc());
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    if (!open) {
      setFile(null);
      setPreview(null);
      setKind("photo");
      setTitle("");
      setCaption("");
      setWhen(todayUtc());
    }
  }, [open]);

  function pick(f: File | undefined) {
    if (!f) return;
    const isVideo = f.type.startsWith("video/");
    if (!f.type.startsWith("image/") && !isVideo) {
      toast.error("Choose a photo or a video");
      return;
    }
    if (f.size > 50 * 1024 * 1024) {
      toast.error("That file is larger than 50 MB");
      return;
    }
    setKind(isVideo ? "video" : "photo");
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
        const ext = file.name.split(".").pop() ?? (kind === "video" ? "mp4" : "jpg");
        photo_path = `${pairId}/${crypto.randomUUID()}.${ext}`;
        const { error: upErr } = await supabase.storage
          .from("memories")
          .upload(photo_path, file, { contentType: file.type });
        if (upErr) throw upErr;
      }
      const { error } = await supabase.from("memories").insert({
        pair_id: pairId,
        author_id: userId,
        title: title.trim(),
        caption: caption.trim() || null,
        photo_path,
        media_type: file ? kind : "photo",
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
            {preview && kind === "video" ? (
              <video src={preview} muted playsInline className="absolute inset-0 h-full w-full object-cover" />
            ) : preview ? (
              <img src={preview} alt="Chosen memory" className="absolute inset-0 h-full w-full object-cover" />
            ) : (
              <span className="flex flex-col items-center gap-2 text-ink-soft">
                <ImagePlus className="size-6" />
                <span className="font-mono text-[10px] uppercase tracking-[0.2em]">add a photo or video</span>
              </span>
            )}
          </button>
          <input
            ref={fileRef}
            type="file"
            accept="image/*,video/*"
            className="hidden"
            onChange={(e) => pick(e.target.files?.[0])}
          />
          <input className={inputCls} placeholder="first coffee run, 6:12 am" value={title} onChange={(e) => setTitle(e.target.value)} />
          <input className={inputCls} placeholder="a small caption (optional)" value={caption} onChange={(e) => setCaption(e.target.value)} />
          <input className={inputCls} type="date" value={when} onChange={(e) => setWhen(e.target.value)} />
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

/* ---------- edit ---------- */

function EditMemoryDialog({
  memory,
  onClose,
  onSaved,
}: {
  memory: MemoryWithUrl | null;
  onClose: () => void;
  onSaved: () => void;
}) {
  const [title, setTitle] = useState("");
  const [caption, setCaption] = useState("");
  const [when, setWhen] = useState(todayUtc());
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    if (memory) {
      setTitle(memory.title);
      setCaption(memory.caption ?? "");
      setWhen(memory.happened_on);
    }
  }, [memory]);

  async function save(e: React.FormEvent) {
    e.preventDefault();
    if (!memory) return;
    if (!title.trim()) {
      toast.error("Give it a title");
      return;
    }
    setBusy(true);
    const { error } = await supabase
      .from("memories")
      .update({ title: title.trim(), caption: caption.trim() || null, happened_on: when })
      .eq("id", memory.id);
    setBusy(false);
    if (error) {
      toast.error(error.message);
      return;
    }
    onSaved();
    onClose();
  }

  return (
    <Dialog open={!!memory} onOpenChange={(v) => !v && onClose()}>
      <DialogContent className="rounded-[24px] bg-paper">
        <DialogHeader>
          <DialogTitle className="font-display text-xl italic">Change a few words</DialogTitle>
        </DialogHeader>
        <form onSubmit={save} className="space-y-3">
          <input className={inputCls} value={title} onChange={(e) => setTitle(e.target.value)} />
          <input className={inputCls} placeholder="a small caption (optional)" value={caption} onChange={(e) => setCaption(e.target.value)} />
          <input className={inputCls} type="date" value={when} onChange={(e) => setWhen(e.target.value)} />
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
