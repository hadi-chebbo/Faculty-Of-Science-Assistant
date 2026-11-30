import type { AnalyticsEventName, AnalyticsEvents } from "./events";
import { isAdminPath } from "./paths";
import { browserEventQueue } from "./queue";

// Records a product event. A no-op without a PostHog key (development, tests, CI, previews), on
// the server and on /admin pages; never throws. Until the SDK is ready and the session is known
// the event waits in the bounded queue.
export function track<E extends AnalyticsEventName>(event: E, properties?: AnalyticsEvents[E]): void {
  if (!process.env.NEXT_PUBLIC_POSTHOG_KEY || typeof window === "undefined") return;
  try {
    if (isAdminPath(window.location.pathname)) return;
    browserEventQueue().push({
      name: event,
      properties: { ...properties },
      at: Date.now(),
      url: window.location.href,
    });
  } catch {
    // Analytics must never break the page.
  }
}
