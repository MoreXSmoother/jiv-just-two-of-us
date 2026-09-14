import { useEffect, useState } from "react";
import { X } from "lucide-react";
import { supabase } from "@/integrations/supabase/client";

type MediaMessage = {
  id: string;
  media_path: string | null;
  media_type: string | null;
  media_name: string | null;
};

const mono = "font-mono text-[10px] uppercase tracking-[0.22em] text-ink-soft";

export function SharedMediaPanel({
  messages,
  onClose,
}: {
  messages: MediaMessage[];
  onClose: () => void;
}) {
  const media = messages.filter((m) => m.media_path);
  return (
    <div className="absolute inset-0 z-50 flex items-end bg-ink/10 backdrop-blur-sm sm:items-center sm:justify-center">
      <button className="absolute inset-0" aria-label="Close media" onClick={onClose} />
      <section className="relative max-h-[82dvh] w-full max-w-2xl overflow-y-auto rounded-t-[30px] bg-paper p-5 shadow-xl ring-1 ring-line sm:rounded-[30px]">
        <div className="flex items-center justify-between">
          <div><p className={mono}>shared together</p><p className="mt-1 font-display text-2xl italic">Media</p></div>
          <button onClick={onClose} className="rounded-full bg-cream p-2 ring-1 ring-line"><X className="size-4" /></button>
        </div>
        {media.length === 0 ? (
          <p className="mt-5 rounded-2xl bg-cream/50 p-6 text-center font-display italic text-ink-soft">No shared media yet.</p>
        ) : (
          <div className="mt-5 grid grid-cols-3 gap-2 sm:grid-cols-4">
            {media.map((m) => <MediaPreview key={m.id} message={m} />)}
          </div>
        )}
      </section>
    </div>
  );
}

function MediaPreview({ message }: { message: MediaMessage }) {
  const [url, setUrl] = useState<string | null>(null);
  useEffect(() => {
    if (!message.media_path) return;
    supabase.storage.from("chat-media").createSignedUrl(message.media_path, 3600)
      .then(({ data }) => setUrl(data?.signedUrl ?? null));
  }, [message.media_path]);
  if (!url) return <div className="aspect-square rounded-2xl bg-cream/60" />;
  if (message.media_type?.startsWith("image/")) {
    return <img src={url} alt={message.media_name ?? "Shared photo"} className="aspect-square w-full rounded-2xl object-cover" />;
  }
  if (message.media_type?.startsWith("video/")) {
    return <video src={url} controls playsInline className="aspect-square w-full rounded-2xl object-cover" />;
  }
  return <div className="aspect-square rounded-2xl bg-cream/60 p-2"><audio src={url} controls className="mt-2 w-full" /><p className="mt-3 text-center font-mono text-[8px] uppercase tracking-wider text-ink-soft">voice</p></div>;
}
