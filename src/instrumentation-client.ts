import { browserErrorQueue } from "@/lib/monitoring/queue";

// Browser error tracking, loaded after the page is shown. This file must not import the Sentry
// SDK statically: it would join the first-load bundle that every visitor downloads. Until the SDK
// is ready, tiny listeners keep the first few errors, which are sent once it has loaded.
const dsn = process.env.NEXT_PUBLIC_SENTRY_DSN;

if (dsn && typeof window !== "undefined") {
  const queue = browserErrorQueue();
  const onError = (event: ErrorEvent) => queue.push(event.error ?? event.message);
  const onRejection = (event: PromiseRejectionEvent) => queue.push(event.reason);
  window.addEventListener("error", onError);
  window.addEventListener("unhandledrejection", onRejection);

  const load = async () => {
    try {
      const [Sentry, { buildSentryOptions }] = await Promise.all([import("@sentry/nextjs"), import("@/lib/monitoring/options")]);
      Sentry.init(buildSentryOptions(dsn, process.env.NEXT_PUBLIC_VERCEL_ENV));
      // The SDK now has its own handlers; remove ours before flushing so nothing is sent twice.
      window.removeEventListener("error", onError);
      window.removeEventListener("unhandledrejection", onRejection);
      queue.ready((error) => {
        Sentry.captureException(error);
      });
    } catch {
      // Error tracking must never break the page (offline, blocked chunk): give up quietly.
    }
  };

  if ("requestIdleCallback" in window) window.requestIdleCallback(() => void load(), { timeout: 4000 });
  else setTimeout(() => void load(), 2000);
}

// Product analytics (PostHog), like error tracking above: only when a key is set (Vercel
// Production), the SDK is never in the first-load bundle, and nothing here may throw. Without a key
// this branch is removed at build time together with its dynamic import, so nothing is shipped.
// With one, a small chunk records page views from page load and, once the page is idle, loads the
// client that learns who is looking, then starts the SDK (src/lib/analytics/start.ts, load.ts).
const posthogKey = process.env.NEXT_PUBLIC_POSTHOG_KEY;

if (posthogKey && typeof window !== "undefined") {
  import("@/lib/analytics/start").then(
    ({ startAnalyticsWhenIdle }) => startAnalyticsWhenIdle(posthogKey),
    () => {
      // Blocked chunk or offline: give up quietly.
    },
  );
}
