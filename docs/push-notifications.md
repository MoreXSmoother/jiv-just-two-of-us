# Jiv Android push notifications

## Runtime permission

Android 13+ requires `POST_NOTIFICATIONS` at runtime. Jiv requests it from the native activity on startup and also checks it from the Capacitor push plugin.

## Registration

The Android push token is stored in `push_tokens` and linked to the signed-in user. If registration happens before login, the token is kept locally and attached after authentication.

## Message delivery

After a message is inserted, the web client invokes the authenticated `send-chat-push` Edge Function. The function finds the other profile in the pair and sends an FCM HTTP v1 notification to that user's Android tokens.

The Edge Function requires the production secret `FIREBASE_SERVICE_ACCOUNT_JSON`. Never commit the service-account JSON or put it in the Android app.

<!-- Production deployment trigger: Android push runtime is platform-gated. -->
<!-- Production deployment check: push registration must reach the live web bundle. -->
