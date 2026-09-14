import { useEffect } from "react";
import { supabase } from "@/integrations/supabase/client";
import { useSession } from "@/hooks/use-session";

/** Keeps the signed-in user present on their pair's chat topic across every app route. */
export function JivPresenceBridge() {
  const session = useSession();

  useEffect(() => {
    if (!session?.user.id) return;
    let disposed = false;
    let channel: ReturnType<typeof supabase.channel> | null = null;

    const connect = async () => {
      const { data: profile } = await supabase
        .from("profiles")
        .select("pair_id, doll_id, gender")
        .eq("id", session.user.id)
        .maybeSingle();
      if (disposed || !profile?.pair_id) return;
      if (session.access_token) await supabase.realtime.setAuth(session.access_token);
      const ch = supabase.channel(`chat:${profile.pair_id}`, {
        config: { private: true, presence: { key: session.user.id } },
      });
      channel = ch;
      ch.subscribe(async (status) => {
        if (status !== "SUBSCRIBED" || disposed) return;
        await ch.track({
          online: true,
          userId: session.user.id,
          dollId: profile.doll_id ?? 1,
          gender: profile.gender ?? null,
          scope: "app",
        });
      });
    };

    void connect();
    return () => {
      disposed = true;
      if (channel) void supabase.removeChannel(channel);
    };
  }, [session?.user.id, session?.access_token]);

  return null;
}
