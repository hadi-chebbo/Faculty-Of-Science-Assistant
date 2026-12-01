import type { ExamSession } from "@/db/constants";
import { foldQuery } from "@/lib/text-fold";
import { SEARCH_MIN_LENGTH, searchLength, type SearchChip } from "@/services/search/query";
import type { AnalyticsEvents } from "./events";
import { unfoundWords } from "./search-words";
import { track } from "./track";

// Search and exam filters live in the address and the page re-renders for each one, so what is
// counted is what the page settled on. These decide which of those views is a new event.

type Send<E extends keyof AnalyticsEvents> = (event: E, properties: AnalyticsEvents[E]) => void;

export interface SettledSearch {
  q: string;
  chip: SearchChip;
  resultCount: number;
  hasYearOrTypeWords: boolean;
}

// Each query (ignoring case, accents and spacing) and chip is sent once for the life of the page (chips back and forth, Back, "Show all").
export function createSearchTracker(send: Send<"search">) {
  const sent = new Set<string>();
  return ({ q, chip, resultCount, hasYearOrTypeWords }: SettledSearch) => {
    const words = q.trim();
    if (searchLength(words) < SEARCH_MIN_LENGTH) return;
    const key = `${chip}:${foldQuery(words).trim().replace(/\s+/g, " ")}`;
    if (sent.has(key)) return;
    sent.add(key);
    const query = unfoundWords(resultCount, words);
    send("search", { resultCount, chip, hasYearOrTypeWords, ...(query !== undefined && { query }) });
  };
}

// What the exams page settled on (its `ExamParams`).
export interface ExamFilterView {
  semester?: number;
  course?: string;
  year?: number;
  session?: ExamSession;
  lecturer?: string;
  page: number;
}

// A change of filters is sent; another page of the same results is not. `opened`: the page was just
// opened, not changed in place. Opening it without filters, or returning to the same ones, is no event.
export function createExamFilterTracker(send: Send<"exam_filters_applied">) {
  let last: string | undefined;
  return ({ semester, course, year, session, lecturer, page }: ExamFilterView, opened: boolean) => {
    const filters = Object.entries({ semester, course, academicYear: year, session, lecturer }).filter(([, value]) => value !== undefined);
    const key = JSON.stringify(filters);
    const changed = key !== last;
    last = key;
    if (!changed || (opened && filters.length === 0)) return;
    send("exam_filters_applied", { ...Object.fromEntries(filters), page });
  };
}

export const trackSearch = createSearchTracker(track);
export const trackExamFilters = createExamFilterTracker(track);
