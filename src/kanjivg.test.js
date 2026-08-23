import { describe, expect, it, vi } from "vitest";
import { createKanjiLoader, KanjiLoadError, REMOTE_BASE } from "./kanjivg.js";

const SVG = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 109 109"><g id="kvg:StrokePaths_x"><path d="M1,2L3,4"/></g></svg>`;
const LOCAL_SVG = SVG.replace("StrokePaths_x", "StrokePaths_04eca");
const REMOTE_SVG = SVG.replace("StrokePaths_x", "StrokePaths_20bb7");
const entry = (glyph, filename) => ({ glyph, filename });

describe("createKanjiLoader", () => {
  it("loads Jōyō characters locally", async () => {
    const fetchImpl = vi.fn().mockResolvedValue(new Response(LOCAL_SVG, { status: 200 }));
    const loader = createKanjiLoader({ joyoSet: new Set(["今"]), fetchImpl });

    const result = await loader.load(entry("今", "04eca.svg"));

    expect(fetchImpl).toHaveBeenCalledWith("./kanji/04eca.svg");
    expect(result.source).toBe("local");
    expect(result.data).toEqual({
      glyph: "今",
      viewBox: "0 0 109 109",
      strokes: [{ path: "M1,2L3,4", start: [1, 2] }],
    });
  });

  it("uses the pinned remote source for non-Jōyō characters", async () => {
    const fetchImpl = vi.fn().mockResolvedValue(new Response(REMOTE_SVG, { status: 200 }));
    const loader = createKanjiLoader({ joyoSet: new Set(), fetchImpl });

    const result = await loader.load(entry("𠮷", "20bb7.svg"));

    expect(fetchImpl).toHaveBeenCalledWith(`${REMOTE_BASE}/20bb7.svg`);
    expect(result.source).toBe("remote");
  });

  it("does not retry a missing local invariant through the network", async () => {
    const fetchImpl = vi.fn().mockResolvedValue(new Response("", { status: 404 }));
    const loader = createKanjiLoader({ joyoSet: new Set(["今"]), fetchImpl });

    await expect(loader.load(entry("今", "04eca.svg"))).rejects.toMatchObject({
      code: "missing-local",
    });
    expect(fetchImpl).toHaveBeenCalledTimes(1);
  });

  it("caches repeated loads by filename", async () => {
    const fetchImpl = vi.fn().mockResolvedValue(new Response(LOCAL_SVG, { status: 200 }));
    const loader = createKanjiLoader({ joyoSet: new Set(["今"]), fetchImpl });

    await Promise.all([
      loader.load(entry("今", "04eca.svg")),
      loader.load(entry("今", "04eca.svg")),
    ]);

    expect(fetchImpl).toHaveBeenCalledTimes(1);
  });

  it("evicts a failed load so a retry can fetch fresh data", async () => {
    const fetchImpl = vi
      .fn()
      .mockResolvedValueOnce(new Response("", { status: 404 }))
      .mockResolvedValueOnce(new Response(LOCAL_SVG, { status: 200 }));
    const loader = createKanjiLoader({ joyoSet: new Set(["今"]), fetchImpl });

    await expect(loader.load(entry("今", "04eca.svg"))).rejects.toMatchObject({
      code: "missing-local",
    });
    await expect(loader.load(entry("今", "04eca.svg"))).resolves.toMatchObject({
      source: "local",
    });

    expect(fetchImpl).toHaveBeenCalledTimes(2);
  });

  it("maps an offline fallback failure", async () => {
    const fetchImpl = vi.fn().mockRejectedValue(new TypeError("Failed to fetch"));
    const loader = createKanjiLoader({
      joyoSet: new Set(),
      fetchImpl,
      online: () => false,
    });

    await expect(loader.load(entry("𠮷", "20bb7.svg"))).rejects.toEqual(
      expect.objectContaining({ code: "offline-fallback" }),
    );
  });

  it("maps a remote response body failure to a typed network error", async () => {
    const loader = createKanjiLoader({
      joyoSet: new Set(),
      fetchImpl: vi.fn().mockResolvedValue({
        ok: true,
        status: 200,
        text: vi.fn().mockRejectedValue(new TypeError("Body read failed")),
      }),
      online: () => true,
    });

    const load = loader.load(entry("𠮷", "20bb7.svg"));

    await expect(load).rejects.toBeInstanceOf(KanjiLoadError);
    await expect(load).rejects.toMatchObject({ code: "network" });
  });

  it.each([
    [new Response("", { status: 404 }), "not-found"],
    [new Response("<svg></svg>", { status: 200 }), "invalid-svg"],
    [new Response("", { status: 500 }), "network"],
  ])("maps a remote failure to %s", async (response, code) => {
    const loader = createKanjiLoader({
      joyoSet: new Set(),
      fetchImpl: vi.fn().mockResolvedValue(response),
      online: () => true,
    });

    await expect(loader.load(entry("𠮷", "20bb7.svg"))).rejects.toEqual(
      expect.objectContaining({ code }),
    );
  });

  it("exposes a typed load error", () => {
    expect(new KanjiLoadError("network", "Request failed")).toMatchObject({
      name: "KanjiLoadError",
      code: "network",
      message: "Request failed",
    });
  });
});
