import { describe, expect, it, vi } from "vitest";
import { createAnalytics, type AnalyticsSdk, type GateEvent, type SdkLoader, type Verdict } from "./client";
import { createEventQueue, type QueuedEvent } from "./queue";

// `as` is who the event is sent as: "anonymous" (the cookieless visitor) or the identified id.
type Sent = { name: string; properties: Record<string, unknown>; timestamp?: Date; as: string };

const student: Verdict = { student: "student-1" };
const otherStudent: Verdict = { student: "student-2" };

function deferred<T>() {
  let resolve!: (value: T) => void;
  let reject!: (error: unknown) => void;
  const promise = new Promise<T>((res, rej) => {
    resolve = res;
    reject = rej;
  });
  return { promise, resolve, reject };
}

const flushPromises = () => new Promise((resolve) => setTimeout(resolve, 0));

const view = (n: number, referrer?: string): QueuedEvent => ({
  name: "$pageview",
  properties: {},
  at: 1000 + n,
  url: `https://x.test/p${n}`,
  referrer,
});
const custom = (n: number): QueuedEvent => ({ name: "something", properties: { n }, at: 1000 + n, url: `https://x.test/p${n}` });

// A fake SDK that behaves like the real one where it matters: every capture goes through
// `before_send` (here `allow`) and only what passes is "sent".
function setup(options: { ask?: () => Promise<Verdict>; loadSdk?: () => Promise<SdkLoader>; hint?: () => boolean } = {}) {
  const queue = createEventQueue();
  const sent: Sent[] = [];
  const state = { loads: 0, starts: 0, started: 0, sessionChange: null as null | (() => void) };
  let forgotten = 0;
  const identity = { id: "anonymous", identifyCalls: [] as unknown[][], resets: 0 };
  let allow: (event: GateEvent) => boolean = () => false;
  const sdk: AnalyticsSdk = {
    capture(name, properties, opts) {
      if (allow({ event: name, properties })) sent.push({ name, properties: properties ?? {}, timestamp: opts?.timestamp, as: identity.id });
    },
    // Like the real one: takes the id at once, and sends `$identify` through the gate.
    identify(...args: [string]) {
      identity.identifyCalls.push(args);
      identity.id = args[0];
      if (allow({ event: "$identify", properties: {} })) sent.push({ name: "$identify", properties: {}, as: identity.id });
    },
    reset() {
      identity.resets++;
      identity.id = "anonymous";
    },
  };
  const loadSdk =
    options.loadSdk ??
    (async () => {
      state.loads++;
      return {
        start(gate) {
          state.starts++;
          allow = gate;
          return sdk;
        },
      };
    });
  const analytics = createAnalytics({
    queue,
    loadSdk,
    ask: options.ask ?? (async () => "visitor"),
    onSessionChange: (callback) => {
      state.sessionChange = callback;
      return () => (state.sessionChange = null);
    },
    onSdkStarted: () => state.started++,
    signedInHint: options.hint,
    forgetSession: () => forgotten++,
  });
  return {
    queue,
    sent,
    state,
    identity,
    forgotten: () => forgotten,
    analytics,
    // What the SDK does by itself: its first page view at start-up, and page views for navigations.
    sdkFirstPageview: (url: string) => sdk.capture("$pageview", { $current_url: url, $referrer: "$direct" }),
    sdkNavigation: (url: string) => sdk.capture("$pageview", { $current_url: url, navigation_type: "pushState" }),
    changeSession: () => state.sessionChange?.(),
  };
}

describe("analytics client: waiting", () => {
  it("sends nothing and loads nothing before the first session answer, then sends in order once", async () => {
    const answer = deferred<Verdict>();
    const t = setup({ ask: () => answer.promise });
    t.analytics.start();
    [1, 2, 3].forEach((n) => t.queue.push(custom(n)));
    await flushPromises();
    expect(t.state.loads).toBe(0);
    expect(t.sent).toEqual([]);

    answer.resolve("visitor");
    await flushPromises();
    expect(t.state.loads).toBe(1);
    expect(t.sent.map((e) => e.properties.n)).toEqual([1, 2, 3]);
    // Sent once, never again.
    await flushPromises();
    expect(t.sent).toHaveLength(3);
  });

  it("is bounded: with more than the limit waiting the oldest are lost", async () => {
    const answer = deferred<Verdict>();
    const t = setup({ ask: () => answer.promise });
    t.analytics.start();
    for (let n = 1; n <= 25; n++) t.queue.push(custom(n));
    answer.resolve(student);
    await flushPromises();
    expect(t.sent).toHaveLength(20);
    expect(t.sent[0].properties.n).toBe(6);
    expect(t.sent[19].properties.n).toBe(25);
  });

  it("sends events recorded after the SDK is ready straight away", async () => {
    const t = setup();
    t.analytics.start();
    await flushPromises();
    t.queue.push(custom(1));
    expect(t.sent.map((e) => e.name)).toEqual(["something"]);
  });

  it("keeps the URL and time of when a queued event happened", async () => {
    const answer = deferred<Verdict>();
    const t = setup({ ask: () => answer.promise });
    t.analytics.start();
    t.queue.push(view(1, "https://chat.example/"));
    t.queue.push(view(2, "https://x.test/p1"));
    answer.resolve("visitor");
    await flushPromises();
    expect(t.sent.map((e) => e.properties.$current_url)).toEqual(["https://x.test/p1", "https://x.test/p2"]);
    expect(t.sent.map((e) => e.properties.$pathname)).toEqual(["/p1", "/p2"]);
    expect(t.sent.map((e) => e.properties.$referrer)).toEqual(["https://chat.example/", "https://x.test/p1"]);
    expect(t.sent[0].timestamp?.getTime()).toBe(1001);
    expect(t.sent[0].properties.$referring_domain).toBe("chat.example");
  });

  it("marks a direct visit as such", async () => {
    const t = setup();
    t.analytics.start();
    t.queue.push(view(1));
    await flushPromises();
    expect(t.sent[0].properties).toMatchObject({ $referrer: "$direct", $referring_domain: "$direct" });
  });
});

describe("analytics client: page views and the SDK's own first page view", () => {
  it("does not count the current page twice when the SDK starts", async () => {
    const answer = deferred<Verdict>();
    const t = setup({ ask: () => answer.promise });
    t.analytics.start();
    t.queue.push(view(1));
    t.queue.push(view(2, "https://x.test/p1"));
    answer.resolve("visitor");
    await flushPromises();
    t.sdkFirstPageview("https://x.test/p2"); // the SDK's own, a moment after init
    expect(t.sent.map((e) => e.properties.$current_url)).toEqual(["https://x.test/p1", "https://x.test/p2"]);
    // Later navigations are counted by the SDK.
    t.sdkNavigation("https://x.test/p3");
    expect(t.sent).toHaveLength(3);
  });

  it("lets the SDK's first page view through when no page view was queued", async () => {
    const t = setup();
    t.analytics.start();
    await flushPromises();
    t.sdkFirstPageview("https://x.test/p1");
    expect(t.sent).toHaveLength(1);
  });

  it("tells the recorder when the SDK took over", async () => {
    const t = setup();
    t.analytics.start();
    await flushPromises();
    expect(t.state.started).toBe(1);
  });
});

describe("analytics client: admin", () => {
  it("drops the queue and never loads the SDK, and ignores everything later", async () => {
    const answer = deferred<Verdict>();
    const t = setup({ ask: () => answer.promise });
    t.analytics.start();
    t.queue.push(view(1));
    t.queue.push(custom(2));
    answer.resolve("admin");
    await flushPromises();
    expect(t.state.loads).toBe(0);
    expect(t.queue.size()).toBe(0);
    t.queue.push(view(3));
    t.queue.push(custom(4));
    await flushPromises();
    expect(t.queue.size()).toBe(0);
    expect(t.sent).toEqual([]);
  });

  it("stops the SDK's own page views when the account turns out to be an admin after it started", async () => {
    let next: Verdict = "visitor";
    const t = setup({ ask: async () => next });
    t.analytics.start();
    await flushPromises();
    t.sdkNavigation("https://x.test/p1");
    expect(t.sent).toHaveLength(1);

    next = "admin";
    t.changeSession();
    await flushPromises();
    t.sdkNavigation("https://x.test/p2");
    t.queue.push(custom(1));
    expect(t.sent).toHaveLength(1);
  });

  it("resumes counting when the admin signs out", async () => {
    let next: Verdict = "admin";
    const t = setup({ ask: async () => next });
    t.analytics.start();
    await flushPromises();
    t.queue.push(custom(1));
    expect(t.state.loads).toBe(0);

    next = "visitor";
    t.changeSession();
    await flushPromises();
    expect(t.state.loads).toBe(1);
    t.queue.push(custom(2));
    t.sdkNavigation("https://x.test/p9");
    expect(t.sent.map((e) => e.name)).toEqual(["something", "$pageview"]);
    expect(t.sent[0].properties.n).toBe(2);
  });
});

describe("analytics client: the session is unknown", () => {
  it("holds, never sends, when the answer is unknown", async () => {
    const t = setup({ ask: async () => "unknown" });
    t.analytics.start();
    t.queue.push(view(1));
    await flushPromises();
    expect(t.state.loads).toBe(0);
    expect(t.sent).toEqual([]);
    expect(t.queue.size()).toBe(1);
  });

  it("holds, never sends, when asking fails", async () => {
    const t = setup({ ask: () => Promise.reject(new Error("offline")) });
    t.analytics.start();
    t.queue.push(view(1));
    await flushPromises();
    expect(t.state.loads).toBe(0);
    expect(t.sent).toEqual([]);
  });

  it("an unknown answer that later becomes a visitor sends what was held", async () => {
    let next: Verdict = "unknown";
    const t = setup({ ask: async () => next });
    t.analytics.start();
    t.queue.push(custom(1));
    await flushPromises();
    next = "visitor";
    t.changeSession();
    await flushPromises();
    expect(t.sent.map((e) => e.properties.n)).toEqual([1]);
  });
});

describe("analytics client: session changes", () => {
  it("holds events until the new answer, then sends them (a student signed in)", async () => {
    const answer = deferred<Verdict>();
    // The second ask is the one made after the change.
    const t = setup({ ask: vi.fn().mockResolvedValueOnce("visitor").mockReturnValueOnce(answer.promise) });
    t.analytics.start();
    await flushPromises();
    t.changeSession();
    t.queue.push(custom(1));
    t.sdkNavigation("https://x.test/after-sign-in");
    expect(t.sent).toEqual([]);
    answer.resolve(student);
    await flushPromises();
    expect(t.sent.map((e) => [e.name, e.as])).toEqual([
      ["something", "student-1"],
      ["$pageview", "student-1"],
    ]);
    expect(t.sent[1].properties.$current_url).toBe("https://x.test/after-sign-in");
  });

  it("drops what was held when the new answer is an admin", async () => {
    const answer = deferred<Verdict>();
    const t = setup({ ask: vi.fn().mockResolvedValueOnce("visitor").mockReturnValueOnce(answer.promise) });
    t.analytics.start();
    await flushPromises();
    t.changeSession();
    t.queue.push(custom(1));
    t.sdkNavigation("https://x.test/p1");
    answer.resolve("admin");
    await flushPromises();
    expect(t.sent).toEqual([]);
    expect(t.queue.size()).toBe(0);
  });

  it("an older answer that arrives late is ignored", async () => {
    const first = deferred<Verdict>();
    const second = deferred<Verdict>();
    const t = setup({ ask: vi.fn().mockReturnValueOnce(first.promise).mockReturnValueOnce(second.promise) });
    t.analytics.start();
    t.changeSession();
    second.resolve("admin");
    await flushPromises();
    first.resolve("visitor");
    await flushPromises();
    expect(t.state.loads).toBe(0);
  });
});

describe("analytics client: who a student is", () => {
  it("identifies a signed-in student by the id alone, before anything is sent", async () => {
    const t = setup({ ask: async () => student });
    t.analytics.start();
    t.queue.push(view(1));
    await flushPromises();
    t.queue.push(custom(2));
    expect(t.identity.identifyCalls).toEqual([["student-1"]]);
    expect(t.sent.map((e) => [e.name, e.as])).toEqual([
      ["$pageview", "student-1"],
      ["something", "student-1"],
    ]);
  });

  it("never identifies a visitor or an admin", async () => {
    for (const verdict of ["visitor", "admin", "unknown"] as const) {
      const t = setup({ ask: async () => verdict });
      t.analytics.start();
      t.queue.push(custom(1));
      await flushPromises();
      expect(t.identity.identifyCalls).toEqual([]);
    }
  });

  // Each `$identify` PostHog receives starts a new cookieless session, so it is sent only to link.
  it("sends the linking $identify once, when visits of this page were counted before signing in", async () => {
    let next: Verdict = "visitor";
    const t = setup({ ask: async () => next });
    t.analytics.start();
    t.queue.push(view(1));
    await flushPromises();
    next = student;
    t.changeSession();
    await flushPromises();
    t.changeSession();
    await flushPromises();
    t.queue.push(custom(2));
    expect(t.sent.map((e) => [e.name, e.as])).toEqual([
      ["$pageview", "anonymous"],
      ["$identify", "student-1"],
      ["something", "student-1"],
    ]);
    expect(t.identity.identifyCalls).toHaveLength(1);
  });

  it("sends the linking $identify when an email was confirmed on this page, which also signed the student in", async () => {
    const t = setup({ ask: async () => student });
    t.analytics.start();
    t.queue.push({ ...custom(1), name: "email_confirmed", properties: {} });
    await flushPromises();
    expect(t.sent.map((e) => e.name)).toEqual(["$identify", "email_confirmed"]);
  });

  it("forgets the student on sign-out: what follows is a new visitor", async () => {
    const answer = deferred<Verdict>();
    const t = setup({ ask: vi.fn().mockResolvedValueOnce(student).mockReturnValueOnce(answer.promise) });
    t.analytics.start();
    await flushPromises();
    t.queue.push(custom(1));
    t.changeSession();
    t.queue.push(custom(2));
    t.sdkNavigation("https://x.test/after-sign-out");
    answer.resolve("visitor");
    await flushPromises();
    expect(t.identity.resets).toBe(1);
    expect(t.sent.map((e) => e.as)).toEqual(["student-1", "anonymous", "anonymous"]);
  });

  // A refresh that failed, or a sign-out in another tab: no event, only the hint cookie is gone.
  it("notices that the session ended without a sign-out, before the next event is sent", async () => {
    let hint = true;
    const t = setup({ hint: () => hint, ask: vi.fn().mockResolvedValueOnce(student).mockResolvedValueOnce("visitor") });
    t.analytics.start();
    await flushPromises();
    t.queue.push(custom(1));
    hint = false;
    t.queue.push(custom(2));
    t.sdkNavigation("https://x.test/p3");
    expect(t.sent).toHaveLength(1);
    await flushPromises();
    expect(t.forgotten()).toBe(1);
    expect(t.sent.map((e) => [e.name, e.as])).toEqual([
      ["something", "student-1"],
      ["something", "anonymous"],
      ["$pageview", "anonymous"],
    ]);
  });

  it("does not ask again and again when the hint was never there", async () => {
    const ask = vi.fn(async () => student);
    const t = setup({ hint: () => false, ask });
    t.analytics.start();
    await flushPromises();
    t.queue.push(custom(1));
    t.queue.push(custom(2));
    await flushPromises();
    expect(ask).toHaveBeenCalledTimes(1);
    expect(t.sent.map((e) => e.as)).toEqual(["student-1", "student-1"]);
  });

  it("identifies the other student after a switch, never merging the two", async () => {
    let next: Verdict = student;
    const t = setup({ ask: async () => next });
    t.analytics.start();
    await flushPromises();
    t.queue.push(custom(1));
    next = otherStudent;
    t.changeSession();
    await flushPromises();
    t.queue.push(custom(2));
    expect(t.identity.resets).toBe(1);
    expect(t.identity.identifyCalls).toEqual([["student-1"], ["student-2"]]);
    expect(t.sent.map((e) => [e.name, e.as])).toEqual([
      ["something", "student-1"],
      ["something", "student-2"],
    ]);
  });

  it("forgets the student when an admin signs in, so the next visitor is not counted as them", async () => {
    let next: Verdict = student;
    const t = setup({ ask: async () => next });
    t.analytics.start();
    await flushPromises();
    next = "admin";
    t.changeSession();
    await flushPromises();
    t.queue.push(custom(1));
    next = "visitor";
    t.changeSession();
    await flushPromises();
    t.queue.push(custom(2));
    expect(t.sent.map((e) => [e.properties.n, e.as])).toEqual([[2, "anonymous"]]);
  });

  it("sends nothing more when the identity cannot be set", async () => {
    const captured: string[] = [];
    const t = setup({
      loadSdk: async () => ({
        start: () => ({
          capture: (name: string) => captured.push(name),
          identify() {
            throw new Error("boom");
          },
          reset() {},
        }),
      }),
      ask: async () => student,
    });
    t.analytics.start();
    t.queue.push(custom(1));
    await flushPromises();
    expect(() => t.queue.push(custom(2))).not.toThrow();
    expect(captured).toEqual([]);
  });
});

describe("analytics client: failures", () => {
  it("a failed load is silent and nothing is sent afterwards", async () => {
    const t = setup({ loadSdk: () => Promise.reject(new Error("chunk blocked")) });
    t.analytics.start();
    t.queue.push(custom(1));
    await flushPromises();
    expect(() => t.queue.push(custom(2))).not.toThrow();
    expect(t.sent).toEqual([]);
    expect(t.queue.size()).toBe(0);
  });

  it("an SDK that throws on start is silent", async () => {
    const t = setup({
      loadSdk: async () => ({
        start() {
          throw new Error("boom");
        },
      }),
    });
    t.analytics.start();
    await flushPromises();
    expect(() => t.queue.push(custom(1))).not.toThrow();
  });

  it("an SDK that throws on capture never breaks the caller", async () => {
    const t = setup({
      loadSdk: async () => ({
        start: () => ({
          capture() {
            throw new Error("boom");
          },
          identify() {},
          reset() {},
        }),
      }),
    });
    t.analytics.start();
    await flushPromises();
    expect(() => t.queue.push(custom(1))).not.toThrow();
  });
});
