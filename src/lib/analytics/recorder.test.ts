import { describe, expect, it } from "vitest";
import { createEventQueue } from "./queue";
import { startPageViewRecording, type RecorderEnv } from "./recorder";

// A fake browser: `go` changes the address and tells the recorder, like pushState does.
function fakeEnv(start: string, options: { visible?: boolean; referrer?: string } = {}) {
  const queue = createEventQueue();
  let href = start;
  let time = 1000;
  let visible = options.visible ?? true;
  let navigate: (() => void) | null = null;
  let becomeVisible: (() => void) | null = null;
  const env: RecorderEnv = {
    queue,
    now: () => (time += 10),
    href: () => href,
    referrer: () => options.referrer ?? "",
    isVisible: () => visible,
    onVisible: (callback) => {
      becomeVisible = callback;
      return () => (becomeVisible = null);
    },
    onNavigate: (callback) => {
      navigate = callback;
      return () => (navigate = null);
    },
  };
  return {
    env,
    queue,
    go(next: string) {
      href = next;
      navigate?.();
    },
    show() {
      visible = true;
      becomeVisible?.();
    },
    listening: () => navigate !== null,
  };
}

describe("startPageViewRecording", () => {
  it("records the page itself with where the visitor came from", () => {
    const page = fakeEnv("https://x.test/courses/A1", { referrer: "https://chat.example/x" });
    startPageViewRecording(page.env);
    const [view] = page.queue.take();
    expect(view).toMatchObject({ name: "$pageview", url: "https://x.test/courses/A1", referrer: "https://chat.example/x" });
  });

  it("records each client-side navigation with its own URL, in order, keeping the visit's referrer as the SDK does", () => {
    const page = fakeEnv("https://x.test/", { referrer: "https://chat.example/x" });
    startPageViewRecording(page.env);
    page.go("https://x.test/years/1");
    page.go("https://x.test/courses/A1");
    const views = page.queue.take();
    expect(views.map((v) => v.url)).toEqual(["https://x.test/", "https://x.test/years/1", "https://x.test/courses/A1"]);
    expect(views.map((v) => v.referrer)).toEqual(["https://chat.example/x", "https://chat.example/x", "https://chat.example/x"]);
    expect(views[1].at).toBeGreaterThan(views[0].at);
  });

  it("counts a path change only, not a query or hash change (as the SDK's history_change)", () => {
    const page = fakeEnv("https://x.test/search");
    startPageViewRecording(page.env);
    page.go("https://x.test/search?q=a");
    page.go("https://x.test/search?q=ab#x");
    expect(page.queue.take()).toHaveLength(1);
  });

  it("never records /admin", () => {
    const page = fakeEnv("https://x.test/admin/users");
    startPageViewRecording(page.env);
    page.go("https://x.test/admin/courses");
    page.go("https://x.test/courses/A1");
    const views = page.queue.take();
    expect(views.map((v) => v.url)).toEqual(["https://x.test/courses/A1"]);
  });

  it("waits for a hidden page to become visible, once", () => {
    const page = fakeEnv("https://x.test/", { visible: false });
    startPageViewRecording(page.env);
    expect(page.queue.size()).toBe(0);
    page.show();
    page.show();
    expect(page.queue.take()).toHaveLength(1);
  });

  it("stops: nothing is recorded after stop()", () => {
    const page = fakeEnv("https://x.test/");
    const stop = startPageViewRecording(page.env);
    page.queue.take();
    stop();
    expect(page.listening()).toBe(false);
    page.go("https://x.test/exams");
    expect(page.queue.size()).toBe(0);
  });
});
