package com.moresmoother.jiv;

import android.app.NotificationChannel;
import android.app.NotificationManager;
import android.content.Intent;
import android.content.Context;
import android.net.Uri;
import android.os.Build;
import android.os.Bundle;
import android.webkit.WebView;

import androidx.core.app.RemoteInput;
import androidx.core.graphics.Insets;
import androidx.core.view.ViewCompat;
import androidx.core.view.WindowInsetsCompat;

import com.getcapacitor.BridgeActivity;

import org.json.JSONObject;

public class MainActivity extends BridgeActivity {
    private static final String CHANNEL_ID = "jiv_conversations";
    private static final String PREFS = "jiv_native_notifications";
    private static final String KEY_FOREGROUND = "activity_foreground";

    @Override
    public void onCreate(Bundle savedInstanceState) {
        super.onCreate(savedInstanceState);
        installSystemBarInsets();
        createNotificationChannel();
        handleNotificationIntent(getIntent());
    }

    @Override
    protected void onResume() {
        super.onResume();
        getSharedPreferences(PREFS, Context.MODE_PRIVATE).edit().putBoolean(KEY_FOREGROUND, true).apply();
    }

    @Override
    protected void onPause() {
        getSharedPreferences(PREFS, Context.MODE_PRIVATE).edit().putBoolean(KEY_FOREGROUND, false).apply();
        super.onPause();
    }

    @Override
    protected void onNewIntent(Intent intent) {
        super.onNewIntent(intent);
        setIntent(intent);
        handleNotificationIntent(intent);
    }

    private void handleNotificationIntent(Intent intent) {
        if (intent == null) return;
        Uri uri = intent.getData();
        String messageId = uri == null ? intent.getStringExtra("message_id") : uri.getQueryParameter("message_id");
        String pairId = uri == null ? intent.getStringExtra("pair_id") : uri.getQueryParameter("pair_id");
        String action = intent.getAction();
        if ("com.moresmoother.jiv.MARK_READ".equals(action) && pairId != null) {
            NotificationManager manager = getSystemService(NotificationManager.class);
            if (manager != null) manager.cancel(stableNotificationId(pairId));
        }

        CharSequence replyResult = null;
        Bundle remoteResults = RemoteInput.getResultsFromIntent(intent);
        if (remoteResults != null) replyResult = remoteResults.getCharSequence("jiv_reply_text");
        if (messageId == null && pairId == null && replyResult == null) return;

        try {
            JSONObject detail = new JSONObject();
            if (messageId != null) detail.put("messageId", messageId);
            if (pairId != null) detail.put("pairId", pairId);
            if (action != null) detail.put("action", action);
            if (replyResult != null) detail.put("reply", replyResult.toString());
            emitToWeb(detail.toString());
        } catch (Exception ignored) {
            // Notification navigation must never crash the host activity.
        }
    }

    private void emitToWeb(String detailJson) {
        WebView webView = getBridge().getWebView();
        deliverToWebWhenReady(webView, detailJson, 0);
    }

    private void deliverToWebWhenReady(WebView webView, String detailJson, int attempt) {
        String js = "(function(){const d=" + detailJson + ";" +
                "try{localStorage.setItem('jiv:native-notification',JSON.stringify(d));}catch(e){}" +
                "if(document.readyState!=='loading'){window.dispatchEvent(new CustomEvent('jiv:native-notification',{detail:d}));}" +
                "})();";
        webView.postDelayed(() -> {
            webView.evaluateJavascript(js, value -> {
                if (attempt < 20 && (webView.getUrl() == null || webView.getUrl().equals("about:blank"))) {
                    deliverToWebWhenReady(webView, detailJson, attempt + 1);
                }
            });
        }, attempt == 0 ? 700 : 300);
    }

    private void installSystemBarInsets() {
        WebView webView = getBridge().getWebView();
        ViewCompat.setOnApplyWindowInsetsListener(webView, (view, windowInsets) -> {
            int types = WindowInsetsCompat.Type.systemBars()
                    | WindowInsetsCompat.Type.displayCutout();
            Insets bars = windowInsets.getInsets(types);
            view.setPadding(bars.left, bars.top, bars.right, bars.bottom);
            return new WindowInsetsCompat.Builder(windowInsets)
                    .setInsets(types, Insets.NONE)
                    .build();
        });
        ViewCompat.requestApplyInsets(webView);
    }

    private int stableNotificationId(String pairId) {
        int id = pairId.hashCode() & 0x7fffffff;
        return id == 0 ? 1 : id;
    }

    private void createNotificationChannel() {
        if (Build.VERSION.SDK_INT < Build.VERSION_CODES.O) return;
        NotificationChannel channel = new NotificationChannel(
                CHANNEL_ID,
                "Jiv conversations",
                NotificationManager.IMPORTANCE_HIGH
        );
        channel.setDescription("Private conversations with your Jiv person.");
        channel.setShowBadge(true);
        if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.Q) channel.setAllowBubbles(true);
        NotificationManager manager = getSystemService(NotificationManager.class);
        if (manager != null) manager.createNotificationChannel(channel);
    }
}
