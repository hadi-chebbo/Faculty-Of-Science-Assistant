import { describe, expect, it } from "vitest";
import { scrubAnalyticsEvent, type ScrubbableEvent } from "./scrub";

const SITE = "https://unimate-fs.online";

function pageview(properties: Record<string, unknown>, extra: Partial<ScrubbableEvent> = {}): ScrubbableEvent {
  return { event: "$pageview", properties: { $current_url: `${SITE}/`, $pathname: "/", ...properties }, ...extra };
}

describe("scrubAnalyticsEvent: admin", () => {
  it("drops an event whose current URL is /admin or under it", () => {
    for (const path of ["/admin", "/admin/", "/admin/users", "/admin/users/abc?x=1", "/%61dmin/users", "/admin//users"]) {
      expect(scrubAnalyticsEvent(pageview({ $current_url: `${SITE}${path}`, $pathname: path }))).toBeNull();
    }
  });

  it("drops it when only $pathname says admin", () => {
    expect(scrubAnalyticsEvent({ event: "$pageview", properties: { $pathname: "/admin/courses" } })).toBeNull();
  });

  it("keeps paths that only start with the same letters", () => {
    for (const path of ["/administrators", "/adminx/users", "/courses/admin"]) {
      expect(scrubAnalyticsEvent(pageview({ $current_url: `${SITE}${path}`, $pathname: path }))).not.toBeNull();
    }
  });

  it("drops an admin address that cannot be decoded", () => {
    expect(scrubAnalyticsEvent(pageview({ $current_url: `${SITE}/admin/%zz`, $pathname: "/admin/%zz" }))).toBeNull();
  });

  it("removes an admin page from the earlier-page properties too", () => {
    const result = scrubAnalyticsEvent(
      pageview({ $prev_pageview_pathname: "/admin/users/abc", $session_entry_url: `${SITE}/admin/users?q=a`, $session_entry_pathname: "/exams" }),
    );
    expect(result?.properties).not.toHaveProperty("$prev_pageview_pathname");
    expect(result?.properties).not.toHaveProperty("$session_entry_url");
    expect(result?.properties?.$session_entry_pathname).toBe("/exams");
  });

  it("returns null for a null event", () => {
    expect(scrubAnalyticsEvent(null)).toBeNull();
  });

  it("removes a same-site admin referrer but keeps the referring domain", () => {
    const result = scrubAnalyticsEvent(
      pageview({ $referrer: `${SITE}/admin/users?page=2`, $referring_domain: "unimate-fs.online", $initial_referrer: `${SITE}/admin` }),
    );
    expect(result?.properties).not.toHaveProperty("$referrer");
    expect(result?.properties).not.toHaveProperty("$initial_referrer");
    expect(result?.properties?.$referring_domain).toBe("unimate-fs.online");
  });
});

describe("scrubAnalyticsEvent: secrets and search words", () => {
  it("removes token and ticket from every URL property and keeps other parameters", () => {
    const result = scrubAnalyticsEvent(
      pageview({
        $current_url: `${SITE}/confirm-email?token=abc&page=2#top`,
        $pathname: "/confirm-email?token=abc",
        $referrer: `${SITE}/x?ticket=def&keep=1`,
        $session_entry_url: `${SITE}/confirm-email?token=abc`,
        $initial_current_url: `${SITE}/a?ticket=1&b=2`,
        $initial_referrer: `${SITE}/y?token=1`,
        $session_entry_pathname: "/p?token=1",
      }),
    );
    expect(result?.properties).toMatchObject({
      $current_url: `${SITE}/confirm-email?page=2#top`,
      $pathname: "/confirm-email",
      $referrer: `${SITE}/x?keep=1`,
      $session_entry_url: `${SITE}/confirm-email`,
      $initial_current_url: `${SITE}/a?b=2`,
      $initial_referrer: `${SITE}/y`,
      $session_entry_pathname: "/p",
    });
    expect(JSON.stringify(result)).not.toMatch(/token|ticket/);
  });

  it("cleans URLs inside $set and $set_once, at the top level and inside properties", () => {
    const result = scrubAnalyticsEvent(
      pageview(
        { $set: { $current_url: `${SITE}/a?token=1`, $referrer: `${SITE}/b?q=graphs` }, $set_once: { $initial_current_url: `${SITE}/c?ticket=2` } },
        { $set: { $current_url: `${SITE}/a?token=1&k=v` }, $set_once: { $initial_referrer: `${SITE}/d?q=x&k=v` } },
      ),
    );
    expect(JSON.stringify(result)).not.toMatch(/token|ticket|graphs|q=x/);
    expect(result?.$set).toEqual({ $current_url: `${SITE}/a?k=v` });
    expect(result?.$set_once).toEqual({ $initial_referrer: `${SITE}/d?k=v` });
  });

  it("handles relative URLs and hashes", () => {
    const result = scrubAnalyticsEvent(pageview({ $current_url: "/search?q=hello&type=exam#page=3", $referrer: "/x#/y?token=1&z=2" }));
    expect(result?.properties).toMatchObject({ $current_url: "/search?type=exam#page=3", $referrer: "/x#/y?z=2" });
  });

  it("removes the q parameter (the words of a search) from every URL", () => {
    const result = scrubAnalyticsEvent(
      pageview({
        $current_url: `${SITE}/search?q=final+exam&type=exam`,
        $session_entry_url: `${SITE}/search?q=secret%20words`,
        $referrer: `${SITE}/search?q=graphs`,
        $initial_current_url: `${SITE}/search?q=graphs`,
      }),
    );
    expect(result?.properties?.$current_url).toBe(`${SITE}/search?type=exam`);
    expect(JSON.stringify(result)).not.toMatch(/final|secret|graphs/);
  });

  it("keeps only the host of an outside referrer, never its path or query (a Google search carries the words)", () => {
    const result = scrubAnalyticsEvent(
      pageview({ $referrer: "https://www.google.com/search?q=lu+graphs&hl=en#x", $initial_referrer: "https://l.wl.co/l?u=abc" }),
    );
    expect(result?.properties).toMatchObject({ $referrer: "https://www.google.com/", $initial_referrer: "https://l.wl.co/" });
  });

  it("removes the session-entry keyword forms too", () => {
    const result = scrubAnalyticsEvent(pageview({ $session_entry_utm_term: "graphs", $session_entry_ph_keyword: "graphs" }));
    expect(JSON.stringify(result)).not.toContain("graphs");
  });

  it("removes search-engine keywords", () => {
    const result = scrubAnalyticsEvent(
      pageview({ $search_engine: "google", ph_keyword: "lu graphs", $initial_ph_keyword: "x", utm_term: "t", utm_source: "whatsapp" }),
    );
    expect(result?.properties).toMatchObject({ $search_engine: "google", utm_source: "whatsapp" });
    for (const key of ["ph_keyword", "$initial_ph_keyword", "utm_term"]) expect(result?.properties).not.toHaveProperty(key);
  });

  it("removes the page title of the search page, which holds the words, and keeps others", () => {
    const search = scrubAnalyticsEvent(pageview({ $current_url: `${SITE}/search?q=graphs`, $pathname: "/search", title: "“graphs” – Search | UniMate" }));
    expect(search?.properties).not.toHaveProperty("title");
    const other = scrubAnalyticsEvent(pageview({ $current_url: `${SITE}/exams`, $pathname: "/exams", title: "Previous exams | UniMate" }));
    expect(other?.properties?.title).toBe("Previous exams | UniMate");
  });
});

describe("scrubAnalyticsEvent: personal data", () => {
  it("never lets email or name through, anywhere", () => {
    const result = scrubAnalyticsEvent(
      pageview(
        { email: "a@b.c", $email: "a@b.c", name: "Ada", $name: "Ada", $set: { email: "a@b.c", name: "Ada", keep: 1 } },
        { $set: { email: "a@b.c", $name: "Ada" }, $set_once: { name: "Ada" } },
      ),
    );
    expect(JSON.stringify(result)).not.toMatch(/a@b\.c|Ada/);
  });
});

describe("scrubAnalyticsEvent: custom events", () => {
  const catalog = { resource_opened: ["resourceId", "type"] };

  it("keeps the catalogued properties and SDK defaults, removes the rest", () => {
    const result = scrubAnalyticsEvent(
      { event: "resource_opened", properties: { resourceId: "r1", type: "exam", title: "Secret", $browser: "Chrome", $current_url: `${SITE}/resources/r1` } },
      catalog,
    );
    expect(result?.properties).toEqual({ resourceId: "r1", type: "exam", $browser: "Chrome", $current_url: `${SITE}/resources/r1` });
  });

  // The SDK puts these two in every event's properties; without them PostHog refuses the event.
  it("keeps what the SDK needs to deliver the event", () => {
    const result = scrubAnalyticsEvent(
      { event: "resource_opened", properties: { resourceId: "r1", token: "phc_public", distinct_id: "$posthog_cookieless", $cookieless_mode: true } },
      catalog,
    );
    expect(result?.properties).toEqual({ resourceId: "r1", token: "phc_public", distinct_id: "$posthog_cookieless", $cookieless_mode: true });
  });

  it("drops an event that is not in the catalog", () => {
    expect(scrubAnalyticsEvent({ event: "made_up", properties: { $current_url: `${SITE}/` } }, catalog)).toBeNull();
  });

  it("does not change the event it was given", () => {
    const event = pageview({ $current_url: `${SITE}/a?token=1` });
    scrubAnalyticsEvent(event);
    expect(event.properties?.$current_url).toBe(`${SITE}/a?token=1`);
  });
});

describe("scrubAnalyticsEvent: search", () => {
  const search = (properties: Record<string, unknown>) =>
    scrubAnalyticsEvent<ScrubbableEvent>({ event: "search", properties: { chip: "all", hasYearOrTypeWords: false, ...properties } })?.properties;

  it("keeps the words of a search that found nothing, trimmed and cut to 100 characters", () => {
    expect(search({ resultCount: 0, query: "  compiler design " })).toEqual({
      resultCount: 0,
      chip: "all",
      hasYearOrTypeWords: false,
      query: "compiler design",
    });
    expect(search({ resultCount: 0, query: "a".repeat(140) })?.query).toBe("a".repeat(100));
  });

  it("removes the words of a search that found something, or whose count is missing", () => {
    expect(search({ resultCount: 3, query: "graphs" })).toEqual({ resultCount: 3, chip: "all", hasYearOrTypeWords: false });
    expect(search({ query: "graphs" })).not.toHaveProperty("query");
    expect(search({ resultCount: "0", query: "graphs" })).not.toHaveProperty("query");
  });

  it("removes words that are not text, and blank ones", () => {
    expect(search({ resultCount: 0, query: { words: "graphs" } })).not.toHaveProperty("query");
    expect(search({ resultCount: 0, query: "   " })).not.toHaveProperty("query");
  });
});

describe("scrubAnalyticsEvent: sign-up funnel", () => {
  it("sends nothing but the event, and no confirmation token from the address", () => {
    const properties = { email: "a@b.c", token: "phc_public", $current_url: `${SITE}/confirm-email?token=secret`, $pathname: "/confirm-email" };
    for (const event of ["sign_up_submitted", "email_confirmed"]) {
      expect(scrubAnalyticsEvent({ event, properties })?.properties).toEqual({
        token: "phc_public",
        $current_url: `${SITE}/confirm-email`,
        $pathname: "/confirm-email",
      });
    }
  });

  it("lets no email or name of a student through with the identify event", () => {
    const result = scrubAnalyticsEvent({ event: "$identify", properties: { distinct_id: "id-1" }, $set: { email: "a@b.c", name: "Ada" } });
    expect(JSON.stringify(result)).not.toMatch(/a@b\.c|Ada/);
    expect(result?.properties?.distinct_id).toBe("id-1");
  });
});

describe("scrubAnalyticsEvent: exam filters", () => {
  it("keeps the filters and nothing else", () => {
    const properties = { semester: 3, course: "DEMO301", academicYear: 2024, session: "final", lecturer: "ada-example", page: 1 };
    expect(scrubAnalyticsEvent({ event: "exam_filters_applied", properties: { ...properties, note: "x" } })?.properties).toEqual(properties);
  });
});
