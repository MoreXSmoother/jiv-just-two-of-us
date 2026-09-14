import { createFileRoute, Link, useNavigate } from "@tanstack/react-router";
import { useEffect, useRef, useState } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { toast } from "sonner";
import {
  ArrowLeft,
  Camera,
  ChevronDown,
  ChevronRight,
  HeartCrack,
  KeyRound,
  Settings,
  LogOut,
  ShieldAlert,
  Trash2,
} from "lucide-react";
import { AccountVerification } from "@/components/account-verification";
import { DefaultAvatar } from "@/components/default-avatar";
import { JivDoll } from "@/components/jiv-doll";
import { JivLogo } from "@/components/jiv-logo";
import { useSession } from "@/hooks/use-session";
import { supabase } from "@/integrations/supabase/client";
import { deleteMyAccount, unlinkMyAccount } from "@/lib/account.functions";
import { getJivDoll } from "@/lib/jiv-dolls";

export const Route = createFileRoute("/profile")({
  head: () => ({
    meta: [
      { title: "Your page — Jiv" },
      { name: "description", content: "Your name, photo, birthday and account settings in Jiv." },
    ],
  }),
  component: ProfilePage,
});

const mono = "font-mono text-[10px] uppercase tracking-[0.22em] text-ink-soft";
const card = "card-tint rounded-[28px] p-5";
const input =
  "w-full rounded-2xl bg-paper/70 px-4 py-3 text-sm text-ink outline-none ring-1 ring-line placeholder:text-ink-soft/70 focus:ring-terra";

function ProfilePage() {
  const navigate = useNavigate();
  const session = useSession();
  const userId = session?.user.id;
  const email = session?.user.email ?? "";
  const queryClient = useQueryClient();
  const [name, setName] = useState("");
  const [birthday, setBirthday] = useState("");
  const [unlinkOpen, setUnlinkOpen] = useState(false);
  const [deleteOpen, setDeleteOpen] = useState(false);
  const fileRef = useRef<HTMLInputElement>(null);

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
    }) => {
      const { error } = await supabase.from("profiles").update(patch).eq("id", userId!);
      if (error) throw error;
    },
    onSuccess: refresh,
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
      const { data: signed, error: signErr } = await supabase.storage
        .from("avatars")
        .createSignedUrl(path, 60 * 60 * 24 * 365 * 5);
      if (signErr) throw signErr;
      const { error } = await supabase
        .from("profiles")
        .update({ avatar_url: signed.signedUrl })
        .eq("id", userId!);
      if (error) throw error;
    },
    onSuccess: () => {
      refresh();
      toast.success("Photo updated");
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
    onSuccess: refresh,
    onError: (e: Error) => toast.error(e.message),
  });

  const unlink = useMutation({
    mutationFn: async () => {
      await unlinkMyAccount();
    },
    onSuccess: () => {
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
        <JivLogo className="h-24 w-24 opacity-50" />
      </div>
    );
  }

  const doll = getJivDoll(profile.doll_id);

  return (
    <div className="min-h-screen paper-grain bg-paper text-sm text-ink">
      <div className="mx-auto w-full max-w-3xl px-4 pb-16 pt-6">
        <header className="flex items-center justify-between">
          <Link
            to="/"
            className="inline-flex items-center gap-1.5 rounded-full bg-cream/60 px-3 py-2 font-mono text-[10px] uppercase tracking-[.18em] text-ink-soft ring-1 ring-line"
          >
            <ArrowLeft className="size-3" /> home
          </Link>
          <p className="font-display text-2xl italic">Your page</p>
        </header>

        <section className="mt-5">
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
                    className="absolute -bottom-1 -left-1 rounded-full bg-cream p-1.5 text-terra ring-1 ring-line"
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
                  const file = e.target.files?.[0];
                  if (file) uploadPhoto.mutate(file);
                  e.target.value = "";
                }}
              />
              <div className="min-w-0">
                <p className="font-display text-xl italic">{profile.display_name}</p>
                <p className="mt-1 break-all font-mono text-[10px] text-ink-soft">{email}</p>
              </div>
            </div>

            <div className="mt-5 space-y-3">
              <div>
                <p className={mono}>your name</p>
                <input
                  className={`${input} mt-1.5`}
                  value={name}
                  onChange={(e) => setName(e.target.value)}
                  onBlur={() => {
                    const next = name.trim() || "You";
                    if (next !== profile.display_name) saveProfile.mutate({ display_name: next });
                  }}
                />
              </div>
              <div>
                <p className={mono}>your birthday</p>
                <input
                  type="date"
                  className={`${input} mt-1.5`}
                  value={birthday}
                  onChange={(e) => {
                    const next = e.target.value;
                    setBirthday(next);
                    saveProfile.mutate({ birthday: next || null });
                  }}
                />
              </div>
              <div className="flex items-center justify-between gap-3">
                <p className={mono}>you are</p>
                <div className="relative">
                  <select
                    value={profile.gender ?? ""}
                    onChange={(e) => saveProfile.mutate({ gender: e.target.value || null })}
                    className="appearance-none rounded-full bg-paper/70 py-2 pl-4 pr-9 text-xs font-medium capitalize ring-1 ring-line outline-none"
                  >
                    <option value="">Choose</option>
                    <option value="male">Male</option>
                    <option value="female">Female</option>
                  </select>
                  <ChevronDown className="pointer-events-none absolute right-3 top-1/2 size-3 -translate-y-1/2 text-ink-soft" />
                </div>
              </div>
              <p className="font-mono text-[9px] leading-relaxed text-ink-soft">
                Name saves when you leave the field; birthday and gender save instantly.
              </p>
            </div>
          </div>
        </section>

        <Link
          to="/jivlings"
          className={`${card} mt-4 flex items-center gap-4 bg-butter/35 transition-transform hover:-translate-y-0.5`}
        >
          <JivDoll id={doll.id} gender={doll.gender} state="online" size="md" />
          <div className="min-w-0 grow">
            <p className={mono}>your jivling</p>
            <p className="mt-1 font-display text-xl italic">{doll.name}</p>
            <p className="mt-0.5 text-xs text-ink-soft">
              Tap to meet all 10 Jivlings and choose yours.
            </p>
          </div>
          <ChevronRight className="size-4 shrink-0 text-ink-soft" />
        </Link>

        <section className={`${card} mt-4 bg-sage/30`}>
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
        </section>

        <Link to="/settings" className="card-tint mt-4 flex items-center gap-4 rounded-[28px] bg-sage/30 p-5 transition-transform hover:-translate-y-0.5">
          <span className="grid size-11 shrink-0 place-items-center rounded-2xl bg-cream ring-1 ring-line"><Settings className="size-5 text-terra" /></span>
          <div className="grow"><p className={mono}>settings</p><p className="mt-1 font-display text-lg italic">Privacy, App Lock & animations</p></div>
          <ChevronRight className="size-4 text-ink-soft" />
        </Link>

        <Link
          to="/security"
          className={`${card} mt-4 flex items-center gap-4 bg-butter/45 transition-transform hover:-translate-y-0.5`}
        >
          <span className="grid size-11 shrink-0 place-items-center rounded-2xl bg-cream ring-1 ring-line">
            <KeyRound className="size-5 text-terra" />
          </span>
          <div className="grow">
            <p className={mono}>password & security</p>
            <p className="mt-1 font-display text-lg italic">
              Password, email verification & recovery
            </p>
          </div>
          <ChevronRight className="size-4 text-ink-soft" />
        </Link>

        <section className={`${card} mt-4 bg-cream/55`}>
          <p className={mono}>account</p>
          <button
            onClick={() => supabase.auth.signOut().then(() => navigate({ to: "/auth" }))}
            className="mt-3 flex w-full items-center justify-center gap-2 rounded-2xl bg-paper/70 py-3 text-sm font-medium ring-1 ring-line"
          >
            <LogOut className="size-4 text-ink-soft" /> Log out
          </button>

          {profile.pair_id && (
            <div className="mt-3">
              <button
                onClick={() => setUnlinkOpen((value) => !value)}
                className="flex w-full items-center justify-center gap-2 rounded-2xl bg-paper/70 py-3 text-sm font-medium ring-1 ring-line"
              >
                <HeartCrack className="size-4 text-ink-soft" /> Unlink from your person
              </button>
              {unlinkOpen && (
                <div className="mt-2">
                  <p className="px-1 text-xs leading-relaxed text-ink-soft">
                    Verify with your password or email code before unlinking. Your account stays.
                  </p>
                  <AccountVerification
                    email={email}
                    actionLabel="Verify & unlink"
                    busy={unlink.isPending}
                    onVerified={() => unlink.mutateAsync()}
                  />
                </div>
              )}
            </div>
          )}

          <div className="mt-3">
            <button
              onClick={() => setDeleteOpen((value) => !value)}
              className="flex w-full items-center justify-center gap-2 rounded-2xl bg-paper/70 py-3 text-sm font-medium text-terra ring-1 ring-line"
            >
              <ShieldAlert className="size-4" /> Delete my account
            </button>
            {deleteOpen && (
              <div className="mt-2">
                <p className="px-1 text-xs leading-relaxed text-ink-soft">
                  This permanently deletes your account. Password or email verification is required.
                </p>
                <AccountVerification
                  email={email}
                  actionLabel="Verify & delete forever"
                  busy={removeAccount.isPending}
                  onVerified={() => removeAccount.mutateAsync()}
                />
              </div>
            )}
          </div>
        </section>
      </div>
    </div>
  );
}
