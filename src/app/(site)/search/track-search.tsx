"use client";

import { useEffect } from "react";
import { trackSearch, type SettledSearch } from "@/lib/analytics/settled";

// Counts the search whose results the page is showing. Draws nothing.
export function TrackSearch({ q, chip, resultCount, hasYearOrTypeWords }: SettledSearch) {
  useEffect(() => {
    trackSearch({ q, chip, resultCount, hasYearOrTypeWords });
  }, [q, chip, resultCount, hasYearOrTypeWords]);
  return null;
}
