import { useEffect, useState } from "react";
import { Loader2, Search, X } from "lucide-react";

export type GifChoice = { url: string; preview: string; title: string };

const API = "https://api.giphy.com/v1/gifs";

export function GifPicker({ onSelect, onClose }: { onSelect: (gif: GifChoice) => void; onClose: () => void }) {
  const key = import.meta.env['VITE_GIPHY_API_KEY'] as string | undefined;
  const [query, setQuery] = useState("");
  const [items, setItems] = useState<GifChoice[]>([]);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (!key) { setError("GIF search needs a GIPHY API key in the app environment."); return; }
    let cancelled = false;
    const timer = window.setTimeout(async () => {
      setLoading(true); setError(null);
      try {
        const endpoint = query.trim() ? `${API}/search?api_key=${encodeURIComponent(key)}&q=${encodeURIComponent(query.trim())}&limit=24&rating=pg-13&lang=en` : `${API}/trending?api_key=${encodeURIComponent(key)}&limit=24&rating=pg-13`;
        const response = await fetch(endpoint);
        if (!response.ok) throw new Error("GIF search failed");
        const json = await response.json() as { data?: Array<{ title?: string; images?: { original?: { url?: string }; fixed_width?: { url?: string } } }> };
        if (cancelled) return;
        setItems((json.data ?? []).map((gif) => ({ url: gif.images?.original?.url ?? "", preview: gif.images?.fixed_width?.url ?? gif.images?.original?.url ?? "", title: gif.title ?? "GIF" })).filter((gif) => gif.url && gif.preview));
      } catch (e) { if (!cancelled) setError(e instanceof Error ? e.message : "GIF search failed"); }
      finally { if (!cancelled) setLoading(false); }
    }, query.trim() ? 300 : 0);
    return () => { cancelled = true; window.clearTimeout(timer); };
  }, [key, query]);

  return (
    <div className="absolute bottom-full left-0 z-50 mb-2 w-[min(92vw,390px)] overflow-hidden rounded-[26px] bg-paper shadow-xl ring-1 ring-line">
      <div className="flex items-center gap-2 border-b border-line/40 p-3">
        <Search className="size-4 text-ink-soft" />
        <input autoFocus value={query} onChange={(e) => setQuery(e.target.value)} placeholder="Search GIFs…" className="min-w-0 grow bg-transparent font-display italic outline-none placeholder:text-ink-soft" />
        <button type="button" onClick={onClose} aria-label="Close GIF picker"><X className="size-4 text-ink-soft" /></button>
      </div>
      {loading && <div className="grid place-items-center py-8"><Loader2 className="size-5 animate-spin text-ink-soft" /></div>}
      {!loading && error && <p className="p-5 text-center text-xs leading-relaxed text-ink-soft">{error}</p>}
      {!loading && !error && items.length === 0 && <p className="p-6 text-center font-display italic text-ink-soft">No GIFs found.</p>}
      {!error && items.length > 0 && (
        <div className="grid max-h-72 grid-cols-3 gap-1.5 overflow-y-auto p-2">
          {items.map((gif) => <button key={gif.url} type="button" onClick={() => { onSelect(gif); onClose(); }} className="overflow-hidden rounded-xl bg-cream ring-1 ring-line/50 transition-transform hover:scale-[1.02] active:scale-[.98]"><img src={gif.preview} alt={gif.title} loading="lazy" className="aspect-square w-full object-cover" /></button>)}
        </div>
      )}
      <p className="px-3 pb-3 pt-1 text-center font-mono text-[8px] uppercase tracking-[0.16em] text-ink-soft">powered by GIPHY · PG-13</p>
    </div>
  );
}
