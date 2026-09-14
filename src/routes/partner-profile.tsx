import { createFileRoute, Link, useNavigate } from "@tanstack/react-router";
import { useEffect } from "react";
import { useQuery } from "@tanstack/react-query";
import { ArrowLeft, CalendarDays, Heart } from "lucide-react";
import { format } from "date-fns";
import { DefaultAvatar } from "@/components/default-avatar";
import { JivDoll } from "@/components/jiv-doll";
import { JivLogo } from "@/components/jiv-logo";
import { useSession } from "@/hooks/use-session";
import { fetchHome } from "@/lib/jiv";
import { getJivDoll } from "@/lib/jiv-dolls";

export const Route = createFileRoute("/partner-profile")({
  head: () => ({ meta: [{ title: "Your person — Jiv" }] }),
  component: PartnerProfilePage,
});

const mono = "font-mono text-[10px] uppercase tracking-[0.22em] text-ink-soft";

function PartnerProfilePage() {
  const session = useSession();
  const userId = session?.user.id;
  const navigate = useNavigate();

  useEffect(() => {
    if (session === null) navigate({ to: "/auth" });
  }, [session, navigate]);

  const { data, isLoading } = useQuery({
    queryKey: ["home", userId],
    queryFn: () => fetchHome(userId!),
    enabled: !!userId,
  });

  if (session === undefined || isLoading || !data?.partner) {
    return (
      <div className="flex min-h-screen items-center justify-center bg-paper">
        <JivLogo className="h-24 w-24 opacity-50" />
      </div>
    );
  }

  const partner = data.partner;
  const doll = getJivDoll(partner.doll_id);

  return (
    <div className="min-h-screen paper-grain bg-paper px-4 pb-16 pt-6 text-ink">
      <div className="mx-auto w-full max-w-2xl">
        <header className="flex items-center justify-between">
          <Link
            to="/chat"
            className="inline-flex items-center gap-1.5 rounded-full bg-cream/65 px-3 py-2 font-mono text-[10px] uppercase tracking-[.18em] text-ink-soft ring-1 ring-line"
          >
            <ArrowLeft className="size-3" /> chat
          </Link>
          <span className={mono}>your person</span>
        </header>

        <section className="mt-7 overflow-hidden rounded-[32px] bg-rose/25 p-6 text-center ring-1 ring-line/40">
          <div className="mx-auto size-28 overflow-hidden rounded-full ring-4 ring-cream">
            {partner.avatar_url ? (
              <img
                src={partner.avatar_url}
                alt={partner.display_name}
                className="size-full object-cover"
              />
            ) : (
              <DefaultAvatar gender={partner.gender} />
            )}
          </div>
          <h1 className="mt-4 font-display text-4xl italic">{partner.display_name}</h1>
          <div className="mt-2 inline-flex items-center gap-1.5 rounded-full bg-cream/70 px-3 py-1.5 text-xs text-ink-soft ring-1 ring-line">
            <Heart className="size-3 text-terra" /> your person on Jiv
          </div>
        </section>

        <section className="mt-4 grid gap-3 sm:grid-cols-2">
          {partner.birthday && (
            <div className="rounded-[24px] bg-cream/55 p-4 ring-1 ring-line/40">
              <div className="flex items-center gap-2 text-ink-soft">
                <CalendarDays className="size-4" />
                <span className={mono}>birthday</span>
              </div>
              <p className="mt-2 font-display text-xl italic">
                {format(new Date(`${partner.birthday}T12:00:00`), "MMMM d")}
              </p>
            </div>
          )}
          {data.pair?.together_since && (
            <div className="rounded-[24px] bg-sage/30 p-4 ring-1 ring-line/40">
              <div className="flex items-center gap-2 text-ink-soft">
                <Heart className="size-4" />
                <span className={mono}>together since</span>
              </div>
              <p className="mt-2 font-display text-xl italic">
                {format(new Date(`${data.pair.together_since}T12:00:00`), "MMMM d, yyyy")}
              </p>
            </div>
          )}
        </section>

        <section className="mt-4 rounded-[28px] bg-butter/35 p-5 ring-1 ring-line/40">
          <p className={mono}>their jivling</p>
          <div className="mt-3 flex items-center gap-4">
            <JivDoll id={doll.id} gender={doll.gender} state="online" size="lg" />
            <div>
              <p className="font-display text-2xl italic">{doll.name}</p>
              <p className="mt-1 font-mono text-[9px] uppercase tracking-[.18em] text-ink-soft">
                {doll.vibe} · jivling #{doll.id}
              </p>
            </div>
          </div>
        </section>
      </div>
    </div>
  );
}
