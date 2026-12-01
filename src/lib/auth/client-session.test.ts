import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { askMe, forgetMe, peekMe } from "./client-session";

// Answers are given by hand, so a request can be left in flight across a sign-in.
const answers: ((me: unknown) => void)[] = [];

beforeEach(() => {
  forgetMe();
  answers.length = 0;
  vi.stubGlobal("fetch", () => new Promise((resolve) => answers.push((me) => resolve({ ok: true, json: async () => me }))));
});
afterEach(() => vi.unstubAllGlobals());

const visitor = { user: null, renewable: false };
const student = { user: { id: "student-id", name: "Demo", role: "student" }, renewable: false };

describe("askMe", () => {
  it("shares one request between callers of the same moment", async () => {
    const both = [askMe(), askMe()];
    expect(answers).toHaveLength(1);
    answers[0](student);
    expect(await Promise.all(both)).toEqual([student, student]);
    expect(peekMe()).toEqual(student);
  });

  it("after a sign-in, asks again instead of sharing a request sent before it", async () => {
    const before = askMe();
    forgetMe(); // what announceSessionChange does
    const after = askMe();
    expect(answers).toHaveLength(2);
    answers[1](student);
    expect(await after).toEqual(student);
    // The old answer, arriving last, is not kept.
    answers[0](visitor);
    expect(await before).toEqual(visitor);
    expect(peekMe()).toEqual(student);
  });
});
