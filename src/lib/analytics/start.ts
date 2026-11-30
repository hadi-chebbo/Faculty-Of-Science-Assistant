import { browserEventQueue } from "./queue";
import { browserRecorderEnv, startPageViewRecording } from "./recorder";

// Starts analytics for this page: records page views from now on, and loads the rest (the client,
// the SDK) once the page and its scripts have loaded and the browser is idle. It is imported
// dynamically by `instrumentation-client`, only when a PostHog key is set, so without a key none
// of it reaches a bundle. Nothing here may throw.
export function startAnalyticsWhenIdle(key: string): void {
  let stopRecording: (() => void) | undefined;
  try {
    stopRecording = startPageViewRecording(browserRecorderEnv(browserEventQueue()));
  } catch {
    // Analytics must never break the page.
  }

  const loadClient = async () => {
    try {
      const { startAnalytics } = await import("./load");
      // Once the SDK counts page views itself, the early recorder stops.
      startAnalytics(key, () => stopRecording?.());
    } catch {
      // Blocked chunk or offline: give up quietly.
    }
  };
  const whenIdle = () => {
    if ("requestIdleCallback" in window) window.requestIdleCallback(() => void loadClient(), { timeout: 4000 });
    else setTimeout(() => void loadClient(), 2000);
  };
  if (document.readyState === "complete") whenIdle();
  else window.addEventListener("load", whenIdle, { once: true });
}
