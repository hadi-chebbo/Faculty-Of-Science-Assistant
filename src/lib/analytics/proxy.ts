// Next.js config for the PostHog reverse proxy, kept here so it can be unit-tested (next.config.ts
// imports it). Events go through our own domain (`/ingest`), so ad blockers drop fewer of them.

// EU cloud: assets (`static`, `array`) and ingestion are different hosts. The specific asset paths
// come first.
export const ingestRewrites = [
  { source: "/ingest/static/:path*", destination: "https://eu-assets.i.posthog.com/static/:path*" },
  { source: "/ingest/array/:path*", destination: "https://eu-assets.i.posthog.com/array/:path*" },
  { source: "/ingest/:path*", destination: "https://eu.i.posthog.com/:path*" },
];

// PostHog's API paths end in a slash ("/e/", "/i/v0/e/") and must not be redirected, so the config
// sets `skipTrailingSlashRedirect: true`. That switch is global; this redirect keeps the old
// behaviour for every other address ("/exams/" goes to "/exams", query kept) and leaves `/ingest`
// alone. Empty segments and backslashes never match: "//evil.com/" must not become a redirect to "//evil.com".
export const trailingSlashRedirects = [{ source: "/:path((?!ingest(?:/|$))[^/\\\\]+(?:/[^/\\\\]+)*)/", destination: "/:path", permanent: true }];
