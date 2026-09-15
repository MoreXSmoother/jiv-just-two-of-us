import { Capacitor } from "@capacitor/core";
import {
  PushNotifications,
  type ActionPerformed,
  type Token,
} from "@capacitor/push-notifications";
import { supabase } from "@/integrations/supabase/client";

function isAndroidNative() {
  return Capacitor.isNativePlatform() && Capacitor.getPlatform() === "android";
}

const PENDING_TOKEN_KEY = "jiv:android-push-token";

async function saveToken(userId: string, token: string) {
  const { error } = await supabase.from("push_tokens").upsert(
    { token, user_id: userId, platform: "android" },
    { onConflict: "token" },
  );
  if (error) console.error("[Jiv push] token save failed", error);
}

async function removeToken(token: string) {
  const { error } = await supabase.from("push_tokens").delete().eq("token", token);
  if (error) console.error("[Jiv push] token delete failed", error);
}

export async function setupAndroidPushNotifications(userId?: string) {
  if (!isAndroidNative()) return;

  const pendingToken = localStorage.getItem(PENDING_TOKEN_KEY);
  if (userId && pendingToken) {
    await saveToken(userId, pendingToken);
    localStorage.removeItem(PENDING_TOKEN_KEY);
  }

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
    console.info("[Jiv push] notification permission not granted");
    return;
  }

  const registrations = [
    PushNotifications.addListener("registration", (token: Token) => {
      console.info("[Jiv push] FCM registration received", token.value.slice(0, 12));
      localStorage.setItem(PENDING_TOKEN_KEY, token.value);
      if (userId) {
        void saveToken(userId, token.value).then(() => {
          localStorage.removeItem(PENDING_TOKEN_KEY);
        });
      }
    }),
    PushNotifications.addListener("registrationError", (error) => {
      console.error("[Jiv push] registration failed", error);
    }),
    PushNotifications.addListener("pushNotificationReceived", (notification) => {
      console.info("[Jiv push] foreground notification", notification.id);
    }),
    PushNotifications.addListener("pushNotificationActionPerformed", (action: ActionPerformed) => {
      const link = action.notification.data?.link;
      if (typeof link === "string" && link.startsWith("/")) window.location.assign(link);
      else window.location.assign("/notifications");
    }),
  ];

  await PushNotifications.register();

  return async () => {
    await Promise.allSettled(registrations.map((listener) => listener.remove()));
  };
}

export async function unregisterAndroidPushToken(token: string) {
  if (!isAndroidNative()) return;
  await removeToken(token);
}
