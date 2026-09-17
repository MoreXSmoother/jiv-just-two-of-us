import { createFileRoute, useNavigate, Link } from "@tanstack/react-router";
import { useEffect, useRef, useState } from "react";
import type { RealtimeChannel } from "@supabase/supabase-js";
import type { Json } from "@/integrations/supabase/types";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { format, isSameDay } from "date-fns";
import { toast } from "sonner";
import {
  ArrowLeft,
  Check,
  CheckCheck,
  Bookmark,
  CheckCircle2,
  Copy,
  Images,
  Mic,
  MoreHorizontal,
  Paperclip,
  Pencil,
  Reply,
  Send,
  Smile,
  Search,
  Trash2,
  X,
  Settings2,
  MapPin,
  Contact,
  Phone,
  Video,
  Download,
  FileText,
  PhoneCall,
  Clock3,
} from "lucide-react";
import { supabase } from "@/integrations/supabase/client";
import { useSession } from "@/hooks/use-session";
import { fetchHome } from "@/lib/jiv";
import { getJivDoll } from "@/lib/jiv-dolls";
import { JivLogo } from "@/components/jiv-logo";
import { JivDoll } from "@/components/jiv-doll";
import { SharedMediaPanel } from "@/components/shared-media-panel";
import { ChatOptionsPanel } from "@/components/chat-options-panel";
import { GifPicker, type GifChoice } from "@/components/gif-picker";
import { CallOverlay, type CallKind } from "@/components/call-overlay";
import {
  expiryTimestamp,
  getChatTheme,
  getExpiry,
  type ChatTheme,
  type ExpiryOption,
} from "@/lib/chat-preferences";

type Message = {
  id: string;
  pair_id: string;
  sender_id: string;
  body: string;
  created_at: string;
  reply_to_id: string | null;
  media_path: string | null;
  media_type: string | null;
  media_name: string | null;
  edited_at: string | null;
  deleted_at: string | null;
  pinned_at: string | null;
  pinned_by: string | null;
  expires_at: string | null;
  message_kind:
    "text" | "image" | "video" | "voice" | "gif" | "location" | "contact" | "file" | "system";
  metadata: Record<string, unknown>;
};
type Reaction = { id: string; message_id: string; user_id: string; emoji: string };
type Read = { message_id: string; user_id: string; read_at: string };
const mono = "font-mono text-[10px] uppercase tracking-[0.22em] text-ink-soft";
const emojis = ["❤️", "😂", "🥹", "😍", "😘", "😭", "🔥", "👍"];

export const Route = createFileRoute("/chat")({
  head: () => ({
    meta: [
      { title: "Chat · Jiv — Just Two of Us" },
      {
        name: "description",
        content: "A private, real-time conversation just between the two of you.",
      },
    ],
  }),
  component: ChatRoute,
});

function ChatRoute() {
  const navigate = useNavigate();
  const session = useSession();
  const userId = session?.user.id;
  useEffect(() => {
    if (session === null) navigate({ to: "/auth" });
  }, [session, navigate]);
  const { data, isFetching } = useQuery({
    queryKey: ["home", userId],
    queryFn: () => fetchHome(userId!),
    enabled: !!userId,
  });
  useEffect(() => {
    if (data && !data.pair && !isFetching) navigate({ to: "/onboarding" });
  }, [data, isFetching, navigate]);
  if (session === undefined || !data?.pair)
    return (
      <div className="flex min-h-screen items-center justify-center bg-paper">
        <JivLogo className="h-24 w-24 opacity-50" />
      </div>
    );
  return (
    <Chat
      pairId={data.pair.id}
      userId={userId!}
      partnerName={data.partner?.display_name ?? "your person"}
      partnerId={data.partner?.id ?? ""}
      partnerGender={data.partner?.gender ?? null}
      partnerDollId={data.partner?.doll_id ?? 1}
    />
  );
}

function Chat({
  pairId,
  userId,
  partnerName,
  partnerId,
  partnerGender,
  partnerDollId,
}: {
  pairId: string;
  userId: string;
  partnerName: string;
  partnerId: string;
  partnerGender: string | null;
  partnerDollId: number;
}) {
  const qc = useQueryClient();
  const chatChannel = useRef<RealtimeChannel | null>(null);
  const [draft, setDraft] = useState("");
  const [editing, setEditing] = useState<Message | null>(null);
  const [replying, setReplying] = useState<Message | null>(null);
  const [menu, setMenu] = useState<string | null>(null);
  const [picker, setPicker] = useState<string | null>(null);
  const [recording, setRecording] = useState(false);
  const [recordingSeconds, setRecordingSeconds] = useState(0);
  const recordingTimer = useRef<number | undefined>(undefined);
  const [typing, setTyping] = useState(false);
  const [online, setOnline] = useState(false);
  const [partnerDoll, setPartnerDoll] = useState(partnerDollId);
  const [partnerGenderLive, setPartnerGenderLive] = useState(partnerGender);
  const [dollMoment, setDollMoment] = useState<
    "online" | "typing" | "seen" | "message" | "sleeping"
  >("sleeping");
  const dollMomentTimer = useRef<number | undefined>(undefined);
  const partnerOnlineRef = useRef(false);
  const partnerPresenceRef = useRef(false);
  const lastPartnerActivityAt = useRef(0);
  const typingRef = useRef(false);
  const partnerOfflineTimer = useRef<number | undefined>(undefined);
  const typingStopTimer = useRef<number | undefined>(undefined);
  const lastTypingSignalAt = useRef(0);
  const [searchOpen, setSearchOpen] = useState(false);
  const [search, setSearch] = useState("");
  const [mediaOpen, setMediaOpen] = useState(false);
  const [gifOpen, setGifOpen] = useState(false);
  const [callStart, setCallStart] = useState<{ kind: CallKind; nonce: number } | null>(null);
  const [optionsOpen, setOptionsOpen] = useState(false);
  const [chatTheme, setChatThemeState] = useState<ChatTheme>(() => getChatTheme(pairId));
  const [expiry, setExpiryState] = useState<ExpiryOption>(() => getExpiry(pairId));
  const [savedIds, setSavedIds] = useState<string[]>([]);
  const [selectedIds, setSelectedIds] = useState<string[]>([]);
  const [vaultOpen, setVaultOpen] = useState<"pinned" | "saved" | null>(null);
  const [searchMode, setSearchMode] = useState<"all" | "text" | "media" | "links">("all");
  const pendingReadBroadcast = useRef<string[]>([]);
  useEffect(() => {
    const onCallBack = (event: Event) => {
      const kind = (event as CustomEvent<{ kind?: CallKind }>).detail?.kind;
      if (kind === "voice" || kind === "video") setCallStart({ kind, nonce: Date.now() });
    };
    window.addEventListener("jiv:start-call", onCallBack);
    return () => window.removeEventListener("jiv:start-call", onCallBack);
  }, []);
  useEffect(() => {
    const refresh = () => {
      setChatThemeState(getChatTheme(pairId));
      setExpiryState(getExpiry(pairId));
    };
    window.addEventListener("jiv:chat-preferences", refresh);
    return () => window.removeEventListener("jiv:chat-preferences", refresh);
  }, [pairId]);
  const bottom = useRef<HTMLDivElement>(null);
  const messagesViewport = useRef<HTMLDivElement>(null);
  const shouldAutoScroll = useRef(true);
  const fileRef = useRef<HTMLInputElement>(null);
  const mediaRef = useRef<MediaRecorder | null>(null);
  const chunks = useRef<Blob[]>([]);
  const voiceStartedAt = useRef(0);
  useEffect(() => {
    try {
      setSavedIds(JSON.parse(localStorage.getItem("jiv:saved:" + pairId) || "[]"));
    } catch (error) {
      console.warn("Could not restore saved messages", error);
    }
  }, [pairId]);
  const key = ["messages", pairId] as const;
  const reactionsKey = ["message-reactions", pairId] as const;
  const readsKey = ["message-reads", pairId] as const;
  const { data: messages = [], isLoading } = useQuery({
    queryKey: key,
    queryFn: async () => {
      const { data, error } = await supabase
        .from("messages")
        .select("*")
        .eq("pair_id", pairId)
        .or(`expires_at.is.null,expires_at.gt.${new Date().toISOString()}`)
        .order("created_at", { ascending: true });
      if (error) throw error;
      return data as Message[];
    },
    // Realtime is the primary path. This lightweight DB sync is a hard fallback
    // so chat never depends on a browser/WebSocket Realtime subscription being healthy.
  });
  const { data: reactions = [] } = useQuery({
    queryKey: reactionsKey,
    queryFn: async () => {
      const { data, error } = await supabase
        .from("message_reactions")
        .select("*")
        .in(
          "message_id",
          messages.map((m) => m.id),
        );
      if (error) throw error;
      return data as Reaction[];
    },
    enabled: messages.length > 0,
  });
  const { data: reads = [] } = useQuery({
    queryKey: readsKey,
    queryFn: async () => {
      const { data, error } = await supabase
        .from("message_reads")
        .select("*")
        .in(
          "message_id",
          messages.map((m) => m.id),
        );
      if (error) throw error;
      return data as Read[];
    },
    enabled: messages.length > 0,
  });
  useEffect(() => {
    let disposed = false;
    let reconnectTimer: number | undefined;
    let fallbackTimer: number | undefined;
    let activityHeartbeatTimer: number | undefined;
    let activeChannel: RealtimeChannel | null = null;
    const setup = async () => {
      const {
        data: { session },
      } = await supabase.auth.getSession();
      if (session?.access_token) await supabase.realtime.setAuth(session.access_token);
      const { data: myProfile } = await supabase
        .from("profiles")
        .select("doll_id, gender")
        .eq("id", userId)
        .maybeSingle();
      if (disposed) return;
      if (activeChannel) {
        await supabase.removeChannel(activeChannel);
        activeChannel = null;
      }
      const ch = supabase
        .channel(`chat:${pairId}`, {
          config: {
            private: true,
            broadcast: { ack: true },
            presence: { key: userId },
          },
        })
        .on("presence", { event: "sync" }, () => {
          const state = ch.presenceState() as Record<
            string,
            Array<{ userId?: string; online?: boolean; dollId?: number; gender?: string | null }>
          >;
          const partnerEntry = Object.entries(state).find(([key]) => key !== userId);
          const partner = partnerEntry?.[1]?.[0];
          const isOnline = Boolean(partnerEntry);
          partnerPresenceRef.current = isOnline;
          partnerOnlineRef.current = isOnline;
          setOnline(isOnline);
          if (partner?.dollId) setPartnerDoll(partner.dollId);
          if (partner?.gender) setPartnerGenderLive(partner.gender);
          if (!typingRef.current) setDollMoment(isOnline ? "online" : "sleeping");
        })
        .on("presence", { event: "join" }, ({ key }) => {
          if (key !== userId) {
            partnerPresenceRef.current = true;
            partnerOnlineRef.current = true;
            setOnline(true);
            if (!typingRef.current) setDollMoment("online");
          }
        })
        .on("presence", { event: "leave" }, ({ key }) => {
          if (key !== userId) {
            const state = ch.presenceState() as Record<
              string,
              Array<{ userId?: string; online?: boolean; dollId?: number; gender?: string | null }>
            >;
            const partnerStillPresent = Object.keys(state).some(
              (presenceKey) => presenceKey !== userId,
            );
            partnerPresenceRef.current = partnerStillPresent;
            partnerOnlineRef.current = partnerStillPresent;
            setOnline(partnerStillPresent);
            if (!partnerStillPresent) {
              typingRef.current = false;
              setTyping(false);
              setDollMoment("sleeping");
            }
          }
        })
        .on("broadcast", { event: "typing" }, ({ payload }) => {
          if (payload.userId !== userId) {
            lastPartnerActivityAt.current = Date.now();
            partnerOnlineRef.current = true;
            setOnline(true);
            typingRef.current = !!payload.typing;
            setTyping(!!payload.typing);
            setDollMoment(payload.typing ? "typing" : "online");
            if (partnerOfflineTimer.current) window.clearTimeout(partnerOfflineTimer.current);
            partnerOfflineTimer.current = window.setTimeout(() => {
              typingRef.current = false;
              setTyping(false);
              const stale = Date.now() - lastPartnerActivityAt.current >= 21000;
              if (!partnerPresenceRef.current && stale) {
                partnerOnlineRef.current = false;
                setOnline(false);
                setDollMoment("sleeping");
              }
            }, 22000);
          }
        })
        .on("broadcast", { event: "activity" }, ({ payload }) => {
          if (payload.userId === userId) return;
          lastPartnerActivityAt.current = Date.now();
          partnerOnlineRef.current = true;
          setOnline(true);
          const isTyping = !!payload.typing;
          typingRef.current = isTyping;
          setTyping(isTyping);
          setDollMoment(isTyping ? "typing" : "online");
          if (partnerOfflineTimer.current) window.clearTimeout(partnerOfflineTimer.current);
          partnerOfflineTimer.current = window.setTimeout(() => {
            typingRef.current = false;
            setTyping(false);
            const stale = Date.now() - lastPartnerActivityAt.current >= 9000;
            if (!partnerPresenceRef.current && stale) {
              partnerOnlineRef.current = false;
              setOnline(false);
              setDollMoment("sleeping");
            }
          }, 10000);
        })
        .on("broadcast", { event: "doll_changed" }, ({ payload }) => {
          if (payload.userId !== userId) {
            if (Number.isInteger(payload.dollId)) setPartnerDoll(payload.dollId);
            if (payload.gender) setPartnerGenderLive(payload.gender);
            setDollMoment("message");
            if (dollMomentTimer.current) window.clearTimeout(dollMomentTimer.current);
            dollMomentTimer.current = window.setTimeout(
              () => setDollMoment(partnerOnlineRef.current ? "online" : "sleeping"),
              1200,
            );
          }
        })
        .on("broadcast", { event: "reaction_changed" }, ({ payload }) => {
          const reaction = payload.reaction as Reaction | undefined;
          if (!reaction?.id || !reaction.message_id) return;
          if (payload.operation === "DELETE") {
            qc.setQueryData<Reaction[]>(reactionsKey, (current = []) =>
              current.filter((r) => r.id !== reaction.id),
            );
            return;
          }
          qc.setQueryData<Reaction[]>(reactionsKey, (current = []) =>
            current.some((r) => r.id === reaction.id) ? current : [...current, reaction],
          );
        })
        .on("broadcast", { event: "reactions_sync" }, ({ payload }) => {
          if (!Array.isArray(payload.reactions)) return;
          qc.setQueryData<Reaction[]>(reactionsKey, payload.reactions as Reaction[]);
        })
        .on("broadcast", { event: "message_created" }, ({ payload }) => {
          const incoming = payload.message as Message | undefined;
          if (!incoming?.id || incoming.pair_id !== pairId) return;
          if (payload.operation === "DELETE") {
            qc.setQueryData<Message[]>(key, (current = []) =>
              current.filter((m) => m.id !== incoming.id),
            );
            return;
          }
          qc.setQueryData<Message[]>(key, (current = []) => {
            const index = current.findIndex((m) => m.id === incoming.id);
            if (index < 0)
              return [...current, incoming].sort((a, b) =>
                a.created_at.localeCompare(b.created_at),
              );
            const next = [...current];
            next[index] = incoming;
            return next;
          });
          if (incoming.sender_id !== userId) {
            lastPartnerActivityAt.current = Date.now();
            partnerOnlineRef.current = true;
            setOnline(true);
            setDollMoment("message");
            if (partnerOfflineTimer.current) window.clearTimeout(partnerOfflineTimer.current);
            partnerOfflineTimer.current = window.setTimeout(() => {
              typingRef.current = false;
              setTyping(false);
              const stale = Date.now() - lastPartnerActivityAt.current >= 21000;
              if (!partnerPresenceRef.current && stale) {
                partnerOnlineRef.current = false;
                setOnline(false);
                setDollMoment("sleeping");
              }
            }, 22000);
            if (dollMomentTimer.current) window.clearTimeout(dollMomentTimer.current);
            dollMomentTimer.current = window.setTimeout(
              () => setDollMoment(partnerOnlineRef.current ? "online" : "sleeping"),
              1200,
            );
          }
        })
        .on("broadcast", { event: "message_read" }, ({ payload }) => {
          if (payload.userId === userId || !Array.isArray(payload.messageIds)) return;
          setDollMoment("seen");
          if (dollMomentTimer.current) window.clearTimeout(dollMomentTimer.current);
          dollMomentTimer.current = window.setTimeout(
            () => setDollMoment(partnerOnlineRef.current ? "online" : "sleeping"),
            1400,
          );
          const readAt = payload.readAt ?? new Date().toISOString();
          qc.setQueryData<Read[]>(readsKey, (current = []) => {
            const next = [...current];
            for (const messageId of payload.messageIds as string[]) {
              if (!next.some((r) => r.message_id === messageId && r.user_id === payload.userId)) {
                next.push({ message_id: messageId, user_id: payload.userId, read_at: readAt });
              }
            }
            return next;
          });
        })
        .subscribe(async (status, err) => {
          if (status === "SUBSCRIBED") {
            activeChannel = ch;
            chatChannel.current = ch;
            if (reconnectTimer) {
              window.clearTimeout(reconnectTimer);
              reconnectTimer = undefined;
            }
            if (fallbackTimer) {
              window.clearInterval(fallbackTimer);
              fallbackTimer = undefined;
            }
            await ch.track({
              online: true,
              userId,
              dollId: myProfile?.doll_id ?? 1,
              gender: myProfile?.gender ?? null,
            });
            const announceActivity = async (isTyping = false) => {
              const { error } = await supabase.rpc("broadcast_chat_activity", {
                _typing: isTyping,
              });
              if (error) console.warn("Jiv doll activity broadcast failed", error.message);
            };
            await announceActivity(false);
            if (activityHeartbeatTimer) window.clearInterval(activityHeartbeatTimer);
            activityHeartbeatTimer = window.setInterval(() => {
              if (document.visibilityState === "visible") void announceActivity(typingRef.current);
            }, 4000);
            const onVisibilityChange = () => {
              if (document.visibilityState === "visible") void announceActivity(typingRef.current);
            };
            document.addEventListener("visibilitychange", onVisibilityChange);
            (ch as RealtimeChannel & { __jivCleanup?: () => void }).__jivCleanup = () =>
              document.removeEventListener("visibilitychange", onVisibilityChange);
            const pending = [...pendingReadBroadcast.current];
            pendingReadBroadcast.current = [];
            if (pending.length) {
              await ch.send({
                type: "broadcast",
                event: "message_read",
                payload: { userId, messageIds: pending, readAt: new Date().toISOString() },
              });
            }
          } else if (status === "CHANNEL_ERROR" || status === "TIMED_OUT" || status === "CLOSED") {
            console.error("Jiv chat realtime subscription failed", status, err);
            chatChannel.current = null;
            if (!disposed) {
              if (!fallbackTimer) {
                fallbackTimer = window.setInterval(() => {
                  void qc.invalidateQueries({ queryKey: key });
                  void qc.invalidateQueries({ queryKey: reactionsKey });
                }, 2000);
              }
              reconnectTimer = window.setTimeout(() => {
                void setup();
              }, 1500);
            }
          }
        });
    };
    void setup();
    return () => {
      disposed = true;
      if (reconnectTimer) window.clearTimeout(reconnectTimer);
      if (fallbackTimer) window.clearInterval(fallbackTimer);
      if (activityHeartbeatTimer) window.clearInterval(activityHeartbeatTimer);
      if (dollMomentTimer.current) window.clearTimeout(dollMomentTimer.current);
      if (partnerOfflineTimer.current) window.clearTimeout(partnerOfflineTimer.current);
      if (typingStopTimer.current) window.clearTimeout(typingStopTimer.current);
      chatChannel.current = null;
      if (activeChannel) {
        (activeChannel as RealtimeChannel & { __jivCleanup?: () => void }).__jivCleanup?.();
        void supabase.removeChannel(activeChannel);
      }
    };
  }, [pairId, userId, qc]);
  useEffect(() => {
    if (!messages.length || document.visibilityState !== "visible") return;
    const unreadIds = messages.filter((m) => m.sender_id !== userId).map((m) => m.id);
    if (!unreadIds.length) return;
    const readAt = new Date().toISOString();
    let cancelled = false;
    void supabase
      .from("message_reads")
      .upsert(
        unreadIds.map((message_id) => ({ message_id, user_id: userId, read_at: readAt })),
        { onConflict: "message_id,user_id" },
      )
      .then(({ error }) => {
        if (cancelled) return;
        if (error) {
          toast.error("Couldn't update read status");
          return;
        }
        qc.setQueryData<Read[]>(readsKey, (current = []) => {
          const next = [...current];
          for (const messageId of unreadIds) {
            const index = next.findIndex((r) => r.message_id === messageId && r.user_id === userId);
            const value = { message_id: messageId, user_id: userId, read_at: readAt };
            if (index >= 0) next[index] = value;
            else next.push(value);
          }
          return next;
        });
        if (chatChannel.current) {
          void chatChannel.current.send({
            type: "broadcast",
            event: "message_read",
            payload: { userId, messageIds: unreadIds, readAt },
          });
        } else {
          pendingReadBroadcast.current = Array.from(
            new Set([...pendingReadBroadcast.current, ...unreadIds]),
          );
        }
      });
    return () => {
      cancelled = true;
    };
  }, [messages, userId, qc]);
  useEffect(() => {
    if (!shouldAutoScroll.current) return;
    requestAnimationFrame(() =>
      bottom.current?.scrollIntoView({ behavior: "smooth", block: "end" }),
    );
  }, [messages.length]);
  const send = useMutation({
    mutationFn: async ({
      body,
      replyTo,
      mediaPath,
      mediaType,
      mediaName,
      messageKind,
      metadata,
    }: {
      body: string;
      replyTo: string | null;
      mediaPath: string | null;
      mediaType: string | null;
      mediaName: string | null;
      messageKind: Message["message_kind"];
      metadata: Record<string, unknown>;
    }) =>
      supabase
        .from("messages")
        .insert({
          pair_id: pairId,
          sender_id: userId,
          body,
          reply_to_id: replyTo,
          media_path: mediaPath,
          media_type: mediaType,
          media_name: mediaName,
          expires_at: expiryTimestamp(expiry),
          message_kind: messageKind,
          metadata: metadata as Json,
        })
        .select()
        .single()
        .then(({ data, error }) => {
          if (error) throw error;
          return data;
        }),
    onSuccess: (message) => {
      console.info("[Jiv push] invoking send-chat-push", { message_id: message.id });
      toast.info("Push: sending…", { id: "jiv-push-diagnostic" });
      void (async () => {
        try {
          const getFreshAccessToken = async (forceRefresh = false) => {
            const { data } = await supabase.auth.getSession();
            let session = data.session;
            const expiresAt = session?.expires_at ?? 0;
            if (forceRefresh || !session || expiresAt <= Math.floor(Date.now() / 1000) + 60) {
              const refreshed = await supabase.auth.refreshSession();
              if (refreshed.error) throw new Error(`Session refresh failed: ${refreshed.error.message}`);
              session = refreshed.data.session;
            }
            if (!session?.access_token) throw new Error("No active session");
            return session.access_token;
          };
          let accessToken = await getFreshAccessToken();
          const supabaseUrl = import.meta.env["VITE_SUPABASE_URL"] || "https://cutyllluzgyimmaxejfc.supabase.co";
          const publishableKey = import.meta.env["VITE_SUPABASE_PUBLISHABLE_KEY"] || import.meta.env["VITE_SUPABASE_ANON_KEY"];
          const sendPush = (token: string) => fetch(`${supabaseUrl}/functions/v1/send-chat-push`, {
            method: "POST",
            headers: {
              Authorization: `Bearer ${token}`,
              apikey: publishableKey,
              "Content-Type": "application/json",
            },
            body: JSON.stringify({ message_id: message.id }),
          });
          let response = await sendPush(accessToken);
          if (response.status === 401) {
            accessToken = await getFreshAccessToken(true);
            response = await sendPush(accessToken);
          }
          const raw = await response.text();
          let data: any = null;
          try { data = raw ? JSON.parse(raw) : null; } catch { data = { raw }; }
          console.info("[Jiv push] delivery response", { status: response.status, data });
          if (!response.ok) {
            throw new Error(data?.error || data?.message || raw || `HTTP ${response.status}`);
          }
          if (data?.failed > 0 && data?.sent > 0) {
            const unregistered = (data.results ?? []).filter((result: { ok?: boolean; status?: string }) => !result.ok && result.status === "UNREGISTERED").length;
            const detail = unregistered > 0
              ? `Push sent ✓ (${data.sent}/${data.total}) · ${unregistered} stale device removed`
              : `Push sent ✓ (${data.sent}/${data.total})`;
            toast.success(detail, { id: "jiv-push-diagnostic", duration: 5000 });
            return;
          }
          if (data?.failed > 0) {
            const detail = data.results?.find((result: { ok?: boolean }) => !result.ok)?.detail;
            toast.warning(detail ? `Push not delivered: ${detail}` : "No active push device", { id: "jiv-push-diagnostic", duration: 6000 });
            return;
          }
          if (data?.sent > 0) {
            toast.success(`Push sent ✓ (${data.sent}/${data.total})`, { id: "jiv-push-diagnostic", duration: 5000 });
            return;
          }
          toast.warning(`Push not sent: ${data?.reason || data?.error || data?.raw || "empty response"}`, { id: "jiv-push-diagnostic", duration: 7000 });
        } catch (error) {
          console.error("Jiv push request failed", error);
          toast.error(`Push request failed: ${error instanceof Error ? error.message : String(error)}`, { id: "jiv-push-diagnostic", duration: 7000 });
        }
      })();
      setDraft("");
      setReplying(null);
      shouldAutoScroll.current = true;
      if (typingStopTimer.current) window.clearTimeout(typingStopTimer.current);
      void supabase.rpc("broadcast_chat_activity", { _typing: false });
      qc.setQueryData<Message[]>(key, (current = []) =>
        current.some((m) => m.id === message.id)
          ? current
          : [...current, message as Message].sort((a, b) =>
              a.created_at.localeCompare(b.created_at),
            ),
      );
    },
    onError: (e: Error) => toast.error(e.message),
  });
  const edit = useMutation({
    mutationFn: async ({ id, body }: { id: string; body: string }) => {
      const { error } = await supabase
        .from("messages")
        .update({ body, edited_at: new Date().toISOString() })
        .eq("id", id);
      if (error) throw error;
    },
    onSuccess: () => {
      setEditing(null);
      setDraft("");
      if (typingStopTimer.current) window.clearTimeout(typingStopTimer.current);
      void supabase.rpc("broadcast_chat_activity", { _typing: false });
      qc.invalidateQueries({ queryKey: key });
    },
  });
  const remove = useMutation({
    mutationFn: async (id: string) => {
      const { error } = await supabase
        .from("messages")
        .update({
          body: "",
          deleted_at: new Date().toISOString(),
          media_path: null,
          media_type: null,
          media_name: null,
        })
        .eq("id", id);
      if (error) throw error;
    },
    onSuccess: () => {
      setMenu(null);
      qc.invalidateQueries({ queryKey: key });
    },
  });
  const react = useMutation({
    mutationFn: async ({ id, emoji }: { id: string; emoji: string }) => {
      const existing = reactions.find(
        (r) => r.message_id === id && r.user_id === userId && r.emoji === emoji,
      );
      const result = existing
        ? await supabase.from("message_reactions").delete().eq("id", existing.id)
        : await supabase
            .from("message_reactions")
            .insert({ message_id: id, user_id: userId, emoji });
      if (result.error) throw result.error;
    },
    onSuccess: () => {
      setPicker(null);
      qc.invalidateQueries({ queryKey: reactionsKey });
    },
  });
  const upload = async (file: File) => {
    if (file.size > 25 * 1024 * 1024) {
      toast.error("Keep files under 25 MB");
      return;
    }
    try {
      const ext = file.name.split(".").pop() ?? "bin";
      const path = `${pairId}/${userId}/${crypto.randomUUID()}.${ext}`;
      const { error } = await supabase.storage.from("chat-media").upload(path, file);
      if (error) throw error;
      await send.mutateAsync({
        body: "",
        replyTo: replying?.id ?? null,
        mediaPath: path,
        mediaType: file.type,
        mediaName: file.name,
        messageKind: file.type.startsWith("image/")
          ? "image"
          : file.type.startsWith("video/")
            ? "video"
            : file.type.startsWith("audio/")
              ? "voice"
              : "file",
        metadata: { fileName: file.name, size: file.size, mimeType: file.type },
      });
    } catch (e) {
      toast.error(e instanceof Error ? e.message : "Upload failed");
    }
  };
  const stopVoice = () => {
    if (mediaRef.current?.state === "recording") mediaRef.current.stop();
  };
  const startVoice = async () => {
    if (recording) {
      stopVoice();
      return;
    }
    if (!navigator.mediaDevices?.getUserMedia) {
      toast.error("Voice recording isn't supported here");
      return;
    }
    try {
      const stream = await navigator.mediaDevices.getUserMedia({ audio: true });
      const rec = new MediaRecorder(stream);
      chunks.current = [];
      rec.ondataavailable = (e) => {
        if (e.data.size) chunks.current.push(e.data);
      };
      rec.onstop = async () => {
        stream.getTracks().forEach((t) => t.stop());
        const blob = new Blob(chunks.current, { type: rec.mimeType || "audio/webm" });
        const path = `${pairId}/${userId}/${crypto.randomUUID()}.webm`;
        const { error } = await supabase.storage
          .from("chat-media")
          .upload(path, blob, { contentType: blob.type });
        if (error) {
          toast.error(error.message);
          return;
        }
        await send.mutateAsync({
          body: "",
          replyTo: replying?.id ?? null,
          mediaPath: path,
          mediaType: blob.type,
          mediaName: "voice message",
          messageKind: "voice",
          metadata: { durationMs: Math.max(0, Date.now() - voiceStartedAt.current) },
        });
        setRecording(false);
        setRecordingSeconds(0);
        if (recordingTimer.current) {
          window.clearInterval(recordingTimer.current);
          recordingTimer.current = undefined;
        }
      };
      mediaRef.current = rec;
      voiceStartedAt.current = Date.now();
      setRecordingSeconds(0);
      rec.start();
      setRecording(true);
      recordingTimer.current = window.setInterval(() => {
        const seconds = Math.floor((Date.now() - voiceStartedAt.current) / 1000);
        setRecordingSeconds(seconds);
        if (seconds >= 120) stopVoice();
      }, 250);
    } catch (e) {
      toast.error(e instanceof Error ? e.message : "Microphone permission denied");
      setRecording(false);
    }
  };
  const toggleSelect = (id: string) => {
    setSelectedIds((current) =>
      current.includes(id) ? current.filter((x) => x !== id) : [...current, id],
    );
    setMenu(null);
    setPicker(null);
  };
  const clearSelection = () => setSelectedIds([]);
  const saveSelected = () => {
    const next = Array.from(new Set([...savedIds, ...selectedIds]));
    setSavedIds(next);
    localStorage.setItem("jiv:saved:" + pairId, JSON.stringify(next));
    toast.success(`${selectedIds.length} message${selectedIds.length === 1 ? "" : "s"} saved`);
    clearSelection();
  };
  const forwardSelected = async () => {
    const chosen = messages.filter((m) => selectedIds.includes(m.id));
    if (!chosen.length) return;
    try {
      for (const m of chosen) {
        await send.mutateAsync({
          body: m.body,
          replyTo: null,
          mediaPath: m.media_path,
          mediaType: m.media_type,
          mediaName: m.media_name,
          messageKind: m.message_kind,
          metadata: { ...m.metadata, forwardedFromId: m.id, forwardedFromSenderId: m.sender_id },
        });
      }
      toast.success(`${chosen.length} message${chosen.length === 1 ? "" : "s"} forwarded`);
      clearSelection();
    } catch (e) {
      toast.error(e instanceof Error ? e.message : "Couldn't forward messages");
    }
  };
  const toggleSave = (id: string) => {
    const next = savedIds.includes(id) ? savedIds.filter((x) => x !== id) : [...savedIds, id];
    setSavedIds(next);
    localStorage.setItem("jiv:saved:" + pairId, JSON.stringify(next));
    setMenu(null);
  };
  const copyMessage = async (m: Message) => {
    if (!m.body) {
      toast.error("There is no text to copy");
      return;
    }
    try {
      await navigator.clipboard.writeText(m.body);
      toast.success("Copied");
    } catch {
      toast.error("Couldn’t copy");
    }
    setMenu(null);
  };
  const shareMessage = async (m: Message) => {
    const text = m.body || m.media_name || "Shared from Jiv";
    try {
      if (navigator.share) await navigator.share({ text });
      else await navigator.clipboard.writeText(text);
    } catch (error) {
      if ((error as DOMException)?.name !== "AbortError")
        toast.error("Couldn’t share this message");
    }
    setMenu(null);
  };
  const pinMessage = useMutation({
    mutationFn: async (m: Message) => {
      const { error } = await supabase
        .from("messages")
        .update({
          pinned_at: m.pinned_at ? null : new Date().toISOString(),
          pinned_by: m.pinned_at ? null : userId,
        })
        .eq("id", m.id);
      if (error) throw error;
    },
    onSuccess: () => {
      setMenu(null);
      qc.invalidateQueries({ queryKey: key });
    },
    onError: (e: Error) => toast.error(e.message),
  });
  const sendRich = async (
    messageKind: Message["message_kind"],
    metadata: Record<string, unknown>,
    body = "",
  ) => {
    await send.mutateAsync({
      body,
      replyTo: replying?.id ?? null,
      mediaPath: null,
      mediaType: null,
      mediaName: null,
      messageKind,
      metadata,
    });
  };
  const sendGif = async (gif: GifChoice) => {
    await sendRich("gif", { url: gif.url, preview: gif.preview, title: gif.title });
  };
  const sendLocation = async () => {
    if (!navigator.geolocation) {
      toast.error("Location isn't supported here");
      return;
    }
    navigator.geolocation.getCurrentPosition(
      ({ coords }) => {
        void sendRich("location", {
          latitude: coords.latitude,
          longitude: coords.longitude,
          mapsUrl: `https://www.google.com/maps?q=${coords.latitude},${coords.longitude}`,
        });
      },
      () => {
        toast.error("Location permission was denied");
      },
      { enableHighAccuracy: true, timeout: 10000, maximumAge: 60000 },
    );
  };
  const sendContact = async () => {
    const name = prompt("Contact name");
    if (!name?.trim()) return;
    const phone = prompt("Phone number");
    if (!phone?.trim()) return;
    await sendRich("contact", { name: name.trim(), phone: phone.trim() });
  };
  const submit = () => {
    const body = draft.trim();
    if (!body) return;
    if (editing) edit.mutate({ id: editing.id, body });
    else
      send.mutate({
        body,
        replyTo: replying?.id ?? null,
        mediaPath: null,
        mediaType: null,
        mediaName: null,
        messageKind: "text",
        metadata: {},
      });
  };
  const broadcastTyping = (value: string) => {
    setDraft(value);
    const isTyping = value.trim().length > 0;
    const now = Date.now();
    if (!isTyping || now - lastTypingSignalAt.current >= 700) {
      lastTypingSignalAt.current = now;
      void chatChannel.current?.send({
        type: "broadcast",
        event: "typing",
        payload: { userId, typing: isTyping },
      });
      void supabase.rpc("broadcast_chat_activity", { _typing: isTyping });
    }
    if (typingStopTimer.current) window.clearTimeout(typingStopTimer.current);
    if (isTyping) {
      typingStopTimer.current = window.setTimeout(() => {
        void chatChannel.current?.send({
          type: "broadcast",
          event: "typing",
          payload: { userId, typing: false },
        });
        void supabase.rpc("broadcast_chat_activity", { _typing: false });
      }, 1800);
    }
  };
  const replyText = (m: Message) => (m.deleted_at ? "Deleted message" : (m.media_name ?? m.body));
  const formatRecordingTime = (seconds: number) =>
    `${Math.floor(seconds / 60)}:${String(seconds % 60).padStart(2, "0")}`;
  const highlightText = (text: string) => {
    const q = search.trim();
    if (!q) return text;
    const escaped = q.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
    return text.split(new RegExp(`(${escaped})`, "ig")).map((part, i) =>
      part.toLowerCase() === q.toLowerCase() ? (
        <mark key={i} className="rounded bg-butter/80 px-0.5">
          {part}
        </mark>
      ) : (
        part
      ),
    );
  };
  const filteredMessages = messages.filter((m) => {
    const matchesSearch =
      !search.trim() ||
      `${m.body} ${m.media_name ?? ""}`.toLowerCase().includes(search.trim().toLowerCase());
    const matchesMode =
      searchMode === "all" ||
      (searchMode === "text" && m.message_kind === "text") ||
      (searchMode === "media" &&
        ["image", "video", "voice", "gif", "file"].includes(m.message_kind)) ||
      (searchMode === "links" && /https?:\/\//i.test(m.body));
    return matchesSearch && matchesMode;
  });
  const searchNeedle = search.trim();
  const highlightSearch = (text: string) => {
    if (!searchNeedle) return text;
    const parts = text.split(new RegExp(`(${escapeRegExp(searchNeedle)})`, "ig"));
    return parts.map((part, index) =>
      part.toLowerCase() === searchNeedle.toLowerCase() ? (
        <mark key={index} className="rounded bg-butter/80 px-0.5 text-inherit">
          {part}
        </mark>
      ) : (
        part
      ),
    );
  };
  const pinnedMessages = messages.filter((m) => m.pinned_at);
  const savedMessages = messages.filter((m) => savedIds.includes(m.id));
  return (
    <div
      className={`flex h-[100dvh] min-h-0 flex-col paper-grain text-ink text-sm ${chatTheme === "rose" ? "bg-rose/20" : chatTheme === "sage" ? "bg-sage/20" : chatTheme === "butter" ? "bg-butter/20" : "bg-paper"}`}
    >
      <div className="flex min-h-0 w-full grow flex-col">
        {selectedIds.length > 0 && (
          <div className="absolute inset-x-3 top-3 z-[60] flex items-center gap-2 rounded-2xl bg-cream px-3 py-2 shadow-lg ring-1 ring-line sm:left-auto sm:right-4 sm:w-[360px]">
            <button
              type="button"
              onClick={clearSelection}
              aria-label="Cancel selection"
              className="rounded-full p-1.5 hover:bg-paper"
            >
              <X className="size-4" />
            </button>
            <span className="font-mono text-[10px] uppercase tracking-[0.18em]">
              {selectedIds.length} selected
            </span>
            <button
              type="button"
              onClick={() => void forwardSelected()}
              className="ml-auto rounded-xl bg-butter px-3 py-2 text-xs ring-1 ring-line"
            >
              Forward
            </button>
            <button
              type="button"
              onClick={() => {
                saveSelected();
                clearSelection();
              }}
              className="rounded-xl bg-paper px-3 py-2 text-xs ring-1 ring-line"
            >
              Save
            </button>
          </div>
        )}
        <header className="relative z-40 flex min-h-16 shrink-0 items-center gap-2 border-b border-line/25 bg-paper/95 px-2 backdrop-blur-md sm:min-h-[72px] sm:gap-3 sm:px-4">
          <Link
            to="/partner-profile"
            aria-label={`Open ${partnerName}'s profile`}
            className="shrink-0"
          >
            <div className="relative">
              <JivDoll
                id={partnerDoll}
                gender={getJivDoll(partnerDoll).gender}
                state={dollMoment}
                size="sm"
              />
              <span
                className={`absolute -bottom-0.5 -right-0.5 size-3 rounded-full border-2 border-paper ${online ? "bg-terra" : "bg-line"}`}
                aria-label={online ? "Online" : "Offline"}
              />
            </div>
          </Link>

          <div className="flex min-w-0 flex-1 items-center gap-1.5 sm:gap-2.5">
            <Link
              to="/"
              aria-label="Home"
              className="grid size-8 shrink-0 place-items-center rounded-full bg-cream/55 text-ink-soft ring-1 ring-line/70 transition-colors hover:bg-cream hover:text-terra"
            >
              <ArrowLeft className="size-3.5" />
            </Link>
            <Link to="/partner-profile" className="min-w-0 max-w-full rounded-xl px-1 py-1 text-left">
              <p className="truncate font-display text-lg italic leading-none sm:text-xl">
                {partnerName}
              </p>
              <p className="mt-1.5 flex items-center gap-1.5 font-mono text-[9px] uppercase tracking-[0.18em] text-ink-soft sm:text-[10px] sm:tracking-[0.22em]">
                <span
                  className={`size-1.5 shrink-0 rounded-full ${online ? "bg-terra" : "bg-line"}`}
                />
                {typing ? "typing…" : online ? "active now" : "sleeping"}
              </p>
            </Link>
          </div>

          <div className="flex shrink-0 items-center gap-0.5 sm:gap-1">
            <button
              type="button"
              aria-label="Start voice call"
              onClick={() => setCallStart({ kind: "voice", nonce: Date.now() })}
              className="grid size-8 shrink-0 place-items-center rounded-full bg-cream/45 ring-1 ring-cream/60 sm:size-9"
            >
              <Phone className="size-3.5 text-ink-soft" />
            </button>
            <button
              type="button"
              aria-label="Start video call"
              onClick={() => setCallStart({ kind: "video", nonce: Date.now() })}
              className="grid size-8 shrink-0 place-items-center rounded-full bg-cream/45 ring-1 ring-cream/60 sm:size-9"
            >
              <Video className="size-3.5 text-ink-soft" />
            </button>
            <button
              type="button"
              aria-label="Chat settings"
              onClick={() => setOptionsOpen((v) => !v)}
              className="grid size-8 shrink-0 place-items-center rounded-full bg-cream/45 ring-1 ring-cream/60 sm:size-9"
            >
              <Settings2 className="size-3.5 text-ink-soft" />
            </button>
            <button
              type="button"
              aria-label="Shared media"
              onClick={() => setMediaOpen(true)}
              className="grid size-8 shrink-0 place-items-center rounded-full bg-cream/45 ring-1 ring-cream/60 sm:size-9"
            >
              <Images className="size-3.5 text-ink-soft" />
            </button>
            <button
              type="button"
              aria-label="Search conversation"
              onClick={() => setSearchOpen((v) => !v)}
              className={`grid size-8 shrink-0 place-items-center rounded-full ring-1 ring-cream/60 sm:size-9 ${searchOpen ? "bg-cream" : "bg-cream/45"}`}
            >
              <Search className="size-3.5 text-ink-soft" />
            </button>
          </div>

          <div className="absolute right-2 top-[calc(100%+4px)] hidden gap-1 sm:right-4 sm:flex">
            <button
              type="button"
              onClick={() => setVaultOpen("pinned")}
              className="rounded-full bg-cream/80 px-2 py-1 font-mono text-[8px] uppercase tracking-wider ring-1 ring-line"
            >
              📌 {pinnedMessages.length}
            </button>
            <button
              type="button"
              onClick={() => setVaultOpen("saved")}
              className="rounded-full bg-cream/80 px-2 py-1 font-mono text-[8px] uppercase tracking-wider ring-1 ring-line"
            >
              🔖 {savedMessages.length}
            </button>
          </div>
        </header>
        {searchOpen && (
          <div className="px-4 pb-2">
            <div className="flex items-center gap-2 rounded-2xl bg-cream/60 px-3 py-2 ring-1 ring-cream/50">
              <Search className="size-3.5 text-ink-soft" />
              <input
                autoFocus
                value={search}
                onChange={(e) => setSearch(e.target.value)}
                placeholder="Search your conversation…"
                className="min-w-0 grow bg-transparent font-display text-sm italic outline-none placeholder:text-ink-soft"
              />
              {search && <span className={mono}>{filteredMessages.length} found</span>}
              <button type="button" onClick={() => setSearch("")} aria-label="Clear search">
                <X className="size-3.5 text-ink-soft" />
              </button>
            </div>
            <div className="mt-1 flex gap-1 overflow-x-auto [scrollbar-width:none] [&::-webkit-scrollbar]:hidden">
              <button
                type="button"
                onClick={() => setVaultOpen("pinned")}
                className="shrink-0 rounded-full bg-cream/70 px-2.5 py-1 font-mono text-[9px] uppercase tracking-wider ring-1 ring-line"
              >
                📌 {pinnedMessages.length}
              </button>
              <button
                type="button"
                onClick={() => setVaultOpen("saved")}
                className="shrink-0 rounded-full bg-cream/70 px-2.5 py-1 font-mono text-[9px] uppercase tracking-wider ring-1 ring-line"
              >
                🔖 {savedMessages.length}
              </button>
              {(
                [
                  ["all", "All"],
                  ["text", "Text"],
                  ["media", "Media"],
                  ["links", "Links"],
                ] as const
              ).map(([value, label]) => (
                <button
                  key={value}
                  type="button"
                  onClick={() => setSearchMode(value)}
                  className={`shrink-0 rounded-full px-2.5 py-1 font-mono text-[9px] uppercase tracking-wider ring-1 ring-line ${searchMode === value ? "bg-butter" : "bg-cream/50"}`}
                >
                  {label}
                </button>
              ))}
            </div>
            <div className="mt-2 flex gap-1.5 sm:hidden">
              <button
                type="button"
                onClick={() => setVaultOpen("pinned")}
                className="rounded-full bg-cream/70 px-2.5 py-1 font-mono text-[9px] uppercase tracking-wider ring-1 ring-line"
              >
                📌 {pinnedMessages.length} pinned
              </button>
              <button
                type="button"
                onClick={() => setVaultOpen("saved")}
                className="rounded-full bg-cream/70 px-2.5 py-1 font-mono text-[9px] uppercase tracking-wider ring-1 ring-line"
              >
                🔖 {savedMessages.length} saved
              </button>
            </div>
          </div>
        )}
        {optionsOpen && <ChatOptionsPanel pairId={pairId} onClose={() => setOptionsOpen(false)} />}
        {mediaOpen && <SharedMediaPanel messages={messages} onClose={() => setMediaOpen(false)} />}
        {(vaultOpen === "pinned" || vaultOpen === "saved") && (
          <div className="absolute inset-0 z-50 flex items-end bg-ink/10 backdrop-blur-sm sm:items-center sm:justify-center">
            <button
              className="absolute inset-0"
              aria-label="Close vault"
              onClick={() => setVaultOpen(null)}
            />
            <section className="relative max-h-[78dvh] w-full max-w-xl overflow-y-auto rounded-t-[30px] bg-paper p-5 shadow-xl ring-1 ring-line sm:rounded-[30px]">
              <div className="flex items-center justify-between">
                <div>
                  <p className={mono}>
                    {vaultOpen === "pinned" ? "📌 together" : "🔖 your little keepsakes"}
                  </p>
                  <p className="mt-1 font-display text-2xl italic">
                    {vaultOpen === "pinned" ? "Pinned messages" : "Saved messages"}
                  </p>
                </div>
                <button
                  onClick={() => setVaultOpen(null)}
                  className="rounded-full bg-cream p-2 ring-1 ring-line"
                >
                  <X className="size-4" />
                </button>
              </div>
              <div className="mt-4 space-y-2">
                {(vaultOpen === "pinned" ? pinnedMessages : savedMessages).map((m) => (
                  <button
                    key={m.id}
                    type="button"
                    onClick={() => {
                      setVaultOpen(null);
                      setSearch("");
                      requestAnimationFrame(() =>
                        document
                          .getElementById(`jiv-message-${m.id}`)
                          ?.scrollIntoView({ behavior: "smooth", block: "center" }),
                      );
                    }}
                    className="w-full rounded-2xl bg-cream/60 p-3 text-left ring-1 ring-line hover:bg-cream"
                  >
                    <p className="text-xs leading-relaxed">{replyText(m)}</p>
                    <p className={mono}>{format(new Date(m.created_at), "MMM d · h:mm a")}</p>
                  </button>
                ))}
                {(vaultOpen === "pinned" ? pinnedMessages : savedMessages).length === 0 && (
                  <p className="rounded-2xl bg-cream/50 p-6 text-center font-display italic text-ink-soft">
                    Nothing here yet.
                  </p>
                )}
              </div>
            </section>
          </div>
        )}
        <main
          ref={messagesViewport}
          onScroll={(e) => {
            const el = e.currentTarget;
            shouldAutoScroll.current = el.scrollHeight - el.scrollTop - el.clientHeight < 160;
          }}
          className="min-h-0 flex-1 overflow-y-auto overscroll-contain px-4 pb-4 pt-2"
        >
          {isLoading ? (
            <p className="mt-10 text-center font-display text-lg italic text-ink-soft">
              Opening your conversation…
            </p>
          ) : messages.length === 0 ? (
            <div className="rise card-tint mt-6 rounded-[28px] bg-butter/45 p-6 text-center">
              <p className={mono}>no words yet</p>
              <p className="mt-3 font-display text-lg italic">
                This page is only ever the two of you. Say the first thing.
              </p>
            </div>
          ) : search && filteredMessages.length === 0 ? (
            <div className="rise card-tint mt-6 rounded-[28px] bg-cream/50 p-6 text-center">
              <p className={mono}>nothing found</p>
              <p className="mt-2 font-display text-lg italic">Try another word or phrase.</p>
            </div>
          ) : (
            <div className="flex flex-col gap-0.5">
              {filteredMessages.map((m, i) => {
                const prev = filteredMessages[i - 1];
                const mine = m.sender_id === userId;
                const next = filteredMessages[i + 1];
                const grouped =
                  next?.sender_id === m.sender_id &&
                  isSameDay(new Date(next.created_at), new Date(m.created_at));
                const showDate =
                  !prev || !isSameDay(new Date(prev.created_at), new Date(m.created_at));
                const rr = reactions.filter((r) => r.message_id === m.id);
                const seen =
                  mine && reads.some((r) => r.message_id === m.id && r.user_id !== userId);
                const quoted = m.reply_to_id ? messages.find((x) => x.id === m.reply_to_id) : null;
                return (
                  <div key={m.id}>
                    {showDate && (
                      <p className={`${mono} my-2 text-center`}>
                        {format(new Date(m.created_at), "EEEE, MMMM d")}
                      </p>
                    )}
                    <div
                      id={`jiv-message-${m.id}`}
                      className={`flex ${mine ? "justify-end" : "justify-start"} ${grouped ? "py-px" : "py-0.5"}`}
                    >
                      <div className="relative max-w-[82%]">
                        {quoted && (
                          <button
                            type="button"
                            onClick={() =>
                              document
                                .getElementById(`jiv-message-${quoted.id}`)
                                ?.scrollIntoView({ behavior: "smooth", block: "center" })
                            }
                            className="mb-1 block w-full rounded-xl bg-cream/55 px-3 py-2 text-left text-xs ring-1 ring-line hover:bg-cream"
                          >
                            <span className={mono}>replying to</span>
                            <p className="mt-1 truncate">{replyText(quoted)}</p>
                          </button>
                        )}
                        <div
                          className={`rounded-[22px] px-4 py-2 ring-1 ring-cream/50 ${grouped ? "mb-0" : ""} ${mine ? "bg-rose/45" : "bg-sage/35"} ${selectedIds.includes(m.id) ? "ring-2 ring-terra/60 shadow-md" : ""}`}
                          onClick={() => selectedIds.length > 0 && toggleSelect(m.id)}
                          onContextMenu={(e) => {
                            e.preventDefault();
                            toggleSelect(m.id);
                          }}
                        >
                          {typeof m.metadata?.["forwardedFromId"] === "string" && !m.deleted_at && (
                            <p className="mb-1 font-mono text-[8px] uppercase tracking-[0.18em] text-ink-soft">
                              ↗ forwarded
                            </p>
                          )}
                          {m.deleted_at ? (
                            <p className="italic text-ink-soft">This message was deleted.</p>
                          ) : m.message_kind !== "text" ? (
                            <RichMessageBubble message={m} />
                          ) : m.media_path ? (
                            <MediaBubble m={m} />
                          ) : (
                            <p className="whitespace-pre-wrap break-words leading-relaxed">
                              {searchNeedle ? highlightSearch(m.body) : m.body}
                            </p>
                          )}{" "}
                          {!m.deleted_at && (
                            <div className="mt-1 flex items-center justify-end gap-1.5">
                              <span className="font-mono text-[9px] uppercase tracking-[0.18em] text-ink-soft">
                                {format(new Date(m.created_at), "h:mm a")}
                                {m.edited_at ? " · edited" : ""}
                              </span>
                              {mine &&
                                (seen ? (
                                  <CheckCheck className="size-3 text-terra" />
                                ) : (
                                  <Check className="size-3 text-ink-soft" />
                                ))}
                            </div>
                          )}
                        </div>
                        {rr.length > 0 && (
                          <div className="absolute -bottom-2 left-3 flex rounded-full bg-cream px-1.5 py-0.5 shadow-sm ring-1 ring-line">
                            {rr.map((r) => (
                              <button
                                key={r.id}
                                onClick={() => react.mutate({ id: m.id, emoji: r.emoji })}
                                className="text-xs"
                              >
                                {r.emoji}
                              </button>
                            ))}
                          </div>
                        )}
                        {!grouped && (
                          <div className="mt-0.5 flex items-center gap-0.5">
                            <button
                              onClick={() => setReplying(m)}
                              className="rounded-full p-1 text-ink-soft transition-colors hover:bg-cream"
                            >
                              <Reply className="size-3" />
                            </button>
                            <button
                              onClick={() => setPicker(picker === m.id ? null : m.id)}
                              className="rounded-full p-1 text-ink-soft transition-colors hover:bg-cream"
                            >
                              <Smile className="size-3" />
                            </button>
                            {!m.deleted_at && (
                              <button
                                onClick={() => setMenu(menu === m.id ? null : m.id)}
                                className="rounded-full p-1 text-ink-soft transition-colors hover:bg-cream"
                              >
                                <MoreHorizontal className="size-3" />
                              </button>
                            )}
                          </div>
                        )}
                        {picker === m.id && (
                          <div
                            className={`absolute z-20 mt-1 flex w-max max-w-[calc(100vw-2rem)] gap-1 overflow-x-auto rounded-full bg-cream p-1.5 shadow-md ring-1 ring-line [scrollbar-width:none] [&::-webkit-scrollbar]:hidden ${mine ? "right-0" : "left-0"}`}
                          >
                            {emojis.map((e) => (
                              <button
                                key={e}
                                onClick={() => react.mutate({ id: m.id, emoji: e })}
                                className="rounded-full p-1 text-sm hover:bg-paper"
                              >
                                {e}
                              </button>
                            ))}
                          </div>
                        )}
                        {menu === m.id && (
                          <div className="absolute right-0 z-20 mt-1 w-40 rounded-2xl bg-cream p-1 shadow-md ring-1 ring-line">
                            <button
                              onClick={() => pinMessage.mutate(m)}
                              className="flex w-full items-center gap-2 rounded-xl px-3 py-2 text-xs hover:bg-paper"
                            >
                              📌 {m.pinned_at ? "Unpin" : "Pin message"}
                            </button>
                            <button
                              onClick={() => toggleSelect(m.id)}
                              className="flex w-full items-center gap-2 rounded-xl px-3 py-2 text-xs hover:bg-paper"
                            >
                              ☑️ Select
                            </button>
                            <button
                              onClick={() => toggleSave(m.id)}
                              className="flex w-full items-center gap-2 rounded-xl px-3 py-2 text-xs hover:bg-paper"
                            >
                              🔖 {savedIds.includes(m.id) ? "Unsave" : "Save"}
                            </button>
                            <button
                              onClick={() => void copyMessage(m)}
                              className="flex w-full items-center gap-2 rounded-xl px-3 py-2 text-xs hover:bg-paper"
                            >
                              <Copy className="size-3" /> Copy
                            </button>
                            <button
                              onClick={() => void shareMessage(m)}
                              className="flex w-full items-center gap-2 rounded-xl px-3 py-2 text-xs hover:bg-paper"
                            >
                              <Send className="size-3" /> Share
                            </button>
                            {mine && (
                              <>
                                <button
                                  onClick={() => {
                                    setEditing(m);
                                    setDraft(m.body);
                                    setMenu(null);
                                  }}
                                  className="flex w-full items-center gap-2 rounded-xl px-3 py-2 text-xs hover:bg-paper"
                                >
                                  <Pencil className="size-3" /> Edit
                                </button>
                                <button
                                  onClick={() => {
                                    if (window.confirm("Delete this message?")) remove.mutate(m.id);
                                  }}
                                  className="flex w-full items-center gap-2 rounded-xl px-3 py-2 text-xs text-terra hover:bg-paper"
                                >
                                  <Trash2 className="size-3" /> Delete
                                </button>
                              </>
                            )}
                          </div>
                        )}
                      </div>
                    </div>
                  </div>
                );
              })}
            </div>
          )}
          <div ref={bottom} />
        </main>
        <div className="z-30 shrink-0 border-t border-line/20 bg-paper/95 px-4 pb-[max(1rem,env(safe-area-inset-bottom))] pt-3 backdrop-blur-md">
          {replying && (
            <div className="mb-2 flex items-center justify-between rounded-2xl bg-cream/65 px-3 py-2 ring-1 ring-line">
              <div className="min-w-0">
                <p className={mono}>
                  replying to {replying.sender_id === userId ? "yourself" : partnerName}
                </p>
                <p className="truncate font-display italic">{replyText(replying)}</p>
              </div>
              <button onClick={() => setReplying(null)}>
                <X className="size-4 text-ink-soft" />
              </button>
            </div>
          )}
          {recording && (
            <div className="mb-2 flex items-center justify-between rounded-2xl bg-rose/30 px-3 py-2 ring-1 ring-line">
              <div className="flex items-center gap-2">
                <span className="size-2 animate-pulse rounded-full bg-terra" />
                <span className={mono}>
                  recording · {formatRecordingTime(recordingSeconds)} / 2:00
                </span>
              </div>
              <button
                type="button"
                onClick={stopVoice}
                className="rounded-full bg-cream px-2.5 py-1 text-[10px] ring-1 ring-line"
              >
                Stop & send
              </button>
            </div>
          )}
          {editing && (
            <div className="mb-2 flex items-center justify-between rounded-2xl bg-cream/65 px-3 py-2 ring-1 ring-line">
              <p className={mono}>editing message</p>
              <button
                onClick={() => {
                  setEditing(null);
                  setDraft("");
                }}
              >
                <X className="size-4 text-ink-soft" />
              </button>
            </div>
          )}
          <div className="mb-2 flex items-center gap-2 overflow-x-auto [scrollbar-width:none] [&::-webkit-scrollbar]:hidden">
            <div className="relative shrink-0">
              <button
                type="button"
                onClick={() => setGifOpen((v) => !v)}
                className="rounded-full bg-cream/60 px-3 py-1.5 text-[10px] ring-1 ring-line"
              >
                GIF
              </button>
              {gifOpen && (
                <GifPicker
                  onSelect={(gif) => {
                    void sendGif(gif);
                  }}
                  onClose={() => setGifOpen(false)}
                />
              )}
            </div>
            <button
              type="button"
              onClick={() => void sendLocation()}
              className="shrink-0 rounded-full bg-cream/60 px-3 py-1.5 text-[10px] ring-1 ring-line"
            >
              <MapPin className="mr-1 inline size-3" />
              Location
            </button>
            <button
              type="button"
              onClick={() => void sendContact()}
              className="shrink-0 rounded-full bg-cream/60 px-3 py-1.5 text-[10px] ring-1 ring-line"
            >
              <Contact className="mr-1 inline size-3" />
              Contact
            </button>
            <span className="shrink-0 font-mono text-[9px] uppercase tracking-[0.15em] text-ink-soft">
              auto-delete: {expiry === "off" ? "off" : expiry}
            </span>
          </div>
          <div className="flex items-end gap-2">
            <button
              type="button"
              onClick={() => fileRef.current?.click()}
              className="rounded-2xl bg-cream/60 p-3 ring-1 ring-cream/50 hover:bg-cream"
            >
              <Paperclip className="size-4 text-ink-soft" />
            </button>
            <input
              ref={fileRef}
              type="file"
              accept="image/*,video/*,audio/*,.pdf,.doc,.docx,.txt,.zip,.csv"
              className="hidden"
              onChange={(e) => {
                const f = e.target.files?.[0];
                if (f) void upload(f);
                e.target.value = "";
              }}
            />
            <input
              value={draft}
              onChange={(e) => broadcastTyping(e.target.value)}
              onKeyDown={(e) => {
                if (e.key === "Enter" && !e.nativeEvent.isComposing) {
                  e.preventDefault();
                  submit();
                }
              }}
              placeholder={recording ? "Recording voice…" : "Write something to them…"}
              disabled={recording}
              className="grow rounded-2xl bg-cream/60 px-4 py-3 font-display text-base italic outline-none ring-1 ring-cream/50 placeholder:text-ink-soft focus:bg-cream/80"
            />
            <button
              type="button"
              onClick={() => void startVoice()}
              className={`rounded-2xl p-3 ring-1 ring-cream/60 ${recording ? "bg-terra text-paper" : "bg-cream/60 text-ink-soft"}`}
            >
              <Mic className="size-4" />
            </button>
            <button
              type="button"
              onClick={submit}
              disabled={!draft.trim() || send.isPending || edit.isPending}
              className="rounded-2xl bg-butter/80 p-3 ring-1 ring-cream/60 hover:bg-butter disabled:opacity-45"
            >
              <Send className="size-4 text-ink-soft" />
            </button>
          </div>
          <p className="mt-2 text-center font-mono text-[9px] uppercase tracking-[0.15em] text-ink-soft">
            photos · videos · voice · replies · reactions · edit · delete · seen
          </p>
        </div>
        <CallOverlay
          pairId={pairId}
          userId={userId}
          partnerId={partnerId}
          partnerName={partnerName}
          externalStart={callStart}
          onExternalStartConsumed={() => setCallStart(null)}
        />
      </div>
    </div>
  );
}
function RichMessageBubble({ message }: { message: Message }) {
  const data = message.metadata ?? {};
  if (message.message_kind === "system" && typeof data["callKind"] === "string") {
    const callKind = data["callKind"] === "video" ? "video" : "voice";
    const status = typeof data["callStatus"] === "string" ? data["callStatus"] : "completed";
    const seconds = typeof data["durationSeconds"] === "number" ? data["durationSeconds"] : 0;
    const label = callKind === "video" ? "Video call" : "Voice call";
    const statusLabel =
      status === "completed"
        ? seconds > 0
          ? formatCallDuration(seconds)
          : "Call ended"
        : status === "declined"
          ? "Declined"
          : status === "cancelled"
            ? "Cancelled"
            : status === "no_answer"
              ? "No answer"
              : "Missed";
    return (
      <div className="min-w-56 rounded-2xl bg-paper/65 p-3 ring-1 ring-line/60">
        <div className="flex items-center gap-3">
          <div
            className={`grid size-10 shrink-0 place-items-center rounded-xl ${callKind === "video" ? "bg-sage/45" : "bg-rose/45"}`}
          >
            {callKind === "video" ? (
              <Video className="size-4 text-ink-soft" />
            ) : (
              <PhoneCall className="size-4 text-terra" />
            )}
          </div>
          <div className="min-w-0 grow">
            <p className="font-display text-lg italic">{label}</p>
            <p className="mt-0.5 flex items-center gap-1.5 text-[10px] text-ink-soft">
              <Clock3 className="size-3" />
              {statusLabel}
            </p>
          </div>
          <button
            type="button"
            onClick={() =>
              window.dispatchEvent(
                new CustomEvent("jiv:start-call", { detail: { kind: callKind } }),
              )
            }
            className="rounded-full bg-cream px-3 py-1.5 font-mono text-[9px] uppercase tracking-[.14em] ring-1 ring-line hover:bg-paper"
          >
            Call back
          </button>
        </div>
      </div>
    );
  }
  if (message.message_kind === "gif") {
    const url = typeof data["url"] === "string" ? data["url"] : "";
    return url ? (
      <img
        src={url}
        alt={typeof data["title"] === "string" ? data["title"] : "GIF"}
        className="max-h-64 max-w-full rounded-xl object-cover"
        loading="lazy"
      />
    ) : (
      <p className="italic text-ink-soft">GIF unavailable</p>
    );
  }
  if (message.message_kind === "location") {
    const mapsUrl = typeof data["mapsUrl"] === "string" ? data["mapsUrl"] : "";
    return (
      <a
        href={mapsUrl}
        target="_blank"
        rel="noreferrer"
        className="block min-w-56 rounded-2xl bg-paper/65 p-3 ring-1 ring-line/60 hover:bg-paper"
      >
        <div className="mb-2 grid size-9 place-items-center rounded-xl bg-rose/45">
          <MapPin className="size-4 text-terra" />
        </div>
        <p className="font-display text-lg italic">Shared location</p>
        <p className="mt-1 text-xs text-ink-soft">Open in Google Maps ↗</p>
      </a>
    );
  }
  if (message.message_kind === "contact") {
    const name = typeof data["name"] === "string" ? data["name"] : "Contact";
    const phone = typeof data["phone"] === "string" ? data["phone"] : "";
    return (
      <div className="min-w-56 rounded-2xl bg-paper/65 p-3 ring-1 ring-line/60">
        <div className="grid size-9 place-items-center rounded-xl bg-sage/45">
          <Contact className="size-4 text-ink-soft" />
        </div>
        <p className="mt-2 font-display text-lg italic">{name}</p>
        {phone && (
          <a
            href={`tel:${phone}`}
            className="mt-1 block text-xs text-terra underline-offset-2 hover:underline"
          >
            {phone}
          </a>
        )}
      </div>
    );
  }
  if (message.message_kind === "voice" && message.media_path) return <MediaBubble m={message} />;
  if (message.message_kind === "file" && message.media_path)
    return <FileBubble message={message} />;
  if (message.media_path) return <MediaBubble m={message} />;
  return (
    <p className="whitespace-pre-wrap break-words leading-relaxed">
      {message.body || "Shared something"}
    </p>
  );
}

function formatRecordingTime(seconds: number) {
  const safe = Math.max(0, Math.floor(seconds));
  return `${Math.floor(safe / 60)}:${String(safe % 60).padStart(2, "0")}`;
}

function formatCallDuration(seconds: number) {
  const s = Math.max(0, Math.floor(seconds));
  const m = Math.floor(s / 60);
  const sec = s % 60;
  return m >= 60
    ? `${Math.floor(m / 60)}:${String(m % 60).padStart(2, "0")} · call ended`
    : `${m}:${String(sec).padStart(2, "0")}`;
}

function FileBubble({ message }: { message: Message }) {
  const [url, setUrl] = useState<string | null>(null);
  useEffect(() => {
    if (!message.media_path) return;
    supabase.storage
      .from("chat-media")
      .createSignedUrl(message.media_path, 3600)
      .then(({ data }) => setUrl(data?.signedUrl ?? null));
  }, [message.media_path]);
  const name =
    typeof message.metadata?.["fileName"] === "string"
      ? (message.metadata["fileName"] as string)
      : (message.media_name ?? "Shared file");
  return (
    <div className="flex min-w-56 items-center gap-3 rounded-2xl bg-paper/65 p-3 ring-1 ring-line/60">
      <div className="grid size-10 shrink-0 place-items-center rounded-xl bg-butter/60">
        <FileText className="size-4 text-ink-soft" />
      </div>
      <div className="min-w-0 grow">
        <p className="truncate text-xs font-medium">{name}</p>
        <p className="mt-1 text-[10px] text-ink-soft">{message.media_type ?? "file"}</p>
      </div>
      {url && (
        <a
          href={url}
          target="_blank"
          rel="noreferrer"
          download={name}
          aria-label={`Download ${name}`}
          className="rounded-full bg-cream p-2 ring-1 ring-line"
        >
          <Download className="size-3.5 text-ink-soft" />
        </a>
      )}
    </div>
  );
}

function MediaBubble({ m }: { m: Message }) {
  const [url, setUrl] = useState<string | null>(null);
  const [previewOpen, setPreviewOpen] = useState(false);
  const [audioProgress, setAudioProgress] = useState(0);
  const [audioDuration, setAudioDuration] = useState(0);
  const audioRef = useRef<HTMLAudioElement | null>(null);
  useEffect(() => {
    if (!m.media_path) return;
    supabase.storage
      .from("chat-media")
      .createSignedUrl(m.media_path, 60 * 60)
      .then(({ data }) => setUrl(data?.signedUrl ?? null));
  }, [m.media_path]);
  if (!url) return <p className="italic text-ink-soft">Loading media…</p>;
  if (m.message_kind === "voice" || m.media_type?.startsWith("audio/")) {
    const durationMs =
      typeof m.metadata?.["durationMs"] === "number" ? (m.metadata["durationMs"] as number) : 0;
    const duration = audioDuration || durationMs / 1000;
    return (
      <div className="min-w-[230px] rounded-2xl bg-paper/65 p-3 ring-1 ring-line/60">
        <div className="mb-2 flex items-center justify-between gap-3">
          <span className="font-mono text-[9px] uppercase tracking-[.16em] text-ink-soft">
            voice note
          </span>
          <span className="font-mono text-[10px] text-ink-soft">
            {formatRecordingTime(Math.floor(audioProgress * duration))} /{" "}
            {formatRecordingTime(Math.floor(duration))}
          </span>
        </div>
        <audio
          ref={audioRef}
          src={url}
          preload="metadata"
          onLoadedMetadata={(e) =>
            setAudioDuration(
              Number.isFinite(e.currentTarget.duration) ? e.currentTarget.duration : 0,
            )
          }
          onTimeUpdate={(e) => {
            const d = e.currentTarget.duration;
            setAudioProgress(d > 0 ? e.currentTarget.currentTime / d : 0);
          }}
          onEnded={() => setAudioProgress(0)}
          className="w-full"
          controls
        />
      </div>
    );
  }
  if (m.media_type?.startsWith("image/"))
    return (
      <>
        <button
          type="button"
          onClick={() => setPreviewOpen(true)}
          className="block overflow-hidden rounded-xl ring-1 ring-line/40 transition-transform hover:scale-[1.01] active:scale-[.99] motion-safe:animate-[jiv-soft-pop_.28s_ease-out]"
        >
          <img
            src={url}
            alt={m.media_name ?? "Shared photo"}
            className="max-h-80 max-w-full object-cover"
            loading="lazy"
          />
        </button>
        {previewOpen && (
          <div
            className="fixed inset-0 z-[90] grid place-items-center bg-ink/55 p-4 backdrop-blur-sm motion-safe:animate-[jiv-page-in_.18s_ease-out]"
            onClick={() => setPreviewOpen(false)}
          >
            <div className="relative max-h-[92dvh] max-w-[96vw]">
              <div className="absolute right-2 top-2 z-10 flex gap-1.5">
                <a
                  href={url}
                  download={m.media_name ?? "jiv-photo"}
                  onClick={(e) => e.stopPropagation()}
                  aria-label="Download photo"
                  className="rounded-full bg-paper/90 p-2 shadow ring-1 ring-line"
                >
                  <Download className="size-4" />
                </a>
                <button
                  type="button"
                  aria-label="Close media preview"
                  onClick={() => setPreviewOpen(false)}
                  className="rounded-full bg-paper/90 p-2 shadow ring-1 ring-line"
                >
                  <X className="size-4" />
                </button>
              </div>
              <img
                src={url}
                alt={m.media_name ?? "Shared photo"}
                className="max-h-[88dvh] max-w-[94vw] rounded-2xl object-contain shadow-2xl"
              />
            </div>
          </div>
        )}
      </>
    );
  if (m.media_type?.startsWith("video/"))
    return (
      <video
        src={url}
        controls
        playsInline
        preload="metadata"
        className="max-h-80 max-w-full rounded-xl"
      />
    );
  return <audio src={url} controls preload="metadata" className="max-w-full" />;
}

function escapeRegExp(value: string) {
  return value.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
}
