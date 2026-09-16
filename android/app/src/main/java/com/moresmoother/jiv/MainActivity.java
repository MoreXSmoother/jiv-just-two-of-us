package com.moresmoother.jiv;

import android.app.NotificationChannel;
import android.app.NotificationManager;
import android.os.Build;
import android.os.Bundle;
import android.util.Log;
import android.webkit.WebView;
import android.widget.Toast;

import androidx.core.graphics.Insets;
import androidx.core.view.ViewCompat;
import androidx.core.view.WindowInsetsCompat;

import com.getcapacitor.BridgeActivity;
import com.google.firebase.messaging.FirebaseMessaging;

public class MainActivity extends BridgeActivity {
    private static final String CHANNEL_ID = "jiv_messages";
    private static final String TAG = "JivFCM";

    @Override
    public void onCreate(Bundle savedInstanceState) {
        super.onCreate(savedInstanceState);
        installSystemBarInsets();
        createNotificationChannel();
        diagnoseFirebaseToken();
    }

    private void diagnoseFirebaseToken() {
        FirebaseMessaging.getInstance().getToken().addOnCompleteListener(task -> {
            if (!task.isSuccessful()) {
                Exception error = task.getException();
                String message = error == null ? "unknown Firebase token error" : error.toString();
                Log.e(TAG, "FCM getToken failed: " + message, error);
                runOnUiThread(() -> Toast.makeText(
                        this,
                        "Jiv FCM failed: " + compactError(message),
                        Toast.LENGTH_LONG
                ).show());
                return;
            }

            String token = task.getResult();
            String preview = token == null ? "null" : token.substring(0, Math.min(12, token.length()));
            Log.i(TAG, "FCM getToken succeeded: " + preview);
            runOnUiThread(() -> Toast.makeText(
                    this,
                    "Jiv FCM OK: " + preview,
                    Toast.LENGTH_LONG
            ).show());
        });
    }

    private String compactError(String message) {
        return message.replace("com.google.firebase.messaging.", "")
                .replace("java.io.", "")
                .replace("java.lang.", "")
                .replace("android.", "")
                .replace("com.google.android.gms.", "")
                .replace("Exception:", "")
                .trim();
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

    private void createNotificationChannel() {
        if (Build.VERSION.SDK_INT < Build.VERSION_CODES.O) return;
        NotificationChannel channel = new NotificationChannel(
                CHANNEL_ID,
                "Jiv messages",
                NotificationManager.IMPORTANCE_HIGH
        );
        channel.setDescription("New messages and activity from your Jiv partner.");
        NotificationManager manager = getSystemService(NotificationManager.class);
        if (manager != null) manager.createNotificationChannel(channel);
    }
}
