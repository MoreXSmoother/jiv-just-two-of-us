import { Capacitor } from "@capacitor/core";
import { App } from "@capacitor/app";
import { Keyboard, KeyboardResize } from "@capacitor/keyboard";
import { Browser } from "@capacitor/browser";
import { SplashScreen } from "@capacitor/splash-screen";
import { StatusBar, Style } from "@capacitor/status-bar";

const NATIVE_OAUTH_SCHEME = "com.moresmoother.jiv://auth/callback";
const NATIVE_OAUTH_WEB_CALLBACK = "https://www.jiv.lol/auth?native=1";

export function isNativeAndroid() {
  return Capacitor.isNativePlatform() && Capacitor.getPlatform() === "android";
}

export function getNativeOAuthRedirect() {
  return isNativeAndroid() ? NATIVE_OAUTH_WEB_CALLBACK : `${window.location.origin}/`;
}

export function getNativeOAuthCallbackUrl(params: URLSearchParams) {
  const callback = new URL(NATIVE_OAUTH_SCHEME);

  for (const key of ["code", "error", "error_code", "error_description"]) {
    const value = params.get(key);
    if (value) callback.searchParams.set(key, value);
  }

  return callback.toString();
}

export async function setupAndroidNativeShell() {
  if (!isNativeAndroid()) return;

  await Promise.allSettled([
    StatusBar.setStyle({ style: Style.Light }),
    StatusBar.setOverlaysWebView({ overlay: true }),
    Keyboard.setResizeMode({ mode: KeyboardResize.Body }),
  ]);

  const backHandle = await App.addListener("backButton", ({ canGoBack }) => {
    if (canGoBack && window.history.length > 1) {
      window.history.back();
      return;
    }
    void App.minimizeApp();
  });

  const handleAppUrl = (url: string) => {
    const callback = new URL(url);
    if (callback.protocol !== "com.moresmoother.jiv:") return;

    void Browser.close();
    const query = callback.searchParams.toString();
    const target = query ? `/auth?${query}` : "/auth";

    // Reload the same WebView so Supabase Auth can process the PKCE callback
    // during client initialization. The WebView localStorage (including the
    // PKCE verifier created before opening the browser) is preserved.
    window.location.replace(target);
  };

  const openHandle = await App.addListener("appUrlOpen", ({ url }) => {
    handleAppUrl(url);
  });

  const launchUrl = await App.getLaunchUrl();
  if (launchUrl?.url) handleAppUrl(launchUrl.url);

  const externalLinkHandler = (event: Event) => {
    const target = event.target;
    if (!(target instanceof Element)) return;
    const anchor = target.closest("a[href]");
    if (!(anchor instanceof HTMLAnchorElement)) return;

    const href = anchor.href;
    if (!href || new URL(href).origin === window.location.origin) return;
    event.preventDefault();
    void Browser.open({ url: href });
  };
  document.addEventListener("click", externalLinkHandler);

  requestAnimationFrame(() => {
    void SplashScreen.hide({ fadeOutDuration: 180 });
  });

  return () => {
    void backHandle.remove();
    void openHandle.remove();
    document.removeEventListener("click", externalLinkHandler);
  };
}
