import { describe, expect, it, vi } from "vitest";
import { watchSession } from "./session-watch";

function setup(hint: boolean) {
  const state = { hint };
  let event = () => {};
  let visible = () => {};
  const forget = vi.fn();
  const callback = vi.fn();
  const remove = watchSession(
    {
      hint: () => state.hint,
      onSessionEvent: (cb) => ((event = cb), () => (event = () => {})),
      onVisible: (cb) => ((visible = cb), () => (visible = () => {})),
      forget,
    },
    callback,
  );
  return { state, forget, callback, remove, fireEvent: () => event(), becomeVisible: () => visible() };
}

describe("watchSession", () => {
  it("calls back on the session event of this tab", () => {
    const t = setup(false);
    t.fireEvent();
    expect(t.callback).toHaveBeenCalledTimes(1);
  });

  it("calls back, forgetting the old answer, when another tab signed in or out meanwhile", () => {
    const t = setup(false);
    t.state.hint = true;
    t.becomeVisible();
    expect(t.forget).toHaveBeenCalledTimes(1);
    expect(t.callback).toHaveBeenCalledTimes(1);
    t.state.hint = false;
    t.becomeVisible();
    expect(t.callback).toHaveBeenCalledTimes(2);
  });

  it("does nothing on coming back to a tab when nothing changed", () => {
    const t = setup(true);
    t.becomeVisible();
    t.becomeVisible();
    expect(t.callback).not.toHaveBeenCalled();
    expect(t.forget).not.toHaveBeenCalled();
  });

  it("does not answer twice for a change the session event already told", () => {
    const t = setup(false);
    t.state.hint = true;
    t.fireEvent();
    t.becomeVisible();
    expect(t.callback).toHaveBeenCalledTimes(1);
  });

  it("stops when removed", () => {
    const t = setup(false);
    t.remove();
    t.state.hint = true;
    t.fireEvent();
    t.becomeVisible();
    expect(t.callback).not.toHaveBeenCalled();
  });
});
