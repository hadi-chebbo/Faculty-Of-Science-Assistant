"use client";

import { useEffect, useRef } from "react";
import { trackExamFilters } from "@/lib/analytics/settled";
import type { ExamParams } from "./params";

// Counts the filters the page settled on, when they change. Draws nothing.
export function TrackExamFilters({ params }: { params: ExamParams }) {
  const { semester, course, year, session, lecturer, page } = params;
  const opened = useRef(false);

  useEffect(() => {
    trackExamFilters({ semester, course, year, session, lecturer, page }, !opened.current);
    opened.current = true;
  }, [semester, course, year, session, lecturer, page]);

  // Leaving the page (it may be kept hidden, not removed) makes the next view an opening again.
  useEffect(
    () => () => {
      opened.current = false;
    },
    [],
  );
  return null;
}
