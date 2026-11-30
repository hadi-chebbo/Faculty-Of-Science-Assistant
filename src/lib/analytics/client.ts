import type { EventQueue, QueuedEvent } from "./queue";

// The browser analytics client: the one place that decides whether an event may be sent and then
// talks to the SDK. Loaded lazily (never in the first-load bundle). Everything it depends on is
// injected so it can be tested with a fake SDK.
//
// Who is looking decides everything. Events wait in the queue until the session is known:
//   - visitor or student: counted. The SDK is loaded then, never before.
//   - admin: never counted. The queue is dropped, nothing later is kept, the SDK is not even loaded.
//   - unknown (the session request failed, or an admin's expired session that cannot be renewed
//     here): held, never sent, because the account might be the admin.
// Every send path goes through `allow`, which the SDK calls as `before_send`, including the SDK's
// own automatic page views. Consent opt-out of the SDK is deliberately not used: it stores a flag
// on the device, and the visitor-counting mode stores nothing.

export type Verdict = "visitor" | "student" | "admin" | "unknown";

export type GateEvent = { event: string; properties?: Record<string, unknown> };

export type AnalyticsSdk = {
  capture(name: string, properties?: Record<string, unknown>, options?: { timestamp?: Date }): unknown;
};

export type SdkLoader = {
  // Starts the SDK; it calls `allow` for every event it is about to send and drops the event when
  // it answers false.
  start(allow: (event: GateEvent) => boolean): AnalyticsSdk;
};

export type ClientDeps = {
  queue: EventQueue;
  loadSdk: () => Promise<SdkLoader>;
  // Who is signed in. Resolves with "unknown" (or rejects) when that cannot be told.
  ask: () => Promise<Verdict>;
  // Calls back when the browser signs in or out; returns its remover.
  onSessionChange: (callback: () => void) => () => void;
  // The SDK took over page views; the early recorder can stop.
  onSdkStarted?: () => void;
};

type Phase = "pending" | "counting" | "off";

function parts(url: string): { host?: string; pathname?: string } {
  try {
    const parsed = new URL(url);
    return { host: parsed.host, pathname: parsed.pathname };
  } catch {
    return {};
  }
}

// The properties of a late send: the page the event happened on, not the page now showing.
function replayProperties(event: QueuedEvent): Record<string, unknown> {
  const { host, pathname } = parts(event.url);
  const properties: Record<string, unknown> = { ...event.properties, $current_url: event.url, $host: host, $pathname: pathname };
  if (event.name === "$pageview") {
    properties.$referrer = event.referrer || "$direct";
    properties.$referring_domain = (event.referrer && parts(event.referrer).host) || "$direct";
  }
  return properties;
}

export function createAnalytics(deps: ClientDeps): { start(): void; stop(): void } {
  const { queue } = deps;
  let phase: Phase = "pending";
  let dead = false;
  let sdk: AnalyticsSdk | null = null;
  let loading: Promise<void> | null = null;
  let epoch = 0;
  let replaying = false;
  // After the queued page views are sent, the SDK's own first page view of the same page is dropped.
  let skipInitialPageview = false;
  let removeSessionListener: (() => void) | null = null;

  function hold(event: QueuedEvent) {
    queue.hold(event);
  }

  function flush() {
    if (!sdk) return;
    const events = queue.take();
    replaying = true;
    try {
      for (const event of events) sdk.capture(event.name, replayProperties(event), { timestamp: new Date(event.at) });
    } catch {
      // A failing SDK must never break the page.
    } finally {
      replaying = false;
    }
    if (events.some((event) => event.name === "$pageview")) skipInitialPageview = true;
  }

  // The SDK's `before_send` gate.
  function allow(event: GateEvent): boolean {
    if (dead || phase === "off") return false;
    if (replaying) return phase === "counting";
    const isPageview = event.event === "$pageview";
    const properties = event.properties ?? {};
    if (isPageview && skipInitialPageview && properties.navigation_type === undefined) {
      skipInitialPageview = false;
      return false;
    }
    if (phase === "counting") return true;
    // Pending: a page view made now (a navigation right after signing in) waits for the answer.
    if (isPageview && typeof properties.$current_url === "string") {
      hold({
        name: "$pageview",
        properties: {},
        at: Date.now(),
        url: properties.$current_url,
        referrer: typeof properties.$referrer === "string" ? properties.$referrer : undefined,
      });
    }
    return false;
  }

  function handle(event: QueuedEvent) {
    if (dead || phase === "off") return;
    if (phase === "counting" && sdk) {
      try {
        sdk.capture(event.name, event.properties);
      } catch {
        // Never break the page.
      }
    } else hold(event);
  }

  function ensureSdk(): Promise<void> {
    loading ??= (async () => {
      try {
        const loader = await deps.loadSdk();
        sdk = loader.start(allow);
        deps.onSdkStarted?.();
      } catch {
        // Blocked chunk, offline, an SDK that throws: give up quietly for this page.
        dead = true;
        queue.setSink(() => {});
        queue.clear();
      }
    })();
    return loading;
  }

  async function resolve() {
    const mine = ++epoch;
    let verdict: Verdict;
    try {
      verdict = await deps.ask();
    } catch {
      verdict = "unknown";
    }
    if (mine !== epoch || dead) return;
    if (verdict === "admin") {
      phase = "off";
      queue.clear();
      return;
    }
    if (verdict === "unknown") {
      phase = "pending";
      return;
    }
    phase = "counting";
    await ensureSdk();
    // A newer answer took over meanwhile (it flushes if it counts).
    if (mine !== epoch || dead || phase !== "counting") return;
    flush();
  }

  return {
    start() {
      queue.setSink(handle);
      removeSessionListener = deps.onSessionChange(() => {
        // Hold everything until the new answer; an admin's answer drops it.
        phase = "pending";
        void resolve();
      });
      void resolve();
    },
    stop() {
      removeSessionListener?.();
      queue.setSink(null);
    },
  };
}
