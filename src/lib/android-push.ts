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

export async function setupAndroidPushNotifications(userId: string) {
  if (!isAndroidNative()) return;

  const permission = await PushNotifications.checkPermissions();
  let receive = permission.receive;
  if (receive !== "granted") {
    const requested = await PushNotifications.requestPermissions();
    receive = requested.receive;
  }
  if (receive !== "granted") {
    console.info("[Jiv push] notification permission not granted");
    return;
  }

  const registrations = [
    PushNotifications.addListener("registration", (token: Token) => {
      void saveToken(userId, token.value);
    }),
    PushNotifications.addListener("registrationError", (error) => {
      console.error("[Jiv push] registration failed", error);
    }),
    PushNotifications.addListener("pushNotificationReceived", (notification) => {
      console.info("[Jiv push] foreground notification", notification.id);
    }),
    PushNotifications.addListener("pushNotificationActionPerformed", (action: ActionPerformed) => {
      const link = action.notification.data?.link;
      if (typeof link === "string" && link.startsWith("/")) {
        window.location.assign(link);
      } else {
        window.location.assign("/notifications");
      }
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
