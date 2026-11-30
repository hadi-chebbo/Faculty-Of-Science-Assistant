// Holds analytics events until the SDK is ready and the session is known. Bounded: when full the
// oldest is dropped. Kept on `globalThis` so the first-load code (`track`, the page-view
// recorder) and the lazily loaded client share one queue whichever chunk they were bundled into.

export const MAX_QUEUED_EVENTS = 20;

export type QueuedEvent = {
  name: string;
  properties: Record<string, unknown>;
  // When it happened (ms since the epoch), kept so a late send carries the real time.
  at: number;
  // The page it happened on and, for a page view, where the visitor came from. Late sends keep them.
  url: string;
  referrer?: string;
};

export type EventQueue = {
  // Gives the event to the sink when there is one, else holds it.
  push(event: QueuedEvent): void;
  // Holds the event whatever the sink (the client uses it while the session answer is pending).
  hold(event: QueuedEvent): void;
  // Takes everything held, oldest first.
  take(): QueuedEvent[];
  clear(): void;
  setSink(sink: ((event: QueuedEvent) => void) | null): void;
  size(): number;
};

export function createEventQueue(max: number = MAX_QUEUED_EVENTS): EventQueue {
  const waiting: QueuedEvent[] = [];
  let sink: ((event: QueuedEvent) => void) | null = null;
  const hold = (event: QueuedEvent) => {
    waiting.push(event);
    if (waiting.length > max) waiting.splice(0, waiting.length - max);
  };
  return {
    push(event) {
      if (sink) sink(event);
      else hold(event);
    },
    hold,
    take: () => waiting.splice(0),
    clear: () => void waiting.splice(0),
    setSink(next) {
      sink = next;
    },
    size: () => waiting.length,
  };
}

const KEY = "__universityAssistantAnalyticsQueue";

export function browserEventQueue(): EventQueue {
  const holder = globalThis as unknown as Record<string, EventQueue | undefined>;
  return (holder[KEY] ??= createEventQueue());
}
