import { isAdminPath, pathOf } from "./paths";
import type { EventQueue } from "./queue";

// Records page views from the moment the page loads, before the SDK exists: the page itself and
// every client-side navigation that changes the path (what the SDK's own `capture_pageview:
// "history_change"` counts). They go into the queue with the URL and time of when they happened;
// once the SDK has started, the returned `stop()` hands page views over to it. First-load code:
// small, with no dependency on the SDK. Nothing under /admin is ever recorded.

export type RecorderEnv = {
  queue: EventQueue;
  now: () => number;
  href: () => string;
  referrer: () => string;
  isVisible: () => boolean;
  // Calls back when the document becomes visible; returns its remover.
  onVisible: (callback: () => void) => () => void;
  // Calls back after the path may have changed (pushState, replaceState, back and forward).
  onNavigate: (callback: () => void) => () => void;
};

export function startPageViewRecording(env: RecorderEnv): () => void {
  let active = true;
  const startHref = env.href();
  let lastPath = pathOf(startHref);

  const record = (href: string, referrer: string) => {
    if (isAdminPath(pathOf(href))) return;
    env.queue.push({ name: "$pageview", properties: {}, at: env.now(), url: href, referrer });
  };

  // The page that was opened, once it is visible (a prefetched or background tab is not a visit).
  let removeVisible: (() => void) | null = null;
  if (env.isVisible()) record(startHref, env.referrer());
  else {
    removeVisible = env.onVisible(() => {
      removeVisible?.();
      removeVisible = null;
      if (active) record(env.href(), env.referrer());
    });
  }

  const removeNavigate = env.onNavigate(() => {
    if (!active) return;
    const href = env.href();
    const path = pathOf(href);
    if (path === lastPath) return;
    lastPath = path;
    // As the SDK does for its own client-side page views: the referrer stays the one the visit
    // started with (the scrubber removes it when it is an admin page).
    record(href, env.referrer());
  });

  return () => {
    active = false;
    removeVisible?.();
    removeNavigate();
  };
}

// The real browser: wraps `history.pushState` / `replaceState` (the wrappers stay as pass-throughs
// after `stop`; the SDK wraps them again on top) and listens for `popstate`.
export function browserRecorderEnv(queue: EventQueue): RecorderEnv {
  return {
    queue,
    now: () => Date.now(),
    href: () => window.location.href,
    referrer: () => document.referrer,
    isVisible: () => document.visibilityState === "visible",
    onVisible: (callback) => {
      const listener = () => {
        if (document.visibilityState === "visible") callback();
      };
      document.addEventListener("visibilitychange", listener);
      return () => document.removeEventListener("visibilitychange", listener);
    },
    onNavigate: (callback) => {
      let on = true;
      for (const method of ["pushState", "replaceState"] as const) {
        const original = history[method];
        history[method] = function (this: History, ...args: Parameters<History["pushState"]>) {
          original.apply(this, args);
          if (on) callback();
        };
      }
      window.addEventListener("popstate", callback);
      return () => {
        on = false;
        window.removeEventListener("popstate", callback);
      };
    },
  };
}
