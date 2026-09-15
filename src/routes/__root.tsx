import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { Outlet, Link, createRootRouteWithContext, useRouter, useRouterState, HeadContent, Scripts } from "@tanstack/react-router";
import { useEffect, type ReactNode } from "react";
import appCss from "../styles.css?url";
import chatHeaderFixCss from "../chat-header-fix.css?url";
import { reportLovableError } from "../lib/lovable-error-reporting";
import { Toaster } from "@/components/ui/sonner";
import { useSession } from "@/hooks/use-session";
import { JivLogo } from "@/components/jiv-logo";

function NotFoundComponent() { return <div className="flex min-h-screen items-center justify-center bg-background px-4"><div className="max-w-md text-center"><p className="font-display text-7xl italic text-foreground">404</p><h2 className="mt-4 font-display text-xl italic text-foreground">This page drifted away</h2><p className="mt-2 text-sm text-muted-foreground">The page you're looking for doesn't exist or has been tucked somewhere else.</p><div className="mt-6"><Link to="/" className="inline-flex items-center justify-center rounded-2xl bg-primary px-5 py-2.5 text-sm font-medium text-primary-foreground transition-colors hover:bg-primary/90">Back to us</Link></div></div></div>; }
function ErrorComponent({ error, reset }: { error: Error; reset: () => void }) { console.error(error); const router = useRouter(); useEffect(() => { reportLovableError(error, { boundary: "tanstack_root_error_component" }); }, [error]); return <div className="flex min-h-screen items-center justify-center bg-background px-4"><div className="max-w-md text-center"><h1 className="font-display text-xl italic text-foreground">This page didn't load</h1><p className="mt-2 text-sm text-muted-foreground">Something went wrong on our end. You can try refreshing or head back home.</p><div className="mt-6 flex flex-wrap justify-center gap-2"><button onClick={() => { router.invalidate(); reset(); }} className="inline-flex items-center justify-center rounded-2xl bg-primary px-4 py-2 text-sm font-medium text-primary-foreground transition-colors hover:bg-primary/90">Try again</button><a href="/" className="inline-flex items-center justify-center rounded-2xl border border-input bg-background px-4 py-2 text-sm font-medium text-foreground transition-colors hover:bg-accent">Go home</a></div></div></div>; }

export const Route = createRootRouteWithContext<{ queryClient: QueryClient }>()({
  head: () => ({
    meta: [
      { charSet: "utf-8" },
      { name: "viewport", content: "width=device-width, initial-scale=1, viewport-fit=cover" },
      { title: "Jiv — Just Two of Us" },
      { name: "description", content: "Jiv is a private space for two — your conversations, memories, moods, plans and little rituals, kept between you." },
      { name: "author", content: "Jiv — Just Two of Us" },
      { name: "theme-color", content: "#b86f64" },
      { name: "application-name", content: "Jiv" },
      { name: "apple-mobile-web-app-title", content: "Jiv" },
      { name: "apple-mobile-web-app-capable", content: "yes" },
      { name: "mobile-web-app-capable", content: "yes" },
      { name: "robots", content: "index,follow" },
      { property: "og:site_name", content: "Jiv — Just Two of Us" },
      { property: "og:title", content: "Jiv — Just Two of Us" },
      { property: "og:description", content: "A private space for two." },
      { property: "og:type", content: "website" },
      { property: "og:url", content: "https://www.jiv.lol/" },
      { property: "og:image", content: "https://www.jiv.lol/jiv-icon.svg" },
      { name: "twitter:card", content: "summary" },
      { name: "twitter:title", content: "Jiv — Just Two of Us" },
      { name: "twitter:description", content: "A private space for two." },
    ],
    links: [
      { rel: "stylesheet", href: appCss },
      { rel: "stylesheet", href: chatHeaderFixCss },
      { rel: "icon", href: "/jiv-icon.svg", type: "image/svg+xml" },
      { rel: "shortcut icon", href: "/jiv-icon.svg", type: "image/svg+xml" },
      { rel: "apple-touch-icon", href: "/jiv-icon.svg" },
      { rel: "manifest", href: "/site.webmanifest" },
      { rel: "preconnect", href: "https://fonts.googleapis.com" },
      { rel: "preconnect", href: "https://fonts.gstatic.com", crossOrigin: "anonymous" },
      { rel: "stylesheet", href: "https://fonts.googleapis.com/css2?family=Cormorant+Garamond:ital,wght@0,500;0,600;1,500;1,600&family=Inter:wght@400;500;600&family=JetBrains+Mono:wght@400&display=swap" },
    ],
  }),
  shellComponent: RootShell,
  component: RootComponent,
  notFoundComponent: NotFoundComponent,
  errorComponent: ErrorComponent,
});

function RootShell({ children }: { children: ReactNode }) { return <html lang="en"><head><HeadContent /></head><body>{children}<Scripts /></body></html>; }
function WelcomeScreen() { return <div className="paper-grain flex min-h-screen items-center justify-center bg-paper"><div className="flex flex-col items-center gap-6"><JivLogo className="jiv-splash-logo h-24 w-24 text-ink-soft"/><div className="flex gap-1.5"><span className="jiv-splash-dot size-1.5 rounded-full bg-ink-soft" style={{animationDelay:"0ms"}}/><span className="jiv-splash-dot size-1.5 rounded-full bg-ink-soft" style={{animationDelay:"200ms"}}/><span className="jiv-splash-dot size-1.5 rounded-full bg-ink-soft" style={{animationDelay:"400ms"}}/></div></div></div>; }
function PublicFooter(){return <footer className="flex flex-wrap justify-center gap-x-5 gap-y-2 border-t border-line/60 px-4 py-6 font-mono text-[10px] uppercase tracking-[0.16em] text-ink-soft"><Link to="/about" className="hover:text-terra">about</Link><Link to="/privacy" className="hover:text-terra">privacy</Link><Link to="/terms" className="hover:text-terra">terms</Link><Link to="/contact" className="hover:text-terra">support & safety</Link><span className="basis-full text-center pt-1 normal-case tracking-normal">© {new Date().getFullYear()} Jiv · Founder — MoreSmoother</span></footer>}
function RootComponent() {
  const { queryClient } = Route.useRouteContext();
  const pathname = useRouterState({ select: (state) => state.location.pathname });
  useEffect(() => { const applyAppearance = () => { const html=document.documentElement; html.dataset["jivTheme"]=localStorage.getItem("jiv:theme")||"paper"; html.dataset["jivEyeComfort"]=localStorage.getItem("jiv:eye-comfort")==="on"?"on":"off"; html.classList.toggle("jiv-no-motion",localStorage.getItem("jiv:animations")==="off"); html.classList.toggle("jiv-reduced-motion",localStorage.getItem("jiv:reduced-motion")==="on"); }; applyAppearance(); window.addEventListener("jiv:animation-settings",applyAppearance); window.addEventListener("jiv:appearance-settings",applyAppearance); return()=>{window.removeEventListener("jiv:animation-settings",applyAppearance);window.removeEventListener("jiv:appearance-settings",applyAppearance)}; },[]);
  const session = useSession();
  const isOAuthReturn = typeof window !== "undefined" && new URLSearchParams(window.location.search).has("code");
  if (session === undefined && !isOAuthReturn) return <QueryClientProvider client={queryClient}><WelcomeScreen/></QueryClientProvider>;
  const isPublic = pathname === "/auth" || pathname === "/about" || pathname === "/privacy" || pathname === "/terms" || pathname === "/contact";
  return <QueryClientProvider client={queryClient}><div className="app-ready"><Outlet/>{isPublic && <PublicFooter/>}</div><Toaster position="top-center"/></QueryClientProvider>;
}
