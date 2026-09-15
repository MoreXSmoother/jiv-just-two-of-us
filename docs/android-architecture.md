# Jiv Android Architecture

## Locked direction

- `main` remains the single source of truth for web and Android.
- Android work uses temporary feature branches and PRs; there is no permanent Android branch.
- The Android app is a Capacitor-based native shell with meaningful native capabilities, not a plain website wrapper.
- Shared product logic, Supabase authentication/data access, and core UI remain shared with the web app.
- Android-only capabilities are isolated behind platform-specific adapters/components and stay disabled on the web.

## Native capabilities planned

1. System-browser Google OAuth with Android deep-link return.
2. Push notifications.
3. Native camera/microphone/file handling.
4. Secure native storage and biometric App Lock.
5. Call/realtime lifecycle handling across app background/foreground transitions.
6. Android back-button, keyboard, status/navigation bar, and lifecycle integration.
7. Strict HTTPS-only networking and an allowlisted external-link policy.

## Important server architecture constraint

Jiv currently uses TanStack Start server functions. A bundled Capacitor web app cannot assume those server functions exist locally inside the APK. Before generating the final Android bundle, server-backed calls must therefore continue through a trusted HTTPS API/origin or be moved behind an explicit API boundary. Do not solve this by embedding secrets or a Supabase service-role key in the APK.

## Security baseline

The Android implementation must follow OWASP MASVS principles: no cleartext traffic, no secrets in the client, least-privilege permissions, secure native storage for sensitive local state, system-browser OAuth, and no unsafe JavaScript/native bridges.
