import { createFileRoute, Link } from "@tanstack/react-router";
import { ArrowLeft, Heart } from "lucide-react";
import { JivLogo } from "@/components/jiv-logo";

export const Route = createFileRoute("/cycle")({
  head: () => ({
    meta: [
      { title: "A little something is coming — Jiv" },
      {
        name: "description",
        content: "A little something is being prepared for Jiv — Just Two of Us.",
      },
      { property: "og:title", content: "A little something is coming — Jiv" },
      {
        property: "og:description",
        content: "A little something is being prepared for Jiv — Just Two of Us.",
      },
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary" },
    ],
  }),
  component: CycleComingSoon,
});

function CycleComingSoon() {
  return (
    <div className="min-h-screen paper-grain bg-paper text-ink text-sm">
      <div className="mx-auto flex min-h-screen w-full max-w-3xl flex-col px-5 py-6">
        <header>
          <Link
            to="/"
            className="inline-flex items-center gap-1 font-mono text-[10px] uppercase tracking-[0.18em] text-ink-soft transition-colors hover:text-terra"
          >
            <ArrowLeft className="size-3" /> home
          </Link>
        </header>

        <main className="flex flex-1 items-center justify-center py-16">
          <section className="rise w-full max-w-md rounded-[32px] bg-rose/30 p-7 text-center ring-1 ring-cream/50">
            <JivLogo className="mx-auto h-20 w-20 object-contain opacity-80" />
            <p className="mt-5 font-mono text-[10px] uppercase tracking-[0.25em] text-ink-soft">
              a little something is coming
            </p>
            <h1 className="mt-3 font-display text-3xl italic leading-tight">
              This space is still being prepared ♡
            </h1>
            <p className="mx-auto mt-3 max-w-sm font-display text-base italic leading-relaxed text-ink-soft">
              We’re keeping this one tucked away for now — it’ll be ready when it feels right.
            </p>
            <div className="mt-6 inline-flex items-center gap-2 rounded-full bg-cream/60 px-4 py-2 font-mono text-[10px] uppercase tracking-[0.18em] text-ink-soft ring-1 ring-line">
              <Heart className="size-3" /> coming soon
            </div>
          </section>
        </main>

        <p className="pb-2 text-center font-mono text-[9px] uppercase tracking-[0.2em] text-ink-soft">
          two · private · always
        </p>
      </div>
    </div>
  );
}
