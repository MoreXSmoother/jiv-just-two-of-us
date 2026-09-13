import { createFileRoute, useNavigate, Link } from "@tanstack/react-router";
import { useEffect, useRef, useState } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { toast } from "sonner";
import {
  ArrowLeft,
  Camera,
  ChevronDown,
  HeartCrack,
  LogOut,
  ShieldAlert,
  Trash2,
} from "lucide-react";
import { supabase } from "@/integrations/supabase/client";
import { useSession } from "@/hooks/use-session";
import { deleteMyAccount } from "@/lib/account.functions";
import { JivLogo } from "@/components/jiv-logo";
import { DefaultAvatar } from "@/components/default-avatar";
import { JivDoll } from "@/components/jiv-doll";

export const Route = createFileRoute("/profile")({
  head: () => ({
    meta: [
      { title: "Your page — Jiv" },
      { name: "description", content: "Your name, photo, birthday and account settings in Jiv." },
      { property: "og:title", content: "Your page — Jiv" },
      {
        property: "og:description",
        content: "Your name, photo, birthday and account settings in Jiv.",
      },
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary" },
    ],
  }),
  component: ProfilePage,
});

const mono = "font-mono text-[10px] uppercase tracking-[0.22em] text-ink-soft";
const card = "card-tint rounded-[28px] p-5";
const input =
  "w-full rounded-2xl bg-paper/70 ring-1 ring-line px-4 py-3 text-sm text-ink placeholder:text-ink-soft/70 placeholder:italic focus:outline-none focus:ring-terra";

function ProfilePage() {
  const navigate = useNavigate();
  const session = useSession();
  const userId = session?.user.id;
  const queryClient = useQueryClient();

  useEffect(() => {
    if (session === null) navigate({ to: "/auth" });
  }, [session, navigate]);

  const { data: profile, isLoading } = useQuery({
    queryKey: ["profile", userId],
    queryFn: async () => {
      const { data, error } = await supabase
        .from("profiles")
        .select("id, display_name, avatar_url, birthday, notify_enabled, pair_id, gender, doll_id")
        .eq("id", userId!)
        .maybeSingle();
      if (error) throw error;
      return data;
    },
    enabled: !!userId,
  });

  const [name, setName] = useState("");
  const [birthday, setBirthday] = useState("");
  const [pw, setPw] = useState("");
  const [pw2, setPw2] = useState("");
  const [unlinkOpen, setUnlinkOpen] = useState(false);
  const [deleteOpen, setDeleteOpen] = useState(false);
  const [deleteWord, setDeleteWord] = useState("");
  const [dollSaving, setDollSaving] = useState(false);
  const fileRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    if (!profile) return;
    setName(profile.display_name ?? "");
    setBirthday(profile.birthday ?? "");
  }, [profile]);

  const refresh = () => {
    queryClient.invalidateQueries({ queryKey: ["profile", userId] });
    queryClient.invalidateQueries({ queryKey: ["home", userId] });
  };

  const saveProfile = useMutation({
    mutationFn: async (patch: {
      display_name?: string;
      birthday?: string | null;
      notify_enabled?: boolean;
      gender?: string | null;
      doll_id?: number;
    }) => {
      const { error } = await supabase.from("profiles").update(patch).eq("id", userId!);
      if (error) throw error;
    },
    onSuccess: () => {
      refresh();
      toast.success("Saved");
    },
    onError: (e: Error) => toast.error(e.message),
  });

  const uploadPhoto = useMutation({
    mutationFn: async (file: File) => {
      if (!file.type.startsWith("image/")) throw new Error("Please choose an image.");
      if (file.size > 5 * 1024 * 1024) throw new Error("Please choose an image under 5 MB.");
      const ext = file.name.split(".").pop() ?? "jpg";
      const path = `${userId}/${Date.now()}.${ext}`;
      const { error: upErr } = await supabase.storage
        .from("avatars")
        .upload(path, file, { upsert: true });
      if (upErr) throw upErr;
      const { data: signed, error: sErr } = await supabase.storage
        .from("avatars")
        .createSignedUrl(path, 60 * 60 * 24 * 365 * 5);
      if (sErr) throw sErr;
      const { error } = await supabase
        .from("profiles")
        .update({ avatar_url: signed.signedUrl })
        .eq("id", userId!);
      if (error) throw error;
    },
    onSuccess: () => {
      refresh();
      toast.success("New photo tucked in");
    },
    onError: (e: Error) => toast.error(e.message),
  });

  const removePhoto = useMutation({
    mutationFn: async () => {
      const { error } = await supabase
        .from("profiles")
        .update({ avatar_url: null })
        .eq("id", userId!);
      if (error) throw error;
    },
    onSuccess: () => {
      refresh();
      toast.success("Photo removed — your default avatar is back");
    },
    onError: (e: Error) => toast.error(e.message),
  });

  const changePassword = useMutation({
    mutationFn: async () => {
      if (pw.length < 6) throw new Error("Use at least 6 characters.");
      if (pw !== pw2) throw new Error("The two passwords don't match.");
      const { error } = await supabase.auth.updateUser({ password: pw });
      if (error) throw error;
    },
    onSuccess: () => {
      setPw("");
      setPw2("");
      toast.success("Password updated");
    },
    onError: (e: Error) => toast.error(e.message),
  });

  const unlink = useMutation({
    mutationFn: async () => {
      const { error } = await supabase.from("profiles").update({ pair_id: null }).eq("id", userId!);
      if (error) throw error;
    },
    onSuccess: () => {
      setUnlinkOpen(false);
      queryClient.clear();
      navigate({ to: "/onboarding" });
    },
    onError: (e: Error) => toast.error(e.message),
  });

  const removeAccount = useMutation({
    mutationFn: async () => {
      await deleteMyAccount();
      await supabase.auth.signOut();
    },
    onSuccess: () => {
      queryClient.clear();
      navigate({ to: "/auth" });
    },
    onError: (e: Error) => toast.error(e.message),
  });

  if (session === undefined || isLoading || !profile) {
    return (
      <div className="flex min-h-screen items-center justify-center bg-paper">
        <JivLogo className="h-24 w-24 object-contain opacity-50" />
      </div>
    );
  }

  return (
    <div className="min-h-screen paper-grain bg-paper text-ink text-sm">
      <div className="mx-auto w-full max-w-3xl px-4 pb-16 pt-6">
        <header className="rise flex items-center justify-between">
          <Link
            to="/"
            className="inline-flex items-center gap-1.5 rounded-full bg-cream/60 px-3 py-1.5 font-mono text-[10px] uppercase tracking-[0.18em] text-ink-soft ring-1 ring-line transition-colors hover:bg-cream"
          >
            <ArrowLeft className="size-3" /> home
          </Link>
          <p className="font-display text-2xl italic leading-none">Your page</p>
        </header>

        {/* Profile */}
        <section className="rise mt-5 [animation-delay:80ms]">
          <div className={`${card} bg-rose/30`}>
            <p className={mono}>who you are</p>
            <div className="mt-4 flex items-center gap-4">
              <div className="relative shrink-0">
                <button
                  onClick={() => fileRef.current?.click()}
                  className="size-20 overflow-hidden rounded-full outline-1 -outline-offset-1 outline-ink/5"
                  aria-label="Change profile photo"
                >
                  {profile.avatar_url ? (
                    <img
                      src={profile.avatar_url}
                      alt="Your profile"
                      width={512}
                      height={512}
                      className="size-full object-cover"
                    />
                  ) : (
                    <DefaultAvatar gender={profile.gender} />
                  )}
                </button>
                <button
                  onClick={() => fileRef.current?.click()}
                  className="absolute -bottom-1 -right-1 rounded-full bg-cream p-1.5 ring-1 ring-line"
                  aria-label="Change profile photo"
                >
                  <Camera className="size-3.5 text-ink-soft" />
                </button>
                {profile.avatar_url && (
                  <button
                    onClick={() => removePhoto.mutate()}
                    className="absolute -left-1 -bottom-1 rounded-full bg-cream p-1.5 text-terra ring-1 ring-line"
                    aria-label="Remove profile photo"
                  >
                    <Trash2 className="size-3" />
                  </button>
                )}
              </div>
              <input
                ref={fileRef}
                type="file"
                accept="image/*"
                className="hidden"
                onChange={(e) => {
                  const f = e.target.files?.[0];
                  if (f) uploadPhoto.mutate(f);
                  e.target.value = "";
                }}
              />
              <div className="min-w-0">
                <p className="font-display text-xl italic leading-tight">{profile.display_name}</p>
                <p className="mt-1 break-all font-mono text-[10px] text-ink-soft">
                  {session?.user.email}
                </p>
                {uploadPhoto.isPending && (
                  <p className="mt-1 font-display text-sm italic text-ink-soft">tucking it in…</p>
                )}
              </div>
            </div>

            <div className="mt-5 space-y-3">
              <div>
                <p className={mono}>your name</p>
                <input
                  className={`${input} mt-1.5`}
                  value={name}
                  onChange={(e) => setName(e.target.value)}
                />
              </div>
              <div>
                <p className={mono}>your birthday</p>
                <input
                  type="date"
                  className={`${input} mt-1.5`}
                  value={birthday}
                  onChange={(e) => setBirthday(e.target.value)}
                />
              </div>
              <div className="flex items-center justify-between gap-3">
                <p className={mono}>you are</p>
                <div className="relative">
                  <select
                    value={profile.gender ?? ""}
                    onChange={(e) => saveProfile.mutate({ gender: e.target.value || null })}
                    className="appearance-none rounded-full bg-paper/70 py-2 pl-4 pr-9 text-xs font-medium capitalize ring-1 ring-line outline-none focus:ring-terra"
                    aria-label="Choose gender"
                  >
                    <option value="">Choose</option>
                    <option value="male">Male</option>
                    <option value="female">Female</option>
                  </select>
                  <ChevronDown className="pointer-events-none absolute right-3 top-1/2 size-3 -translate-y-1/2 text-ink-soft" />
                </div>
              </div>
              <p className="-mt-1 font-mono text-[10px] leading-relaxed text-ink-soft">
                This also chooses your default avatar when you remove your photo.
              </p>
              <button
                onClick={() =>
                  saveProfile.mutate({
                    display_name: name.trim() || "You",
                    birthday: birthday || null,
                  })
                }
                disabled={saveProfile.isPending}
                className="w-full rounded-2xl bg-terra py-3 text-sm font-medium text-paper transition-colors hover:bg-terra/90 disabled:opacity-60"
              >
                {saveProfile.isPending ? "Saving…" : "Save"}
              </button>
            </div>
          </div>
        </section>

        {/* Jiv Doll */}
        <section className="rise mt-4 [animation-delay:110ms]">
          <div className={`${card} overflow-hidden bg-butter/35`}>
            <div className="flex items-end justify-between gap-4">
              <div>
                <p className={mono}>your little jiv</p>
                <h2 className="mt-1 font-display text-2xl italic leading-tight">
                  Choose your living doll
                </h2>
                <p className="mt-1 max-w-xl text-xs leading-relaxed text-ink-soft">
                  Your doll comes alive for your person — awake when you are online, typing when you
                  type, and sleepy when you leave.
                </p>
              </div>
              <div className="hidden rounded-full bg-cream/70 px-3 py-1.5 font-mono text-[9px] uppercase tracking-[.18em] text-ink-soft ring-1 ring-line sm:block">
                10 little personalities
              </div>
            </div>
            <div className="mt-5 grid grid-cols-2 gap-3 sm:grid-cols-5">
              {Array.from({ length: 10 }, (_, i) => i + 1).map((dollId) => {
                const selected = (profile.doll_id ?? 1) === dollId;
                const dollGender = dollId <= 5 ? "male" : "female";
                return (
                  <button
                    key={dollId}
                    type="button"
                    disabled={dollSaving}
                    onClick={async () => {
                      if (selected) return;
                      setDollSaving(true);
                      const { error } = await supabase
                        .from("profiles")
                        .update({ doll_id: dollId })
                        .eq("id", userId!);
                      setDollSaving(false);
                      if (error) {
                        toast.error(error.message);
                        return;
                      }
                      queryClient.setQueryData(
                        ["profile", userId],
                        (current: typeof profile | undefined) =>
                          current ? { ...current, doll_id: dollId } : current,
                      );
                      queryClient.invalidateQueries({ queryKey: ["home", userId] });
                      if (profile.pair_id) {
                        const {
                          data: { session },
                        } = await supabase.auth.getSession();
                        if (session?.access_token)
                          await supabase.realtime.setAuth(session.access_token);
                        const liveChannel = supabase.channel(`chat:${profile.pair_id}`, {
                          config: { private: true },
                        });
                        await liveChannel.subscribe(async (status) => {
                          if (status !== "SUBSCRIBED") return;
                          await liveChannel.send({
                            type: "broadcast",
                            event: "doll_changed",
                            payload: { userId, dollId, gender: profile.gender },
                          });
                          await supabase.removeChannel(liveChannel);
                        });
                      }
                      toast.success("Your little doll is ready ♡");
                    }}
                    className={`group relative flex min-h-[150px] flex-col items-center justify-end rounded-[24px] p-3 transition-all duration-300 ${selected ? "bg-cream ring-2 ring-terra shadow-[0_10px_30px_rgba(85,65,55,.10)]" : "bg-paper/60 ring-1 ring-line hover:-translate-y-1 hover:bg-cream/80"}`}
                    aria-label={`Choose doll ${dollId}`}
                  >
                    {selected && (
                      <span className="absolute right-2.5 top-2.5 rounded-full bg-terra px-2 py-1 font-mono text-[8px] uppercase tracking-[.12em] text-paper">
                        yours
                      </span>
                    )}
                    <JivDoll
                      id={dollId}
                      gender={dollGender}
                      state={selected ? "online" : "sleeping"}
                      size="md"
                      className="transition-transform duration-300 group-hover:scale-105"
                    />
                    <span className="mt-1 font-display text-sm italic text-ink">
                      {dollGender === "male" ? "boy" : "girl"} · {dollId}
                    </span>
                  </button>
                );
              })}
            </div>
          </div>
        </section>

        {/* Privacy */}
        <section className="rise mt-4 [animation-delay:140ms]">
          <div className={`${card} bg-sage/30`}>
            <p className={mono}>quiet settings</p>
            <label className="mt-3 flex items-start justify-between gap-4">
              <span>
                <span className="font-display text-lg italic">Activity alerts</span>
                <span className="mt-0.5 block font-mono text-[10px] leading-relaxed text-ink-soft">
                  let your person's notes, plans and moods show up in your alerts
                </span>
              </span>
              <input
                type="checkbox"
                className="mt-1 size-5 shrink-0 accent-[var(--terra)]"
                checked={profile.notify_enabled ?? true}
                onChange={(e) => saveProfile.mutate({ notify_enabled: e.target.checked })}
              />
            </label>
          </div>
        </section>

        {/* Password */}
        <section className="rise mt-4 [animation-delay:200ms]">
          <div className={`${card} bg-butter/45`}>
            <p className={mono}>change your password</p>
            <div className="mt-3 space-y-3">
              <input
                className={input}
                type="password"
                placeholder="new password (6+ characters)"
                value={pw}
                onChange={(e) => setPw(e.target.value)}
                autoComplete="new-password"
              />
              <input
                className={input}
                type="password"
                placeholder="repeat the new password"
                value={pw2}
                onChange={(e) => setPw2(e.target.value)}
                autoComplete="new-password"
              />
              <button
                onClick={() => changePassword.mutate()}
                disabled={changePassword.isPending}
                className="w-full rounded-2xl bg-cream/70 py-3 text-sm font-medium ring-1 ring-line transition-colors hover:bg-cream disabled:opacity-60"
              >
                {changePassword.isPending ? "One moment…" : "Update password"}
              </button>
            </div>
          </div>
        </section>

        {/* Account */}
        <section className="rise mt-4 [animation-delay:260ms]">
          <div className={`${card} bg-cream/55`}>
            <p className={mono}>account</p>

            <button
              onClick={() => supabase.auth.signOut().then(() => navigate({ to: "/auth" }))}
              className="mt-3 flex w-full items-center justify-center gap-2 rounded-2xl bg-paper/70 py-3 text-sm font-medium ring-1 ring-line transition-colors hover:bg-cream"
            >
              <LogOut className="size-4 text-ink-soft" /> Log out
            </button>

            {profile.pair_id && (
              <div className="mt-4">
                {!unlinkOpen ? (
                  <button
                    onClick={() => setUnlinkOpen(true)}
                    className="flex w-full items-center justify-center gap-2 rounded-2xl bg-paper/70 py-3 text-sm font-medium ring-1 ring-line transition-colors hover:bg-cream"
                  >
                    <HeartCrack className="size-4 text-ink-soft" /> Unlink from your person
                  </button>
                ) : (
                  <div className="rounded-2xl bg-paper/70 p-4 ring-1 ring-line">
                    <p className="font-display text-lg italic leading-snug">
                      Step out of this shared space?
                    </p>
                    <p className="mt-1 font-mono text-[10px] leading-relaxed text-ink-soft">
                      your account and everything you wrote stays — you simply won't be connected
                      any more
                    </p>
                    <div className="mt-3 flex gap-2">
                      <button
                        onClick={() => setUnlinkOpen(false)}
                        className="grow rounded-2xl bg-cream/70 py-2.5 text-sm ring-1 ring-line"
                      >
                        Stay
                      </button>
                      <button
                        onClick={() => unlink.mutate()}
                        disabled={unlink.isPending}
                        className="grow rounded-2xl bg-terra py-2.5 text-sm font-medium text-paper disabled:opacity-60"
                      >
                        {unlink.isPending ? "…" : "Unlink"}
                      </button>
                    </div>
                  </div>
                )}
              </div>
            )}

            <div className="mt-4">
              {!deleteOpen ? (
                <button
                  onClick={() => setDeleteOpen(true)}
                  className="flex w-full items-center justify-center gap-2 rounded-2xl bg-paper/70 py-3 text-sm font-medium text-terra ring-1 ring-line transition-colors hover:bg-cream"
                >
                  <ShieldAlert className="size-4" /> Delete my account
                </button>
              ) : (
                <div className="rounded-2xl bg-paper/70 p-4 ring-1 ring-line">
                  <p className="font-display text-lg italic leading-snug">
                    This closes your account for good.
                  </p>
                  <p className="mt-1 font-mono text-[10px] leading-relaxed text-ink-soft">
                    your notes, moods and the memories you added are removed — your person keeps
                    their own account. type DELETE to confirm.
                  </p>
                  <input
                    className={`${input} mt-3`}
                    placeholder="DELETE"
                    value={deleteWord}
                    onChange={(e) => setDeleteWord(e.target.value)}
                  />
                  <div className="mt-3 flex gap-2">
                    <button
                      onClick={() => {
                        setDeleteOpen(false);
                        setDeleteWord("");
                      }}
                      className="grow rounded-2xl bg-cream/70 py-2.5 text-sm ring-1 ring-line"
                    >
                      Keep my account
                    </button>
                    <button
                      onClick={() => removeAccount.mutate()}
                      disabled={deleteWord !== "DELETE" || removeAccount.isPending}
                      className="grow rounded-2xl bg-terra py-2.5 text-sm font-medium text-paper disabled:opacity-40"
                    >
                      {removeAccount.isPending ? "…" : "Delete forever"}
                    </button>
                  </div>
                </div>
              )}
            </div>
          </div>
        </section>

        <p className="mt-8 text-center font-mono text-[10px] uppercase tracking-[0.25em] text-ink-soft">
          two · private · always
        </p>
      </div>
    </div>
  );
}
