import { describe, expect, it } from "vitest";
import { createEventQueue, MAX_QUEUED_EVENTS, type QueuedEvent } from "./queue";

const event = (n: number): QueuedEvent => ({ name: `e${n}`, properties: {}, at: n, url: `https://x.test/${n}` });

describe("createEventQueue", () => {
  it("holds events and hands them over once, in order", () => {
    const queue = createEventQueue();
    [1, 2, 3].forEach((n) => queue.push(event(n)));
    expect(queue.take().map((e) => e.name)).toEqual(["e1", "e2", "e3"]);
    expect(queue.take()).toEqual([]);
  });

  it("drops the oldest when it is full", () => {
    const queue = createEventQueue(3);
    [1, 2, 3, 4, 5].forEach((n) => queue.push(event(n)));
    expect(queue.take().map((e) => e.name)).toEqual(["e3", "e4", "e5"]);
  });

  it("is bounded at about 20 by default", () => {
    const queue = createEventQueue();
    for (let n = 1; n <= MAX_QUEUED_EVENTS + 10; n++) queue.push(event(n));
    expect(queue.size()).toBe(MAX_QUEUED_EVENTS);
    expect(queue.take()[0].name).toBe("e11");
  });

  it("gives events to the sink when there is one, and holds them with hold()", () => {
    const queue = createEventQueue();
    const seen: string[] = [];
    queue.setSink((e) => seen.push(e.name));
    queue.push(event(1));
    queue.hold(event(2));
    expect(seen).toEqual(["e1"]);
    expect(queue.take().map((e) => e.name)).toEqual(["e2"]);
  });

  it("clears", () => {
    const queue = createEventQueue();
    queue.push(event(1));
    queue.clear();
    expect(queue.size()).toBe(0);
  });
});
