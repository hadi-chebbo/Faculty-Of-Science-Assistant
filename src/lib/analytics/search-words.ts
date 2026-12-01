// The one rule for what a student typed in the search box: the words leave the browser only when the
// search found nothing, trimmed and cut (the Privacy page says so). Used where the event is made and
// again by the scrubber.
const MAX_WORDS_LENGTH = 100;

export function unfoundWords(resultCount: unknown, query: unknown): string | undefined {
  if (resultCount !== 0 || typeof query !== "string") return undefined;
  return Array.from(query.trim()).slice(0, MAX_WORDS_LENGTH).join("").trim() || undefined;
}
