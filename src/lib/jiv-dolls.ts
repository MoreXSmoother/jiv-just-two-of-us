export const JIV_DOLLS = [
  { id: 1, name: "Aaru", gender: "male" as const, vibe: "soft-hearted" },
  { id: 2, name: "Kian", gender: "male" as const, vibe: "calm" },
  { id: 3, name: "Rio", gender: "male" as const, vibe: "playful" },
  { id: 4, name: "Veer", gender: "male" as const, vibe: "steady" },
  { id: 5, name: "Theo", gender: "male" as const, vibe: "dreamy" },
  { id: 6, name: "Mira", gender: "female" as const, vibe: "warm" },
  { id: 7, name: "Luma", gender: "female" as const, vibe: "gentle" },
  { id: 8, name: "Nia", gender: "female" as const, vibe: "bright" },
  { id: 9, name: "Tara", gender: "female" as const, vibe: "cozy" },
  { id: 10, name: "Zoya", gender: "female" as const, vibe: "romantic" },
] as const;

export type JivDollName = (typeof JIV_DOLLS)[number]["name"];

export function getJivDoll(id: number | null | undefined) {
  return JIV_DOLLS.find((doll) => doll.id === id) ?? JIV_DOLLS[0];
}
