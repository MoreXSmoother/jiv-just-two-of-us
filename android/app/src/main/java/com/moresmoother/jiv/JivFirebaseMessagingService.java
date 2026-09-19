package com.moresmoother.jiv;

import android.app.NotificationChannel;
import android.app.NotificationManager;
import android.app.PendingIntent;
import android.content.Context;
import android.content.Intent;
import android.net.Uri;
import android.os.Build;
import android.text.TextUtils;

import androidx.core.app.NotificationCompat;
import androidx.core.app.NotificationManagerCompat;
import androidx.core.app.Person;
import androidx.core.app.RemoteInput;
import androidx.core.content.LocusIdCompat;
import androidx.core.content.pm.ShortcutInfoCompat;
import androidx.core.content.pm.ShortcutManagerCompat;
import androidx.core.graphics.drawable.IconCompat;

import com.google.firebase.messaging.FirebaseMessagingService;
import com.google.firebase.messaging.RemoteMessage;

import org.json.JSONArray;
import org.json.JSONObject;

import java.util.ArrayList;
import java.util.List;
import java.util.Map;

public class JivFirebaseMessagingService extends FirebaseMessagingService {
    private static final String GROUP_PREFIX = "jiv_conversation_";
    private static final String PREFS = "jiv_native_notifications";
    private static final String KEY_REPLY = "jiv_reply_text";
    private static final int MAX_MESSAGES = 8;
    private static final long BURST_WINDOW_MS = 2200L;

    @Override
    public void onMessageReceived(RemoteMessage remoteMessage) {
        Map<String, String> data = remoteMessage.getData();
        if (data == null || data.isEmpty() || !"chat_message".equals(data.get("type"))) return;
        String pairId = data.get("pair_id");
        String messageId = data.get("message_id");
        if (TextUtils.isEmpty(pairId) || TextUtils.isEmpty(messageId) || isAppForeground()) return;

        String channelId = "jiv_pair_" + pairId;
        String sender = safe(data.get("sender_name"), "Your person");
        ensureChannel(channelId, sender);
        String body = safe(data.get("body"), fallbackBody(data.get("message_kind")));
        long when = parseLong(data.get("created_at"), System.currentTimeMillis());
        String kind = safe(data.get("message_kind"), "text");
        String shortcutId = "jiv_chat_" + pairId;
        int notificationId = stableId(pairId);
        long now = System.currentTimeMillis();
        android.content.SharedPreferences prefs = getSharedPreferences(PREFS, Context.MODE_PRIVATE);
        long lastAlert = prefs.getLong("last_alert_" + pairId, 0L);
        boolean burstUpdate = now - lastAlert < BURST_WINDOW_MS;
        prefs.edit().putLong("last_alert_" + pairId, now).apply();

        rememberMessage(pairId, messageId, body, when, kind);
        Person senderPerson = new Person.Builder().setName(sender).build();
        Person selfPerson = new Person.Builder().setName("You").build();

        Intent openIntent = new Intent(this, MainActivity.class)
                .setAction(Intent.ACTION_VIEW)
                .setData(Uri.parse(chatUri(messageId, pairId)))
                .addFlags(Intent.FLAG_ACTIVITY_SINGLE_TOP | Intent.FLAG_ACTIVITY_CLEAR_TOP);
        PendingIntent contentIntent = PendingIntent.getActivity(this, notificationId, openIntent, PendingIntent.FLAG_UPDATE_CURRENT | PendingIntent.FLAG_IMMUTABLE);

        ShortcutInfoCompat shortcut = new ShortcutInfoCompat.Builder(this, shortcutId)
                .setShortLabel(sender)
                .setLongLabel(sender + " · Jiv")
                .setLongLived(true)
                .setPerson(senderPerson)
                .setLocusId(new LocusIdCompat(shortcutId))
                .setIcon(IconCompat.createWithResource(this, R.mipmap.ic_launcher))
                .setIntent(openIntent)
                .build();
        try { ShortcutManagerCompat.pushDynamicShortcut(this, shortcut); } catch (Exception ignored) {}

        List<StoredMessage> history = readMessages(pairId);
        NotificationCompat.MessagingStyle style = new NotificationCompat.MessagingStyle(selfPerson);
        for (StoredMessage item : history) style.addMessage(new NotificationCompat.MessagingStyle.Message(item.body, item.when, senderPerson));

        RemoteInput remoteInput = new RemoteInput.Builder(KEY_REPLY).setLabel("Reply to " + sender).setAllowFreeFormInput(true).build();
        Intent replyIntent = new Intent(this, MainActivity.class)
                .setAction("com.moresmoother.jiv.REPLY")
                .setData(Uri.parse("com.moresmoother.jiv://chat/reply/" + Uri.encode(pairId)))
                .putExtra("pair_id", pairId)
                .putExtra("message_id", messageId)
                .addFlags(Intent.FLAG_ACTIVITY_SINGLE_TOP | Intent.FLAG_ACTIVITY_CLEAR_TOP);
        PendingIntent replyPendingIntent = PendingIntent.getActivity(this, notificationId + 100000, replyIntent, PendingIntent.FLAG_UPDATE_CURRENT | PendingIntent.FLAG_MUTABLE);
        NotificationCompat.Action replyAction = new NotificationCompat.Action.Builder(R.drawable.ic_stat_jiv, "Reply", replyPendingIntent)
                .addRemoteInput(remoteInput).setSemanticAction(NotificationCompat.Action.SEMANTIC_ACTION_REPLY).setAllowGeneratedReplies(true).build();

        Intent markReadIntent = new Intent(this, MainActivity.class)
                .setAction("com.moresmoother.jiv.MARK_READ")
                .setData(Uri.parse(chatUri(messageId, pairId)))
                .putExtra("pair_id", pairId)
                .addFlags(Intent.FLAG_ACTIVITY_SINGLE_TOP | Intent.FLAG_ACTIVITY_CLEAR_TOP);
        PendingIntent markReadPendingIntent = PendingIntent.getActivity(this, notificationId + 200000, markReadIntent, PendingIntent.FLAG_UPDATE_CURRENT | PendingIntent.FLAG_IMMUTABLE);
        NotificationCompat.Action markReadAction = new NotificationCompat.Action.Builder(R.drawable.ic_stat_jiv, "Mark as read", markReadPendingIntent)
                .setSemanticAction(NotificationCompat.Action.SEMANTIC_ACTION_MARK_AS_READ).build();

        NotificationCompat.BubbleMetadata bubble = new NotificationCompat.BubbleMetadata.Builder(contentIntent, IconCompat.createWithResource(this, R.mipmap.ic_launcher))
                .setDesiredHeight(640).setAutoExpandBubble(false).build();

        NotificationCompat.Builder builder = new NotificationCompat.Builder(this, channelId)
                .setSmallIcon(R.drawable.ic_stat_jiv)
                .setStyle(style)
                .setContentIntent(contentIntent)
                .setCategory(NotificationCompat.CATEGORY_MESSAGE)
                .setVisibility(NotificationCompat.VISIBILITY_PRIVATE)
                .setAutoCancel(true)
                .setOnlyAlertOnce(burstUpdate)
                .setGroup(GROUP_PREFIX + pairId)
                .setShortcutId(shortcutId)
                .setLocusId(new LocusIdCompat(shortcutId))
                .addPerson(senderPerson)
                .addAction(replyAction)
                .addAction(markReadAction)
                .setBubbleMetadata(bubble)
                .setWhen(when)
                .setShowWhen(true)
                .setNumber(history.size());

        try { NotificationManagerCompat.from(this).notify(notificationId, builder.build()); } catch (Exception ignored) {}
    }

    private void ensureChannel(String channelId, String sender) {
        if (Build.VERSION.SDK_INT < Build.VERSION_CODES.O) return;
        NotificationManager manager = getSystemService(NotificationManager.class);
        if (manager == null) return;
        String channelName = sender.length() > 32 ? sender.substring(0, 32) : sender;
        NotificationChannel channel = new NotificationChannel(channelId, channelName + " · Jiv", NotificationManager.IMPORTANCE_HIGH);
        channel.setDescription("Private conversation notifications from your Jiv person.");
        channel.setShowBadge(true);
        if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.Q) channel.setAllowBubbles(true);
        manager.createNotificationChannel(channel);
    }

    private boolean isAppForeground() {
        android.app.ActivityManager.RunningAppProcessInfo info = new android.app.ActivityManager.RunningAppProcessInfo();
        android.app.ActivityManager.getMyMemoryState(info);
        return info.importance == android.app.ActivityManager.RunningAppProcessInfo.IMPORTANCE_FOREGROUND;
    }
    private String chatUri(String messageId, String pairId) { return "com.moresmoother.jiv://chat?message_id=" + Uri.encode(messageId) + "&pair_id=" + Uri.encode(pairId); }
    private String fallbackBody(String kind) { if ("image".equals(kind)) return "📷 Sent a photo"; if ("video".equals(kind)) return "🎥 Sent a video"; if ("voice".equals(kind)) return "🎤 Sent a voice message"; if ("gif".equals(kind)) return "GIF"; if ("location".equals(kind)) return "📍 Shared a location"; if ("contact".equals(kind)) return "👤 Shared a contact"; if ("file".equals(kind)) return "📎 Sent a file"; return "Sent you a message"; }
    private String safe(String value, String fallback) { return value == null || value.trim().isEmpty() ? fallback : value.trim(); }
    private long parseLong(String value, long fallback) { try { return Long.parseLong(value); } catch (Exception ignored) { return fallback; } }
    private int stableId(String pairId) { int id = pairId.hashCode() & 0x7fffffff; return id == 0 ? 1 : id; }

    private void rememberMessage(String pairId, String id, String body, long when, String kind) {
        String raw = getSharedPreferences(PREFS, Context.MODE_PRIVATE).getString("messages_" + pairId, "[]");
        try {
            JSONArray array = new JSONArray(raw);
            for (int i = 0; i < array.length(); i++) if (id.equals(array.optJSONObject(i).optString("id"))) return;
            JSONObject item = new JSONObject(); item.put("id", id); item.put("body", body); item.put("when", when); item.put("kind", kind); array.put(item);
            while (array.length() > MAX_MESSAGES) array.remove(0);
            getSharedPreferences(PREFS, Context.MODE_PRIVATE).edit().putString("messages_" + pairId, array.toString()).apply();
        } catch (Exception ignored) { getSharedPreferences(PREFS, Context.MODE_PRIVATE).edit().remove("messages_" + pairId).apply(); }
    }
    private List<StoredMessage> readMessages(String pairId) {
        List<StoredMessage> result = new ArrayList<>();
        String raw = getSharedPreferences(PREFS, Context.MODE_PRIVATE).getString("messages_" + pairId, "[]");
        try { JSONArray array = new JSONArray(raw); for (int i = 0; i < array.length(); i++) { JSONObject item = array.getJSONObject(i); result.add(new StoredMessage(safe(item.optString("body"), "Sent you a message"), item.optLong("when", System.currentTimeMillis()))); } } catch (Exception ignored) {}
        return result;
    }
    private static class StoredMessage { final String body; final long when; StoredMessage(String body, long when) { this.body = body; this.when = when; } }
}
