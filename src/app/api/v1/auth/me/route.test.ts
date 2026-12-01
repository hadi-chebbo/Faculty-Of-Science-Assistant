import { NextRequest } from "next/server";
import { afterAll, beforeEach, describe, expect, it, vi } from "vitest";
import { getDb } from "@/db/models";
import { closeDb, truncateAllTables } from "@/db/test-utils";
import type { Viewer } from "@/services/viewer";
import { GET } from "./route";

const session = vi.hoisted(() => ({ viewer: null as unknown }));
vi.mock("@/lib/auth/viewer", () => ({ getViewer: async () => session.viewer as Viewer }));
vi.mock("next/server", async (original) => ({ ...(await original<typeof import("next/server")>()), connection: async () => {} }));

const me = (cookie?: string) => GET(new NextRequest("http://localhost:3210/api/v1/auth/me", { headers: cookie ? { cookie } : {} }));

beforeEach(async () => {
  await truncateAllTables();
  session.viewer = null;
});
afterAll(closeDb);

describe("GET /api/v1/auth/me", () => {
  it("answers a signed-in user with the id, name and role only, never the email or a token", async () => {
    const user = await getDb().User.create({ email: "ann@example.com", name: "Ann", passwordHash: "secret-hash", emailConfirmedAt: new Date() });
    session.viewer = { id: user.id, role: "student" };
    const response = await me();
    const text = await response.text();
    expect(response.headers.get("cache-control")).toBe("no-store");
    expect(JSON.parse(text)).toEqual({ user: { id: user.id, name: "Ann", role: "student" }, renewable: false });
    expect(text).not.toMatch(/@|secret-hash|token/);
  });

  it("answers a visitor with no user", async () => {
    expect(await (await me()).json()).toEqual({ user: null, renewable: false });
  });
});
