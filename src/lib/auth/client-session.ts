// Browser-side session helpers, shared by the header account control and the save controls.
// Public pages are static, so the browser asks who is signed in after the page has loaded.

// The id is for analytics, which knows a student by nothing else.
export type Account = { id: string; name: string | null; role: "student" | "admin" };

// `failed`: the request itself failed (not a signed-out answer), so nobody can tell who is signed in.
// Callers that only show or hide something treat it as signed out.
export type Me = { user: Account | null; renewable: boolean; failed?: true };

// One fresh request to /api/v1/auth/me, never shared.
async function fetchMe(): Promise<Me> {
  const response = await fetch("/api/v1/auth/me", { cache: "no-store" });
  if (!response.ok) return { user: null, renewable: false, failed: true };
  return (await response.json()) as Me;
}

// Callers that ask at the same moment (the header and the progress stores on a page load) share one
// request; once it has answered, the next call asks again. `renew` never uses this: it needs an
// answer sent after the lock was taken (see there).
let askingMe: Promise<Me> | null = null;
// The newest answer of `askMe`, kept until the next sign-in or sign-out, so analytics can read what the
// header account control found without a second request.
let lastMe: Me | null = null;

export function askMe(): Promise<Me> {
  if (!askingMe) {
    const request: Promise<Me> = fetchMe()
      .then((me) => {
        if (askingMe === request) lastMe = me;
        return me;
      })
      .finally(() => {
        if (askingMe === request) askingMe = null;
      });
    askingMe = request;
  }
  return askingMe;
}

export const peekMe = (): Me | null => lastMe;
// After a sign-in or sign-out a request already on its way answers for the old session: nobody new
// shares it, and its answer is not kept.
export function forgetMe(): void {
  lastMe = null;
  askingMe = null;
}

// Renews the session, one caller at a time across every tab of this browser. A refresh token works
// once and a second use signs the whole session out, so tabs that load together must not all
// present the same one: each waits for the lock and first checks whether another already renewed.
// Both checks use a fresh request: a shared one sent before another tab renewed (or before our own
// refresh) would still say "renewable" and make this tab present an already-used token.
export async function renew(): Promise<Account | null> {
  const work = async () => {
    const again = await fetchMe();
    if (again.user || !again.renewable) return again.user;
    const refreshed = await fetch("/api/v1/auth/refresh", { method: "POST" });
    return refreshed.ok ? (await fetchMe()).user : null;
  };
  // Browsers without the Web Locks API renew unguarded.
  return navigator.locks ? navigator.locks.request("ua-session-refresh", work) : work();
}

// Admin pages renew an expired session themselves (through /api/v1/auth/restore, while the account
// control is already on screen), so there the browser must not rotate the same refresh token.
export async function findAccount(mayRefresh: boolean): Promise<Account | null> {
  try {
    const first = await askMe();
    if (first.user || !first.renewable || !mayRefresh) return first.user;
    return await renew();
  } catch {
    return null;
  }
}
