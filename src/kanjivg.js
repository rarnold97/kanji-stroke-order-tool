import { KanjiSvgParseError, parseKanjiSvg } from "./parse-svg.js";

export const REMOTE_BASE = "https://cdn.jsdelivr.net/gh/KanjiVG/kanjivg@r20250816/kanji";

export class KanjiLoadError extends Error {
  constructor(code, message) {
    super(message);
    this.name = "KanjiLoadError";
    this.code = code;
  }
}

export function createKanjiLoader({
  joyoSet,
  fetchImpl = globalThis.fetch,
  online = () => globalThis.navigator?.onLine !== false,
  localBase = "./kanji",
  remoteBase = REMOTE_BASE,
}) {
  const cache = new Map();

  function load(entry) {
    if (cache.has(entry.filename)) return cache.get(entry.filename);

    const promise = loadUncached(entry).catch((error) => {
      cache.delete(entry.filename);
      throw error;
    });
    cache.set(entry.filename, promise);
    return promise;
  }

  async function loadUncached(entry) {
    const local = joyoSet.has(entry.glyph);
    const url = `${local ? localBase : remoteBase}/${entry.filename}`;
    let response;

    try {
      response = await fetchImpl(url);
    } catch (error) {
      const code = !local && !online() ? "offline-fallback" : "network";
      throw new KanjiLoadError(code, error.message);
    }

    if (!response.ok) {
      const code = local ? "missing-local" : response.status === 404 ? "not-found" : "network";
      throw new KanjiLoadError(code, `Stroke data request failed (${response.status}).`);
    }

    let svgText;
    try {
      svgText = await response.text();
    } catch (error) {
      const code = !local && !online() ? "offline-fallback" : "network";
      throw new KanjiLoadError(code, error.message);
    }

    try {
      return {
        source: local ? "local" : "remote",
        data: parseKanjiSvg(svgText, entry.glyph),
      };
    } catch (error) {
      if (error instanceof KanjiSvgParseError) {
        throw new KanjiLoadError("invalid-svg", error.message);
      }
      throw error;
    }
  }

  return { load };
}
