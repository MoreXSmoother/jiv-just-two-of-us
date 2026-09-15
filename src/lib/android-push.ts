import { Capacitor } from "@capacitor/core";
import { App } from "@capacitor/app";
import {
  PushNotifications,
  type ActionPerformed,
  type Token,
} from "@capacitor/push-notifications";
import { supabase } from "@/integrations/supabase/client";
import { toast } from "sonner";

function isAndroidNative() {
  return Capacitor.isNativePlatform() && Capacitor.getPlatform() === "android";
}

const PENDING_TOKEN_KEY = "jiv:android-push-token";

async function saveToken(userId: string, token: string) {
  const { error } = await supabase.from("push_tokens").upsert(
    { token, user_id: userId, platform: "android" },
    { onConflict: "token" },
  );
  if (error) {
    console.error("[Jiv push] token save failed", error);
    toast.error("Jiv notifications could not be connected");
    return false;
  }
  localStorage.removeItem(PENDING_TOKEN_KEY);
  console.info("[Jiv push] token saved for current account");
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
  console.info("[Jiv push] active account", currentUserId ? "resolved" : "missing");

  const registration = await PushNotifications.addListener("registration", (token: Token) => {
    latestToken = token.value;
    console.info("[Jiv push] FCM registration received", token.value.slice(0, 12));
    localStorage.setItem(PENDING_TOKEN_KEY, token.value);
    if (currentUserId) void saveToken(currentUserId, token.value);
  });
  const registrationError = await PushNotifications.addListener("registrationError", (error) => {
    console.error("[Jiv push] registration failed", error);
    toast.error("Jiv notifications could not be registered");
  });
  const received = await PushNotifications.addListener("pushNotificationReceived", (notification) => {
    console.info("[Jiv push] foreground notification", notification.id);
  });
  const actionPerformed = await PushNotifications.addListener("pushNotificationActionPerformed", (action: ActionPerformed) => {
    const link = action.notification.data?.link;
    if (typeof link === "string" && link.startsWith("/")) window.location.assign(link);
    else window.location.assign("/notifications");
  });
  const authState = supabase.auth.onAuthStateChange((_event, session) => {
    currentUserId = session?.user.id;
    if (currentUserId && latestToken) void saveToken(currentUserId, latestToken);
  });
  const appState = await App.addListener("appStateChange", ({ isActive }) => {
    if (!isActive) return;
    if (currentUserId && latestToken) void saveToken(currentUserId, latestToken);
    void PushNotifications.register();
  });

  const pendingToken = localStorage.getItem(PENDING_TOKEN_KEY);
  if (currentUserId && pendingToken) await saveToken(currentUserId, pendingToken);

  try {
    await PushNotifications.createChannel({
      id: "jiv_messages",
      name: "Jiv messages",
      description: "New messages and activity from your Jiv partner.",
      importance: 5,
      sound: "default",
      visibility: 1,
    });
  } catch (error) {
    console.warn("[Jiv push] notification channel setup failed", error);
  }

  const permission = await PushNotifications.checkPermissions();
  let receive = permission.receive;
  if (receive === "prompt" || receive === "prompt-with-rationale") {
    const requested = await PushNotifications.requestPermissions();
    receive = requested.receive;
  }
  if (receive !== "granted") {
    console.warn("[Jiv push] notification permission not granted", receive);
    toast.error("Jiv notifications are off — enable them in Android Settings");
    return async () => {
      await Promise.allSettled([
        registration.remove(),
        registrationError.remove(),
        received.remove(),
        actionPerformed.remove(),
        authState.data.subscription.unsubscribe(),
        appState.remove(),
      ]);
    };
  }

  await PushNotifications.register();

  return async () => {
    await Promise.allSettled([
      registration.remove(),
      registrationError.remove(),
      received.remove(),
      actionPerformed.remove(),
      authState.data.subscription.unsubscribe(),
      appState.remove(),
    ]);
  };
}

export async function unregisterAndroidPushToken(token: string) {
  if (!isAndroidNative()) return;
  await removeToken(token);
}
