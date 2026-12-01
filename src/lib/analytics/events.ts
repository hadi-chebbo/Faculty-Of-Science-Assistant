import type { ExamSession } from "@/db/constants";
import type { SearchChip } from "@/services/search/query";

// The one typed list of analytics events and the properties each may carry. The product-event
// tickets add their events here; nothing else is ever sent. Properties are ids, types, course
// codes, counts and enums only, never an email, a name, a title or typed text. The one exception is
// the words of a search that found nothing (`search.query`), which the scrubber enforces.

// Properties a caller of `track` passes, per event. `$pageview` is recorded by the module itself
// (the SDK's `capture_pageview: "history_change"`), so it takes none.
export type AnalyticsEvents = {
  $pageview: Record<string, never>;
  // A settled search. `query` only when nothing was found.
  search: { resultCount: number; chip: SearchChip; hasYearOrTypeWords: boolean; query?: string };
  // The exam filters in effect after a change, as the page settled on them. `semester` is the stored 1 to 8.
  exam_filters_applied: {
    semester?: number;
    course?: string;
    academicYear?: number;
    session?: ExamSession;
    lecturer?: string;
    page: number;
  };
  // The sign-up form was accepted.
  sign_up_submitted: Record<string, never>;
  // A confirmation link worked.
  email_confirmed: Record<string, never>;
};

export type AnalyticsEventName = keyof AnalyticsEvents;

// Property names each catalogued event may carry. The scrubber keeps these for a custom event and
// removes everything else. Keep this in step with `AnalyticsEvents`.
export const EVENT_PROPERTIES: Record<AnalyticsEventName, readonly string[]> = {
  $pageview: [],
  search: ["resultCount", "chip", "hasYearOrTypeWords", "query"],
  exam_filters_applied: ["semester", "course", "academicYear", "session", "lecturer", "page"],
  sign_up_submitted: [],
  email_confirmed: [],
};
