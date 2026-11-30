// The one typed list of analytics events and the properties each may carry. The product-event
// tickets add their events here; nothing else is ever sent. Properties are ids, types, course
// codes, counts and enums only, never an email, a name, a title or typed text.

// Properties a caller of `track` passes, per event. `$pageview` is recorded by the module itself
// (the SDK's `capture_pageview: "history_change"`), so it takes none.
export type AnalyticsEvents = {
  $pageview: Record<string, never>;
};

export type AnalyticsEventName = keyof AnalyticsEvents;

// Property names each catalogued event may carry. The scrubber keeps these for a custom event and
// removes everything else. Keep this in step with `AnalyticsEvents`.
export const EVENT_PROPERTIES: Record<AnalyticsEventName, readonly string[]> = {
  $pageview: [],
};
