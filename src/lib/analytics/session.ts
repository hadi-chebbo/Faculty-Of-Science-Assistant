import type { Account, Me } from "@/lib/auth/client-session";
import type { Verdict } from "./client";

// Turns what the browser knows about the session into a verdict for the analytics client.
// The one rule: only a clear "nobody is signed in" is a visitor. Anything unclear is "unknown" and
// nothing is sent, because an unclear account might be the admin (an expired access token looks
// just like a visitor's answer, `{ user: null, renewable: true }`).

export type SessionDeps = {
  // The answer the header account control already found (no request), if there is one.
  peek: () => Me | null;
  // One request to /api/v1/auth/me; concurrent callers share it.
  ask: () => Promise<Me>;
  // Renews an expired session through the shared lock (the header does the same; whoever is second
  // finds it renewed and never presents the refresh token again).
  renew: () => Promise<Account | null>;
  onAdminPage: () => boolean;
};

const roleVerdict = (account: Account): Verdict => (account.role === "admin" ? "admin" : { student: account.id });

export async function findVerdict(deps: SessionDeps): Promise<Verdict> {
  try {
    const me = deps.peek() ?? (await deps.ask());
    if (me.failed) return "unknown";
    if (me.user) return roleVerdict(me.user);
    if (!me.renewable) return "visitor";

    // An expired access token with a refresh cookie behind it. Admin pages renew their session
    // themselves, and the same refresh token must never be presented twice: wait for a new answer.
    if (deps.onAdminPage()) return "unknown";
    const renewed = await deps.renew();
    if (renewed) return roleVerdict(renewed);
    // The renewal failed: signed out for good if the server dropped the refresh cookie, unknown if
    // it is still there (a server error).
    const again = await deps.ask();
    if (again.failed) return "unknown";
    if (again.user) return roleVerdict(again.user);
    return again.renewable ? "unknown" : "visitor";
  } catch {
    return "unknown";
  }
}
