import { createRequire } from "node:module";
import { describe, expect, it } from "vitest";
import { ingestRewrites, trailingSlashRedirects } from "./proxy";

// The matcher Next.js itself uses for `source` patterns.
const { match } = createRequire(import.meta.url)("next/dist/compiled/path-to-regexp") as {
  match: (pattern: string, options?: object) => (path: string) => false | { params: Record<string, string> };
};

describe("trailing-slash redirect (skipTrailingSlashRedirect is on, so this keeps site addresses as before)", () => {
  const matches = match(trailingSlashRedirects[0].source, { decode: decodeURIComponent });

  it("redirects site addresses that end in a slash", () => {
    for (const path of ["/exams/", "/years/1/", "/courses/DEMO301/chapters/2/", "/api/health/", "/ingestion/", "/a/b/c/"]) {
      expect(matches(path), path).toBeTruthy();
    }
    const found = matches("/courses/DEMO301/");
    expect(found && found.params.path).toBe("courses/DEMO301");
    expect(trailingSlashRedirects[0].destination).toBe("/:path");
    expect(trailingSlashRedirects[0].permanent).toBe(true);
  });

  it("leaves the analytics proxy alone: its API paths end in a slash", () => {
    for (const path of ["/ingest/", "/ingest/e/", "/ingest/i/v0/e/", "/ingest/static/array.js/", "/ingest/array/phc_x/config/"]) {
      expect(matches(path), path).toBe(false);
    }
  });

  it("never redirects to another site: an address with an empty segment does not match", () => {
    for (const path of ["//evil.com/", "///evil.com/", "//evil.com/a/", "/a//b/", "/\\evil.com/"]) {
      expect(matches(path), path).toBe(false);
    }
  });

  it("does nothing for addresses without a trailing slash", () => {
    for (const path of ["/", "/exams", "/ingest/e"]) expect(matches(path), path).toBe(false);
  });
});

describe("ingest rewrites", () => {
  it("send assets to the EU assets host and everything else under /ingest to the EU ingest host, assets first", () => {
    expect(ingestRewrites.map((r) => [r.source, new URL(r.destination).host])).toEqual([
      ["/ingest/static/:path*", "eu-assets.i.posthog.com"],
      ["/ingest/array/:path*", "eu-assets.i.posthog.com"],
      ["/ingest/:path*", "eu.i.posthog.com"],
    ]);
  });

  it("only match /ingest, never the Sentry tunnel or a site page", () => {
    for (const rewrite of ingestRewrites) {
      const matches = match(rewrite.source);
      expect(matches("/monitoring")).toBe(false);
      expect(matches("/exams")).toBe(false);
      expect(matches("/ingestion/e")).toBe(false);
    }
    const general = match(ingestRewrites[2].source);
    expect(general("/ingest/e/")).toBeTruthy();
    expect(general("/ingest/i/v0/e/")).toBeTruthy();
  });
});
