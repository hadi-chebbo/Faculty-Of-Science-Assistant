import { forgetMe } from "@/lib/auth/client-session";

// Fired on `window` after the browser signs in or out, so the header account control asks again.
export const SESSION_CHANGED_EVENT = "ua:session-changed";

export function announceSessionChange(): void {
  forgetMe(); // the answer found before is stale from now on
  window.dispatchEvent(new Event(SESSION_CHANGED_EVENT));
}
