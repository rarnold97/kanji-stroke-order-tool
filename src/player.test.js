import { describe, expect, it } from "vitest";
import { createPlayerState, getPhraseProgress, isAtPhraseEnd, playerReducer } from "./player.js";

const ready = (glyph, count) => ({
  glyph,
  status: "ready",
  data: {
    glyph,
    viewBox: "0 0 109 109",
    strokes: Array.from(
      { length: count },
      (_, index) => ({ path: `M${index},0L1,1`, start: [index, 0] }),
    ),
  },
});

describe("playerReducer", () => {
  it("advances across character boundaries", () => {
    let state = createPlayerState([ready("今", 2), ready("回", 1)]);

    state = playerReducer(state, { type: "next" });
    state = playerReducer(state, { type: "next" });

    expect(state).toMatchObject({ characterIndex: 1, strokeIndex: 0 });
    expect(getPhraseProgress(state)).toEqual({ current: 3, total: 3 });
  });

  it("wraps previous from the first stroke to the phrase end", () => {
    const state = playerReducer(
      createPlayerState([ready("今", 2), ready("回", 1)]),
      { type: "previous" },
    );

    expect(state).toMatchObject({ characterIndex: 1, strokeIndex: 0 });
  });

  it("skips unavailable entries", () => {
    const failed = { glyph: "𠮷", status: "error", error: { code: "not-found" } };
    const state = playerReducer(
      createPlayerState([ready("今", 1), failed, ready("回", 1)]),
      { type: "next" },
    );

    expect(state.characterIndex).toBe(2);
  });

  it("selects a ready character at stroke one and pauses", () => {
    const initial = { ...createPlayerState([ready("今", 2), ready("回", 1)]), playing: true };

    expect(playerReducer(initial, { type: "select", index: 1 })).toMatchObject({
      characterIndex: 1,
      strokeIndex: 0,
      playing: false,
    });
  });

  it("updates loading entries without changing phrase positions", () => {
    const loading = { glyph: "今", status: "loading" };
    let state = createPlayerState([loading, ready("回", 1)]);

    state = playerReducer(state, {
      type: "resolve-entry",
      index: 0,
      result: { source: "local", data: ready("今", 2).data },
    });

    expect(state.entries.map(({ glyph }) => glyph)).toEqual(["今", "回"]);
    expect(getPhraseProgress(state).total).toBe(3);
  });

  it("selects the earliest pending position after an earlier character fails", () => {
    const loading = (glyph) => ({ glyph, status: "loading" });
    let state = createPlayerState([loading("今"), loading("回"), loading("学")]);

    state = playerReducer(state, {
      type: "resolve-entry",
      index: 2,
      result: { source: "local", data: ready("学", 1).data },
    });
    state = playerReducer(state, {
      type: "reject-entry",
      index: 0,
      error: { code: "missing-local" },
    });

    expect(state).toMatchObject({ characterIndex: 1, strokeIndex: 0 });

    state = playerReducer(state, {
      type: "resolve-entry",
      index: 1,
      result: { source: "local", data: ready("回", 1).data },
    });
    expect(state).toMatchObject({ characterIndex: 1, strokeIndex: 0 });
  });

  it("preserves an explicitly selected later character when an earlier one resolves", () => {
    const loading = (glyph) => ({ glyph, status: "loading" });
    let state = createPlayerState([loading("今"), loading("回"), loading("学")]);
    state = playerReducer(state, {
      type: "resolve-entry",
      index: 2,
      result: { source: "local", data: ready("学", 1).data },
    });
    state = playerReducer(state, {
      type: "reject-entry",
      index: 0,
      error: { code: "missing-local" },
    });
    state = playerReducer(state, { type: "select", index: 2 });

    state = playerReducer(state, {
      type: "resolve-entry",
      index: 1,
      result: { source: "local", data: ready("回", 1).data },
    });

    expect(state).toMatchObject({ characterIndex: 2, strokeIndex: 0 });
  });

  it.each(["previous", "next", "play"])(
    "safely ignores %s while the phrase is still loading",
    (type) => {
      const partial = createPlayerState([
        { glyph: "今", status: "loading" },
        ready("回", 1),
      ]);

      expect(() => playerReducer(partial, { type })).not.toThrow();
      expect(playerReducer(partial, { type })).toMatchObject({
        characterIndex: 0,
        strokeIndex: 0,
        playing: false,
      });
    },
  );

  it("reports end and empty progress exactly", () => {
    const state = createPlayerState([ready("今", 1)]);

    expect(isAtPhraseEnd(state)).toBe(true);
    expect(getPhraseProgress(createPlayerState([{ glyph: "今", status: "loading" }]))).toEqual({
      current: 0,
      total: 0,
    });
  });
});
