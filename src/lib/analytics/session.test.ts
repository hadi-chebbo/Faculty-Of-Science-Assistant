import { describe, expect, it, vi } from "vitest";
import type { Account, Me } from "@/lib/auth/client-session";
import { findVerdict, type SessionDeps } from "./session";

const admin: Account = { id: "admin-id", name: "Admin", role: "admin" };
const student: Account = { id: "student-id", name: "Demo", role: "student" };

function deps(options: { peek?: Me | null; asks?: (Me | Error)[]; renewed?: Account | null | Error; onAdminPage?: boolean }) {
  const asks = [...(options.asks ?? [])];
  const ask = vi.fn(async () => {
    const next = asks.shift();
    if (!next) throw new Error("unexpected ask");
    if (next instanceof Error) throw next;
    return next;
  });
  const renew = vi.fn(async () => {
    if (options.renewed instanceof Error) throw options.renewed;
    return options.renewed ?? null;
  });
  const value: SessionDeps = { peek: () => options.peek ?? null, ask, renew, onAdminPage: () => options.onAdminPage ?? false };
  return { value, ask, renew };
}

describe("findVerdict", () => {
  it("reads the answer the header already found without asking", async () => {
    const d = deps({ peek: { user: student, renewable: false } });
    expect(await findVerdict(d.value)).toEqual({ student: "student-id" });
    expect(d.ask).not.toHaveBeenCalled();
  });

  it("asks once when nobody has", async () => {
    const d = deps({ asks: [{ user: null, renewable: false }] });
    expect(await findVerdict(d.value)).toBe("visitor");
    expect(d.ask).toHaveBeenCalledTimes(1);
  });

  it("an admin is an admin", async () => {
    expect(await findVerdict(deps({ peek: { user: admin, renewable: false } }).value)).toBe("admin");
  });

  it("a failed request is unknown, not a visitor", async () => {
    expect(await findVerdict(deps({ asks: [{ user: null, renewable: false, failed: true }] }).value)).toBe("unknown");
  });

  it("a network error is unknown", async () => {
    expect(await findVerdict(deps({ asks: [new TypeError("Failed to fetch")] }).value)).toBe("unknown");
  });

  it("an expired session (null user, renewable) is NOT yet a visitor: it is renewed and the renewed account decides", async () => {
    const d = deps({ peek: { user: null, renewable: true }, renewed: admin });
    expect(await findVerdict(d.value)).toBe("admin");
    expect(d.renew).toHaveBeenCalledTimes(1);
    const s = deps({ peek: { user: null, renewable: true }, renewed: student });
    expect(await findVerdict(s.value)).toEqual({ student: "student-id" });
  });

  it("on an admin page it never renews (those pages renew by themselves) and holds", async () => {
    const d = deps({ peek: { user: null, renewable: true }, onAdminPage: true });
    expect(await findVerdict(d.value)).toBe("unknown");
    expect(d.renew).not.toHaveBeenCalled();
  });

  it("a renewal the server refused (cookie dropped) is a visitor", async () => {
    const d = deps({ peek: { user: null, renewable: true }, renewed: null, asks: [{ user: null, renewable: false }] });
    expect(await findVerdict(d.value)).toBe("visitor");
  });

  it("a renewal that failed with the refresh cookie still there is unknown", async () => {
    const still = deps({ peek: { user: null, renewable: true }, renewed: null, asks: [{ user: null, renewable: true }] });
    expect(await findVerdict(still.value)).toBe("unknown");
    const failed = deps({ peek: { user: null, renewable: true }, renewed: null, asks: [{ user: null, renewable: false, failed: true }] });
    expect(await findVerdict(failed.value)).toBe("unknown");
  });

  it("an account found by the second look (another tab renewed) counts as that account", async () => {
    const d = deps({ peek: { user: null, renewable: true }, renewed: null, asks: [{ user: admin, renewable: false }] });
    expect(await findVerdict(d.value)).toBe("admin");
  });

  it("a renewal that throws is unknown", async () => {
    const d = deps({ peek: { user: null, renewable: true }, renewed: new Error("offline") });
    expect(await findVerdict(d.value)).toBe("unknown");
  });
});
