import { Capacitor } from "@capacitor/core";
import { App } from "@capacitor/app";
import { PushNotifications, type ActionPerformed, type Token } from "@capacitor/push-notifications";
import { supabase } from "@/integrations/supabase/client";
import { toast } from "sonner";

function isAndroidNative() { return Capacitor.isNativePlatform() && Capacitor.getPlatform() === "android"; }
const PENDING_TOKEN_KEY = "jiv:android-push-token";
const NATIVE_NOTIFICATION_KEY = "jiv:native-notification";
const REPLY_KEY = "jiv:notification-reply";
const NATIVE_APP_VERSION = "2.0";

function focusMessage(messageId?: string) {
  if (!messageId) return;
  let attempts = 0;
  const find = () => {
    const element = document.getElementById(`jiv-message-${messageId}`);
    if (element) {
      element.scrollIntoView({ behavior: "smooth", block: "center" });
      element.classList.add("ring-2", "ring-terra/50", "rounded-[26px]");
      window.setTimeout(() => element.classList.remove("ring-2", "ring-terra/50"), 2600);
      return;
    }
    if (++attempts < 30) window.setTimeout(find, 150);
  };
  find();
}

function fillPendingReply() {
  try {
    const raw = localStorage.getItem(REPLY_KEY);
    if (!raw) return;
    const pending = JSON.parse(raw) as { reply?: string };
    const text = pending.reply?.trim();
    if (!text) { localStorage.removeItem(REPLY_KEY); return; }
    let attempts = 0;
    const fill = () => {
      const textarea = document.querySelector<HTMLTextAreaElement>("textarea");
      if (textarea) {
        const setter = Object.getOwnPropertyDescriptor(HTMLTextAreaElement.prototype, "value")?.set;
        setter?.call(textarea, text);
        textarea.dispatchEvent(new Event("input", { bubbles: true }));
        textarea.dispatchEvent(new Event("change", { bubbles: true }));
        textarea.focus();
        localStorage.removeItem(REPLY_KEY);
        window.setTimeout(() => document.querySelector<HTMLButtonElement>('button[aria-label="Send message"]')?.click(), 100);
        return;
      }
      if (++attempts < 30) window.setTimeout(fill, 150);
    };
    fill();
  } catch { localStorage.removeItem(REPLY_KEY); }
}

function consumeChatNavigation() {
  try {
    const params = new URLSearchParams(window.location.search);
    focusMessage(params.get("message_id") ?? undefined);
    fillPendingReply();
  } catch { /* Ignore malformed navigation state. */ }
}

async function markMessageRead(messageId?: string) {
  if (!messageId) return;
  try {
    const { data: sessionData } = await supabase.auth.getSession();
    if (!sessionData.session) return;
    const readAt = new Date().toISOString();
    const { error } = await supabase
      .from("message_reads")
      .upsert({ message_id: messageId, user_id: sessionData.session.user.id, read_at: readAt }, { onConflict: "message_id,user_id" });
    if (error) console.error("[Jiv push] mark read failed", error);
  } catch (error) {
    console.error("[Jiv push] mark read failed", error);
  }
}

function openNotification(detail: { messageId?: string; pairId?: string; reply?: string; action?: string }) {
  const messageId = detail.messageId?.trim();
  const pairId = detail.pairId?.trim();
  const reply = detail.reply?.trim();
  const action = detail.action?.trim();
  if (!messageId && !pairId && !reply) return;
  if (action === "com.moresmoother.jiv.MARK_READ") {
    void markMessageRead(messageId);
    return;
  }
  if (reply) {
    try { localStorage.setItem(REPLY_KEY, JSON.stringify({ reply, pairId, messageId })); } catch { /* Ignore storage failures. */ }
  }
  const query = new URLSearchParams();
  if (messageId) query.set("message_id", messageId);
  if (pairId) query.set("pair_id", pairId);
  window.location.assign(`/chat${query.toString() ? `?${query.toString()}` : ""}`);
}

function consumeNativeNotification() {
  try {
    const raw = localStorage.getItem(NATIVE_NOTIFICATION_KEY);
    if (!raw) return;
    localStorage.removeItem(NATIVE_NOTIFICATION_KEY);
    openNotification(JSON.parse(raw) as { messageId?: string; pairId?: string; reply?: string; action?: string });
  } catch (error) {
    console.warn("[Jiv push] could not consume native notification intent", error);
    localStorage.removeItem(NATIVE_NOTIFICATION_KEY);
  }
}

async function saveToken(userId: string, token: string) {
  void userId;
  let result = await supabase.rpc("register_push_token", { p_token: token, p_platform: "android", p_app_version: NATIVE_APP_VERSION });
  if (result.error) {
    const refreshed = await supabase.auth.refreshSession();
    if (!refreshed.error && refreshed.data.session) {
      result = await supabase.rpc("register_push_token", { p_token: token, p_platform: "android", p_app_version: NATIVE_APP_VERSION });
    }
  }
  if (result.error) { console.error("[Jiv push] token save failed", result.error); toast.error("Jiv notifications could not be connected"); return false; }
  localStorage.removeItem(PENDING_TOKEN_KEY);
  return true;
}
async function removeToken(token: string) {
  const { error } = await supabase.from("push_tokens").delete().eq("token", token);
  if (error) console.error("[Jiv push] token delete failed", error);
}

export async function setupAndroidPushNotifications(userId?: string) {
  if (!isAndroidNative()) return;
  let currentUserId = userId;
  let latestToken: string | undefined;
  const { data: sessionData } = await supabase.auth.getSession();
  currentUserId = sessionData.session?.user.id ?? currentUserId;

  const registration = await PushNotifications.addListener("registration", (token: Token) => {
    latestToken = token.value;
    localStorage.setItem(PENDING_TOKEN_KEY, token.value);
    if (currentUserId) void saveToken(currentUserId, token.value);
  });
  const registrationError = await PushNotifications.addListener("registrationError", (error) => {
    console.error("[Jiv push] registration failed", error);
    toast.error("Jiv notifications could not be registered");
  });
  const received = await PushNotifications.addListener("pushNotificationReceived", (notification) => console.info("[Jiv push] foreground notification", notification.id));
  const actionPerformed = await PushNotifications.addListener("pushNotificationActionPerformed", (action: ActionPerformed) => {
    const data = action.notification.data ?? {};
    openNotification({ messageId: typeof data.message_id === "string" ? data.message_id : undefined, pairId: typeof data.pair_id === "string" ? data.pair_id : undefined });
  });
  const appUrlOpen = await App.addListener("appUrlOpen", ({ url }) => {
    try {
      const parsed = new URL(url);
      if (parsed.protocol !== "com.moresmoother.jiv:" || parsed.host !== "chat") return;
      openNotification({ messageId: parsed.searchParams.get("message_id") ?? undefined, pairId: parsed.searchParams.get("pair_id") ?? undefined });
    } catch (error) { console.warn("[Jiv push] invalid app URL", error); }
  });
  const nativeNotification = (event: Event) => {
    const detail = (event as CustomEvent<{ messageId?: string; pairId?: string; reply?: string; action?: string }>).detail;
    if (detail) openNotification(detail);
  };
  window.addEventListener("jiv:native-notification", nativeNotification);

  const authState = supabase.auth.onAuthStateChange((_event, session) => {
    currentUserId = session?.user.id;
    if (currentUserId && latestToken) void saveToken(currentUserId, latestToken);
  });
  const appState = await App.addListener("appStateChange", ({ isActive }) => {
    if (!isActive) return;
    if (currentUserId && latestToken) void saveToken(currentUserId, latestToken);
    void PushNotifications.register();
    consumeNativeNotification();
    consumeChatNavigation();
  });

  const pendingToken = localStorage.getItem(PENDING_TOKEN_KEY);
  if (currentUserId && pendingToken) await saveToken(currentUserId, pendingToken);
  try {
    await PushNotifications.createChannel({ id: "jiv_conversations", name: "Jiv conversations", description: "Private conversations with your Jiv person.", importance: 5, sound: "default", visibility: 1 });
  } catch (error) { console.warn("[Jiv push] notification channel setup failed", error); }

  const permission = await PushNotifications.checkPermissions();
  let receive = permission.receive;
  if (receive === "prompt" || receive === "prompt-with-rationale") receive = (await PushNotifications.requestPermissions()).receive;
  if (receive !== "granted") { console.warn("[Jiv push] notification permission not granted", receive); toast.error("Jiv notifications are off — enable them in Android Settings"); }

  await PushNotifications.register();
  consumeNativeNotification();
  consumeChatNavigation();
  window.setTimeout(() => {
    consumeNativeNotification();
    consumeChatNavigation();
  }, 1200);

  return async () => {
    window.removeEventListener("jiv:native-notification", nativeNotification);
    await Promise.allSettled([registration.remove(), registrationError.remove(), received.remove(), actionPerformed.remove(), appUrlOpen.remove(), authState.data.subscription.unsubscribe(), appState.remove()]);
  };
}

export async function unregisterAndroidPushToken(token: string) { if (!isAndroidNative()) return; await removeToken(token); }
