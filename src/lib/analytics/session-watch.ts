// Calls back when the browser signs in or out: at once in this tab (the session-changed event), and when
// the person comes back to this tab after signing in or out in another one. That second case is
// noticed through the sign-in hint cookie, so coming back to a tab costs no request unless it changed.
// Without it, a tab opened as a visitor would keep counting after the admin signed in elsewhere.
// (Switching accounts in another tab while signed in leaves the hint as it is; the next page load tells.)

export type SessionWatchEnv = {
  hint: () => boolean;
  // Each returns its remover.
  onSessionEvent: (callback: () => void) => () => void;
  onVisible: (callback: () => void) => () => void;
  // Drops the answer kept from before: it is stale.
  forget: () => void;
};

export function watchSession(env: SessionWatchEnv, callback: () => void): () => void {
  let known = env.hint();
  const removeEvent = env.onSessionEvent(() => {
    known = env.hint();
    callback();
  });
  const removeVisible = env.onVisible(() => {
    const now = env.hint();
    if (now === known) return;
    known = now;
    env.forget();
    callback();
  });
  return () => {
    removeEvent();
    removeVisible();
  };
}
