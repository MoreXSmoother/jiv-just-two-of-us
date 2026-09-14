import { supabase } from "@/integrations/supabase/client";

export type Profile = {
  id: string;
  display_name: string;
  avatar_url: string | null;
  birthday: string | null;
  pair_id: string | null;
  gender: string | null;
  doll_id: number;
};

export type Pair = {
  id: string;
  together_since: string | null;
  next_date_at: string | null;
  next_date_title: string | null;
  next_date_note: string | null;
  invite_code: string;
};

export type Note = {
  id: string;
  pair_id: string;
  author_id: string;
  body: string;
  created_at: string;
};

export type Mood = {
  id: string;
  pair_id: string;
  user_id: string;
  day: string;
  mood: string;
  note: string | null;
  created_at: string;
};

export type Memory = {
  id: string;
  pair_id: string;
  author_id: string;
  title: string;
  caption: string | null;
  photo_path: string | null;
  media_type: string;
  happened_on: string;
  created_at: string;
};

export type MemoryWithUrl = Memory & { photo_url: string | null };

/** All memories for a pair, newest first, with signed URLs for private media. */
export async function fetchMemories(pairId: string): Promise<MemoryWithUrl[]> {
  const { data, error } = await supabase
    .from("memories")
    .select("*")
    .eq("pair_id", pairId)
    .order("happened_on", { ascending: false })
    .order("created_at", { ascending: false });
  if (error) throw error;

  const rows = ((data ?? []) as Memory[]).map((m) => ({ ...m, photo_url: null as string | null }));
  await Promise.all(
    rows.map(async (m) => {
      if (!m.photo_path) return;
      const { data: signed } = await supabase.storage
        .from("memories")
        .createSignedUrl(m.photo_path, 60 * 60);
      m.photo_url = signed?.signedUrl ?? null;
    }),
  );
  return rows;
}

export const MOOD_OPTIONS = ["calm", "busy", "grateful", "tired"] as const;

export function todayUtc(): string {
  return new Date().toISOString().slice(0, 10);
}

/** Everything the journal home needs for the signed-in user. */
export async function fetchHome(userId: string) {
  const { data: me, error: meErr } = await supabase
    .from("profiles")
    .select("id, display_name, avatar_url, birthday, pair_id, gender, doll_id")
    .eq("id", userId)
    .maybeSingle();
  if (meErr) throw meErr;
  const profile = (me ?? null) as Profile | null;
  if (!profile?.pair_id) {
    return { profile, pair: null, partner: null, notes: [], moods: [], memories: [] } as const;
  }

  const pairId = profile.pair_id;
  const [pairRes, partnerRes, notesRes, moodsRes, memoriesRes] = await Promise.all([
    supabase
      .from("pairs")
      .select("id, together_since, next_date_at, next_date_title, next_date_note, invite_code")
      .eq("id", pairId)
      .single(),
    supabase
      .from("profiles")
      .select("id, display_name, avatar_url, birthday, pair_id, gender, doll_id")
      .eq("pair_id", pairId)
      .neq("id", userId)
      .maybeSingle(),
    supabase
      .from("notes")
      .select("*")
      .eq("pair_id", pairId)
      .order("created_at", { ascending: false })
      .limit(20),
    supabase.from("moods").select("*").eq("pair_id", pairId).eq("day", todayUtc()),
    supabase
      .from("memories")
      .select("*")
      .eq("pair_id", pairId)
      .order("happened_on", { ascending: false })
      .limit(30),
  ]);

  if (pairRes.error) throw pairRes.error;

  // Sign private photo paths so the two partners can view them.
  const memories = ((memoriesRes.data ?? []) as Memory[]).map((m) => ({
    ...m,
    photo_url: null as string | null,
  }));
  await Promise.all(
    memories.map(async (m) => {
      if (!m.photo_path) return;
      const { data } = await supabase.storage
        .from("memories")
        .createSignedUrl(m.photo_path, 60 * 60);
      m.photo_url = data?.signedUrl ?? null;
    }),
  );

  return {
    profile,
    pair: pairRes.data as Pair,
    partner: (partnerRes.data ?? null) as Profile | null,
    notes: (notesRes.data ?? []) as Note[],
    moods: (moodsRes.data ?? []) as Mood[],
    memories,
  } as const;
}

export type HomeData = Awaited<ReturnType<typeof fetchHome>>;
