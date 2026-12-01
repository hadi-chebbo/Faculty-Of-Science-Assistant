import { scrubUrlParams, SECRET_PARAMS } from "@/lib/monitoring/scrub";
import { EVENT_PROPERTIES } from "./events";
import { isAdminPath, pathOf } from "./paths";
import { unfoundWords } from "./search-words";

// The SDK's `before_send`: a pure function applied to every event before it is sent. It drops
// anything from /admin, removes secrets (`token`, `ticket`) and the words of a search (`q`) from
// every URL the SDK adds, the page title of the search page, search-engine keywords and anything
// personal. Type-light on purpose: it works on the shape of an SDK capture result and imports no
// SDK code, so it can be unit-tested without a browser.

export type ScrubbableEvent = {
  event: string;
  properties?: Record<string, unknown>;
  $set?: Record<string, unknown>;
  $set_once?: Record<string, unknown>;
};

// Query parameters removed from every URL. `q` carries what a student typed in the search box (the
// Privacy page promises those words are never sent) and the words of a Google or Bing search that
// led here.
const STRIPPED_PARAMS = [...SECRET_PARAMS, "q"];

// Properties that hold a URL or a path: `$current_url`, `$referrer`, `$pathname`, `$session_entry_url`,
// `$initial_current_url`, `$prev_pageview_pathname` and the like.
const URL_KEY = /(url|referrer|pathname|href)$/i;
const REFERRER_KEY = /referrer$/i;

// Keyword properties the SDK takes from a search engine's referrer or an ad link.
const KEYWORD_KEY = /(ph_keyword|utm_term)$/i;
// Never let who someone is through, whatever sets it.
const PERSONAL_KEYS = new Set(["email", "$email", "name", "$name", "username", "$username", "user_email", "$user_email"]);

// What the SDK puts in every event's properties to deliver it: the project's public key and the
// visitor's id. An event without them is refused by PostHog.
const SDK_KEYS = new Set(["token", "distinct_id"]);

function cleanSearch(properties: Record<string, unknown>): Record<string, unknown> {
  const { query, ...rest } = properties;
  const words = unfoundWords(rest.resultCount, query);
  return words !== undefined ? { ...rest, query: words } : rest;
}

function originOf(url: unknown): string | null {
  if (typeof url !== "string") return null;
  try {
    return new URL(url).origin;
  } catch {
    return null;
  }
}

function cleanUrl(key: string, value: string, siteOrigin: string | null): string | null {
  if (REFERRER_KEY.test(key)) {
    const origin = originOf(value);
    if (origin && origin !== siteOrigin) {
      // Another site: only its host is needed; its path and query may hold words.
      return origin === "null" ? null : `${origin}/`;
    }
  }
  // An admin page is never given away as where a student came from (referrer, earlier page, session entry).
  if (isAdminPath(pathOf(value))) return null;
  return scrubUrlParams(value, STRIPPED_PARAMS, true);
}

function cleanBag(bag: Record<string, unknown>, siteOrigin: string | null, depth = 0): Record<string, unknown> {
  const out: Record<string, unknown> = {};
  for (const [key, value] of Object.entries(bag)) {
    if (PERSONAL_KEYS.has(key) || KEYWORD_KEY.test(key)) continue;
    if (typeof value === "string" && URL_KEY.test(key)) {
      const cleaned = cleanUrl(key, value, siteOrigin);
      if (cleaned !== null) out[key] = cleaned;
    } else if (value && typeof value === "object" && !Array.isArray(value) && depth < 3) {
      out[key] = cleanBag(value as Record<string, unknown>, siteOrigin, depth + 1);
    } else {
      out[key] = value;
    }
  }
  return out;
}

function eventPaths(event: ScrubbableEvent): string[] {
  const bags = [event.properties, event.$set, event.$set_once];
  const paths: string[] = [];
  for (const bag of bags) {
    if (!bag) continue;
    for (const key of ["$current_url", "$pathname"]) {
      const value = bag[key];
      if (typeof value === "string") paths.push(pathOf(value));
    }
  }
  return paths;
}

// Returns the cleaned event, or null when it must not be sent.
export function scrubAnalyticsEvent<T extends ScrubbableEvent>(
  event: T | null,
  catalog: Record<string, readonly string[]> = EVENT_PROPERTIES,
): T | null {
  if (!event) return null;
  const paths = eventPaths(event);
  if (paths.some(isAdminPath)) return null;

  let properties = event.properties;
  // A custom event keeps only the properties its catalog entry names, and must be in the catalog.
  // The SDK's own events (`$pageview`, `$identify`...) start with "$" and keep their properties.
  if (!event.event.startsWith("$")) {
    const allowed = catalog[event.event];
    if (!allowed) return null;
    const pick = (bag: Record<string, unknown> | undefined) =>
      bag ? Object.fromEntries(Object.entries(bag).filter(([key]) => allowed.includes(key) || key.startsWith("$") || SDK_KEYS.has(key))) : bag;
    properties = pick(properties);
    if (event.event === "search" && properties) properties = cleanSearch(properties);
  }

  const siteOrigin = originOf(properties?.["$current_url"]);
  const next: T = { ...event };
  if (properties) next.properties = cleanBag(properties, siteOrigin);
  if (event.$set) next.$set = cleanBag(event.$set, siteOrigin);
  if (event.$set_once) next.$set_once = cleanBag(event.$set_once, siteOrigin);

  // The search page's title is “words” – Search.
  if (paths.some((path) => path === "/search") && next.properties) {
    delete next.properties["title"];
    delete next.properties["$title"];
  }
  return next;
}
