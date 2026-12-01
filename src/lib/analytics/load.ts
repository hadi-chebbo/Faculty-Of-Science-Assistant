import { askMe, forgetMe, peekMe, renew } from "@/lib/auth/client-session";
import { SESSION_CHANGED_EVENT } from "@/lib/auth/session-events";
import { hasSignedInHint } from "@/lib/auth/signed-in-hint";
import { createAnalytics, type SdkLoader } from "./client";
import { isAdminPath } from "./paths";
import { browserEventQueue } from "./queue";
import { findVerdict } from "./session";
import { watchSession } from "./session-watch";

// Entry of the lazily loaded part of analytics (imported dynamically once the page is idle): wires
// the client to the real browser, the real SDK and the session. Nothing here may be imported
// statically from code that is in the first-load bundle.

async function loadSdk(key: string): Promise<SdkLoader> {
  const [{ default: posthog }, { buildPostHogOptions }, { scrubAnalyticsEvent }] = await Promise.all([
    import("posthog-js"),
    import("./options"),
    import("./scrub"),
  ]);
  return {
    start(allow) {
      posthog.init(key, buildPostHogOptions((event) => (event && allow(event) ? scrubAnalyticsEvent(event) : null)));
      return posthog;
    },
  };
}

export function startAnalytics(key: string, onSdkStarted?: () => void): void {
  createAnalytics({
    queue: browserEventQueue(),
    loadSdk: () => loadSdk(key),
    // What the header account control found (kept by `askMe`) is reused, so the session is asked
    // once per page; after a sign-in or sign-out `peekMe` is empty and the request, made in the
    // same moment as the header's, is shared with it.
    ask: () =>
      findVerdict({ peek: peekMe, ask: askMe, renew, onAdminPage: () => isAdminPath(window.location.pathname) }),
    onSessionChange: (callback) =>
      watchSession(
        {
          hint: () => hasSignedInHint(document.cookie),
          onSessionEvent: (notify) => {
            window.addEventListener(SESSION_CHANGED_EVENT, notify);
            return () => window.removeEventListener(SESSION_CHANGED_EVENT, notify);
          },
          onVisible: (notify) => {
            const listener = () => {
              if (document.visibilityState === "visible") notify();
            };
            document.addEventListener("visibilitychange", listener);
            return () => document.removeEventListener("visibilitychange", listener);
          },
          forget: forgetMe,
        },
        callback,
      ),
    onSdkStarted,
    signedInHint: () => hasSignedInHint(document.cookie),
    forgetSession: forgetMe,
  }).start();
}
