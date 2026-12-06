import { afterEach, describe, expect, it, vi } from "vitest";
import { createAppController } from "./app.js";

const parsed = (glyph, count = 1) => ({
  glyph,
  viewBox: "0 0 109 109",
  strokes: Array.from({ length: count }, () => ({
    path: "M1,1L2,2",
    start: [1, 1],
  })),
});

describe("createAppController", () => {
  afterEach(() => vi.useRealTimers());

  it("loads each unique character once while retaining repeated phrase positions", async () => {
    const loader = {
      load: vi.fn(({ glyph }) => Promise.resolve({ source: "local", data: parsed(glyph) })),
    };
    const controller = createAppController({ loader, onChange: vi.fn() });

    await controller.submit("今今");

    expect(controller.getState().entries.map(({ glyph }) => glyph)).toEqual(["今", "今"]);
    expect(controller.getState().entries.map(({ status }) => status)).toEqual(["ready", "ready"]);
    expect(loader.load).toHaveBeenCalledTimes(1);
  });

  it("plays from the earliest phrase position when later characters resolve first", async () => {
    const resolveByGlyph = new Map();
    const scheduled = [];
    const loader = {
      load: ({ glyph }) => new Promise((resolve) => resolveByGlyph.set(glyph, resolve)),
    };
    const controller = createAppController({
      loader,
      onChange: vi.fn(),
      schedule: (callback) => {
        scheduled.push(callback);
        return callback;
      },
      cancel: vi.fn(),
    });

    const submission = controller.submit("今回");
    resolveByGlyph.get("回")({ source: "local", data: parsed("回", 2) });
    await Promise.resolve();
    await Promise.resolve();

    expect(controller.getState()).toMatchObject({
      characterIndex: 0,
      entries: [{ glyph: "今", status: "loading" }, { glyph: "回", status: "ready" }],
    });

    resolveByGlyph.get("今")({ source: "local", data: parsed("今", 2) });
    await submission;
    controller.togglePlay();

    expect(controller.getState()).toMatchObject({
      characterIndex: 0,
      strokeIndex: 0,
      playing: true,
    });
    scheduled[0]();
    expect(controller.getState()).toMatchObject({ characterIndex: 0, strokeIndex: 1 });
  });

  it("keeps direct playback controls inert until every phrase entry settles", async () => {
    const resolveByGlyph = new Map();
    const schedule = vi.fn();
    const loader = {
      load: ({ glyph }) => new Promise((resolve) => resolveByGlyph.set(glyph, resolve)),
    };
    const controller = createAppController({ loader, onChange: vi.fn(), schedule });
    const submission = controller.submit("今回");
    resolveByGlyph.get("回")({ source: "local", data: parsed("回", 2) });
    await Promise.resolve();
    await Promise.resolve();

    expect(() => controller.previous()).not.toThrow();
    expect(() => controller.next()).not.toThrow();
    expect(() => controller.togglePlay()).not.toThrow();
    expect(controller.getState()).toMatchObject({
      characterIndex: 0,
      strokeIndex: 0,
      playing: false,
    });
    expect(schedule).not.toHaveBeenCalled();

    resolveByGlyph.get("今")({ source: "local", data: parsed("今", 2) });
    await submission;
  });

  it("does not replace a newer phrase with a stale load result", async () => {
    let resolveOld;
    const loader = {
      load: vi.fn(({ glyph }) => glyph === "今"
        ? new Promise((resolve) => { resolveOld = resolve; })
        : Promise.resolve({ source: "local", data: parsed(glyph) })),
    };
    const controller = createAppController({ loader, onChange: vi.fn() });

    const oldSubmit = controller.submit("今");
    await controller.submit("回");
    resolveOld({ source: "local", data: parsed("今") });
    await oldSubmit;

    expect(controller.getState().entries).toMatchObject([{ glyph: "回", status: "ready" }]);
  });

  it("stops resolving duplicate positions after onChange starts a newer generation", async () => {
    let resolveNew;
    let replacementSubmit;
    let controller;
    const loader = {
      load: ({ glyph }) => glyph === "今"
        ? Promise.resolve({ source: "local", data: parsed(glyph) })
        : new Promise((resolve) => { resolveNew = resolve; }),
    };
    const onChange = (state) => {
      if (!replacementSubmit && state.entries[0]?.glyph === "今" && state.entries[0].status === "ready") {
        replacementSubmit = controller.submit("回回");
      }
    };
    controller = createAppController({ loader, onChange });

    await controller.submit("今今");

    expect(controller.getState().entries.map(({ status }) => status)).toEqual(["loading", "loading"]);
    resolveNew({ source: "local", data: parsed("回") });
    await replacementSubmit;
    expect(controller.getState().entries.map(({ data }) => data.glyph)).toEqual(["回", "回"]);
  });

  it("leaves the displayed phrase untouched when the submitted input has no characters", async () => {
    const loader = {
      load: ({ glyph }) => Promise.resolve({ source: "local", data: parsed(glyph) }),
    };
    const controller = createAppController({ loader, onChange: vi.fn() });

    await controller.submit("今");
    await expect(controller.submit("　、")).rejects.toThrow("Enter at least one character");

    expect(controller.getState().entries).toMatchObject([{ glyph: "今", status: "ready" }]);
  });

  it("plays to the phrase end, pauses, and restarts from its first stroke", async () => {
    vi.useFakeTimers();
    const loader = {
      load: ({ glyph }) => Promise.resolve({ source: "local", data: parsed(glyph, 2) }),
    };
    const controller = createAppController({ loader, onChange: vi.fn() });

    await controller.submit("今");
    controller.togglePlay();
    vi.advanceTimersByTime(1250);
    expect(controller.getState()).toMatchObject({ strokeIndex: 1, playing: true });

    vi.advanceTimersByTime(1250);
    expect(controller.getState().playing).toBe(false);

    controller.togglePlay();
    expect(controller.getState()).toMatchObject({ strokeIndex: 0, playing: true });
  });

  it("pauses immediately and cancels the injected timer", async () => {
    const queued = [];
    const schedule = vi.fn((callback) => {
      const token = { callback };
      queued.push(token);
      return token;
    });
    const cancel = vi.fn();
    const loader = {
      load: ({ glyph }) => Promise.resolve({ source: "local", data: parsed(glyph, 2) }),
    };
    const controller = createAppController({ loader, onChange: vi.fn(), schedule, cancel });

    await controller.submit("今");
    controller.togglePlay();
    controller.togglePlay();

    expect(controller.getState().playing).toBe(false);
    expect(schedule).toHaveBeenCalledOnce();
    expect(cancel).toHaveBeenCalledWith(queued[0]);
  });

  it("does not schedule another tick after onChange pauses a playback tick", async () => {
    const scheduled = [];
    const schedule = (callback) => {
      scheduled.push(callback);
      return callback;
    };
    let pauseDuringTick = false;
    let controller;
    const loader = {
      load: ({ glyph }) => Promise.resolve({ source: "local", data: parsed(glyph, 2) }),
    };
    const onChange = (state) => {
      if (pauseDuringTick && state.playing && state.strokeIndex === 1) controller.togglePlay();
    };
    controller = createAppController({ loader, onChange, schedule });

    await controller.submit("今");
    pauseDuringTick = true;
    controller.togglePlay();
    scheduled[0]();

    expect(controller.getState()).toMatchObject({ strokeIndex: 1, playing: false });
    expect(scheduled).toHaveLength(1);
  });

  it("does not schedule a tick after onChange disposes playback during startup", async () => {
    const scheduled = [];
    const schedule = (callback) => {
      scheduled.push(callback);
      return callback;
    };
    let disposeOnPlay = false;
    let controller;
    const loader = {
      load: ({ glyph }) => Promise.resolve({ source: "local", data: parsed(glyph, 2) }),
    };
    const onChange = (state) => {
      if (disposeOnPlay && state.playing) controller.dispose();
    };
    controller = createAppController({ loader, onChange, schedule });

    await controller.submit("今");
    disposeOnPlay = true;
    controller.togglePlay();

    expect(controller.getState().playing).toBe(false);
    expect(scheduled).toHaveLength(0);
  });

  it("cancels playback and ignores late load results after disposal", async () => {
    let resolveLoad;
    const loader = {
      load: () => new Promise((resolve) => { resolveLoad = resolve; }),
    };
    const onChange = vi.fn();
    const controller = createAppController({ loader, onChange });

    const pending = controller.submit("今");
    controller.dispose();
    const callsAfterDispose = onChange.mock.calls.length;
    resolveLoad({ source: "local", data: parsed("今") });
    await pending;

    expect(onChange).toHaveBeenCalledTimes(callsAfterDispose);
  });
});

it('clear prevents late loads from repopulating the player', async () => {
  let resolve;
  const loader = { load: () => new Promise((done) => { resolve = done; }) };
  const controller = createAppController({ loader, onChange: () => {} });
  const loading = controller.submit('今');
  controller.clear();
  resolve({ data: { strokes: [] } });
  await loading;
  expect(controller.getState().entries).toEqual([]);
  expect(controller.getState().playing).toBe(false);
});

it('clears active playback and ignores cancelled ticks and partially loaded entries', async () => {
  const pending = new Map();
  const scheduled = [];
  const cancel = vi.fn();
  const loader = { load: ({ glyph }) => new Promise((resolve) => pending.set(glyph, resolve)) };
  const controller = createAppController({ loader, onChange: vi.fn(), schedule: (callback) => {
    scheduled.push(callback); return callback;
  }, cancel });
  const initial = controller.submit('今');
  pending.get('今')({ source: 'local', data: parsed('今', 2) });
  await initial;
  controller.togglePlay();
  expect(controller.getState().playing).toBe(true);
  expect(scheduled).toHaveLength(1);
  controller.clear();
  expect(cancel).toHaveBeenCalledWith(scheduled[0]);
  scheduled[0]();
  expect(controller.getState()).toMatchObject({ entries: [], playing: false });
  expect(scheduled).toHaveLength(1);

  const partial = controller.submit('今回');
  pending.get('今')({ source: 'local', data: parsed('今', 2) });
  await vi.waitFor(() => expect(controller.getState().entries.map((entry) => entry.status)).toEqual(['ready', 'loading']));
  controller.clear();
  pending.get('回')({ source: 'local', data: parsed('回', 2) });
  await partial;
  expect(controller.getState()).toMatchObject({ entries: [], playing: false });
  expect(scheduled).toHaveLength(1);
});
