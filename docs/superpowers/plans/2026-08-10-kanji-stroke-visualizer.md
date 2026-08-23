# Kanji Phrase Stroke Visualizer Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Build a Vite application that visualizes stroke order for an entered Japanese phrase, guarantees offline data for all 2,136 Jōyō kanji, and falls back to pinned KanjiVG data online.

**Architecture:** Plain JavaScript modules separate Unicode text handling, KanjiVG loading, safe SVG parsing, pure playback state, asynchronous phrase orchestration, and DOM rendering. The browser checks a local Jōyō manifest first and uses the version-pinned KanjiVG CDN only for other characters. Tests drive each boundary before the interface is assembled.

**Tech Stack:** Node.js 20.19+, Vite 8.2.1, Vitest 4.1.10, jsdom 30.0.1, fflate 0.8.2, joyo-kanji 0.2.1, Vanilla JavaScript, CSS, SVG.

## Global Constraints

- Run the project with `npm install` followed by `npm run dev`.
- Bundle exactly 2,136 unique Jōyō kanji SVG files for offline use.
- Pin local and remote KanjiVG data to release `r20250816`.
- Use fallback URL `https://cdn.jsdelivr.net/gh/KanjiVG/kanjivg@r20250816/kanji/<filename>`.
- Use Unicode NFC and iterate by code point, never by UTF-16 code unit.
- Treat whitespace, common punctuation, and standalone variation selectors as separators.
- Keep unavailable characters visible and disabled; skip them during playback.
- Never insert source SVG markup directly into the application DOM.
- Respect `prefers-reduced-motion`, keyboard navigation, and widths down to 320 pixels.
- Include visible KanjiVG attribution and the CC BY-SA 3.0 license.
- Do not add handwriting grading, dictionaries, accounts, analytics, a backend, or a service worker.

---

## Planned File Structure

```text
kanji-stroke-visualizer/
├── LICENSES/
│   └── KanjiVG-CC-BY-SA-3.0.txt
├── docs/superpowers/
│   ├── plans/2026-08-10-kanji-stroke-visualizer.md
│   └── specs/2026-08-10-kanji-stroke-visualizer-design.md
├── public/
│   ├── joyo.json
│   └── kanji/*.svg
├── scripts/
│   ├── validate-kanji.mjs
│   └── vendor-kanji.mjs
├── src/
│   ├── app.js
│   ├── app.test.js
│   ├── kanjivg.js
│   ├── kanjivg.test.js
│   ├── main.js
│   ├── parse-svg.js
│   ├── parse-svg.test.js
│   ├── player.js
│   ├── player.test.js
│   ├── styles.css
│   ├── text.js
│   ├── text.test.js
│   ├── ui.js
│   └── ui.test.js
├── index.html
├── package-lock.json
├── package.json
├── README.md
└── vite.config.js
```

---

### Task 1: Project Scaffold and Unicode Phrase Parsing

**Files:**
- Create: `package.json`
- Create: `vite.config.js`
- Create: `index.html`
- Create: `src/text.js`
- Test: `src/text.test.js`

**Interfaces:**
- Produces: `isSeparator(character: string): boolean`
- Produces: `toCodePointFilename(character: string): string`
- Produces: `segmentPhrase(input: string): Array<{ glyph: string, codePoint: number, filename: string }>`
- Consumes: no project interfaces.

- [ ] **Step 1: Create the package manifest and minimal test configuration**

```json
{
  "name": "kanji-stroke-visualizer",
  "version": "1.0.0",
  "private": true,
  "type": "module",
  "engines": { "node": ">=20.19.0" },
  "scripts": {
    "dev": "vite",
    "build": "vite build",
    "test": "vitest run",
    "test:watch": "vitest",
    "vendor:kanji": "node scripts/vendor-kanji.mjs",
    "validate:kanji": "node scripts/validate-kanji.mjs"
  },
  "devDependencies": {
    "fflate": "0.8.2",
    "joyo-kanji": "0.2.1",
    "jsdom": "30.0.1",
    "vite": "8.2.1",
    "vitest": "4.1.10"
  }
}
```

Create `vite.config.js`:

```js
import { defineConfig } from "vite";

export default defineConfig({
  test: {
    environment: "jsdom",
    restoreMocks: true,
  },
});
```

Run: `npm install`

Expected: dependencies install and `package-lock.json` is created.

- [ ] **Step 2: Write failing Unicode parsing tests**

```js
import { describe, expect, it } from "vitest";
import { isSeparator, segmentPhrase, toCodePointFilename } from "./text.js";

describe("toCodePointFilename", () => {
  it("pads BMP code points to five hexadecimal digits", () => {
    expect(toCodePointFilename("今")).toBe("04eca.svg");
  });

  it("preserves supplementary-plane code points", () => {
    expect(toCodePointFilename("𠮟")).toBe("20b9f.svg");
  });
});

describe("segmentPhrase", () => {
  it("normalizes NFC and removes separators", () => {
    expect(segmentPhrase("今回、 学ぶ").map(({ glyph }) => glyph)).toEqual([
      "今", "回", "学", "ぶ",
    ]);
  });

  it("drops a variation selector without splitting its base ideograph", () => {
    expect(segmentPhrase("葛\u{E0100}").map(({ glyph }) => glyph)).toEqual(["葛"]);
  });

  it("returns no entries for separator-only text", () => {
    expect(segmentPhrase("　、。 ")).toEqual([]);
  });
});

describe("isSeparator", () => {
  it.each([" ", "　", "、", "。", "！", "\uFE0F", "\u{E0100}"])(
    "recognizes %s",
    (character) => expect(isSeparator(character)).toBe(true),
  );
});
```

- [ ] **Step 3: Run the tests and verify the expected failure**

Run: `npm test -- src/text.test.js`

Expected: FAIL because `src/text.js` does not exist.

- [ ] **Step 4: Implement the Unicode parsing helpers**

```js
const VARIATION_SELECTOR = /[\uFE00-\uFE0F\u{E0100}-\u{E01EF}]/u;
const SEPARATOR = /[\s\p{P}\p{Z}]/u;

export function isSeparator(character) {
  return VARIATION_SELECTOR.test(character) || SEPARATOR.test(character);
}

export function toCodePointFilename(character) {
  const codePoint = character.codePointAt(0);
  if (codePoint === undefined) throw new TypeError("A character is required.");
  return `${codePoint.toString(16).padStart(5, "0")}.svg`;
}

export function segmentPhrase(input) {
  return Array.from(String(input).normalize("NFC"))
    .filter((glyph) => !isSeparator(glyph))
    .map((glyph) => ({
      glyph,
      codePoint: glyph.codePointAt(0),
      filename: toCodePointFilename(glyph),
    }));
}
```

- [ ] **Step 5: Add a minimal HTML entry point**

Create `index.html` with `<main id="app"></main>`, a module script for `/src/main.js`, a Japanese-language document title, and no inline application logic. Create a temporary `src/main.js` that sets `#app` text to `Kanji Stroke Visualizer`; later tasks replace it.

- [ ] **Step 6: Run tests and commit**

Run: `npm test -- src/text.test.js`

Expected: PASS, 12 tests.

```bash
git add package.json package-lock.json vite.config.js index.html src/main.js src/text.js src/text.test.js
git commit -m "feat: scaffold app and parse Unicode phrases"
```

---

### Task 2: Safe KanjiVG SVG Parsing

**Files:**
- Create: `src/parse-svg.js`
- Test: `src/parse-svg.test.js`

**Interfaces:**
- Consumes: `glyph: string`, raw `svgText: string`.
- Produces: `parseKanjiSvg(svgText: string, glyph: string): { glyph: string, viewBox: string, strokes: Array<{ path: string, start: [number, number] }> }`
- Produces: `KanjiSvgParseError` for missing or invalid stroke geometry.

- [ ] **Step 1: Write failing parser tests with a representative fixture**

```js
import { describe, expect, it } from "vitest";
import { KanjiSvgParseError, parseKanjiSvg } from "./parse-svg.js";

const SVG = `
<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 109 109">
  <g id="kvg:StrokePaths_04eca">
    <path id="kvg:04eca-s1" d="M49.42,14.25c0.1,1.11,1,2,2,3"/>
    <path id="kvg:04eca-s2" d="M50.66 18.99L97 58"/>
  </g>
  <g id="kvg:StrokeNumbers_04eca"><text>1</text></g>
  <script>window.evil = true</script>
</svg>`;

describe("parseKanjiSvg", () => {
  it("returns ordered paths and initial move-to coordinates", () => {
    expect(parseKanjiSvg(SVG, "今")).toEqual({
      glyph: "今",
      viewBox: "0 0 109 109",
      strokes: [
        { path: "M49.42,14.25c0.1,1.11,1,2,2,3", start: [49.42, 14.25] },
        { path: "M50.66 18.99L97 58", start: [50.66, 18.99] },
      ],
    });
  });

  it("rejects SVG without stroke paths", () => {
    expect(() => parseKanjiSvg("<svg></svg>", "今")).toThrow(KanjiSvgParseError);
  });

  it("rejects a path without an initial move command", () => {
    const invalid = `<svg><g id="kvg:StrokePaths_x"><path d="L1 2"/></g></svg>`;
    expect(() => parseKanjiSvg(invalid, "今")).toThrow("Invalid stroke path");
  });
});
```

- [ ] **Step 2: Run the parser tests and verify failure**

Run: `npm test -- src/parse-svg.test.js`

Expected: FAIL because `src/parse-svg.js` does not exist.

- [ ] **Step 3: Implement safe extraction without injecting source markup**

```js
export class KanjiSvgParseError extends Error {
  constructor(message) {
    super(message);
    this.name = "KanjiSvgParseError";
  }
}

function initialMove(path) {
  const match = path.match(/^\s*[Mm]\s*(-?\d*\.?\d+(?:e[-+]?\d+)?)\s*[, ]\s*(-?\d*\.?\d+(?:e[-+]?\d+)?)/i);
  if (!match) throw new KanjiSvgParseError("Invalid stroke path.");
  return [Number(match[1]), Number(match[2])];
}

export function parseKanjiSvg(svgText, glyph) {
  const document = new DOMParser().parseFromString(svgText, "image/svg+xml");
  if (document.querySelector("parsererror")) {
    throw new KanjiSvgParseError("Invalid SVG document.");
  }

  const svg = document.documentElement;
  const group = document.querySelector('[id^="kvg:StrokePaths_"]');
  const paths = group ? Array.from(group.querySelectorAll("path[d]")) : [];
  if (!paths.length) throw new KanjiSvgParseError("No stroke paths found.");

  return {
    glyph,
    viewBox: svg.getAttribute("viewBox") || "0 0 109 109",
    strokes: paths.map((element) => {
      const path = element.getAttribute("d");
      return { path, start: initialMove(path) };
    }),
  };
}
```

- [ ] **Step 4: Run tests and commit**

Run: `npm test -- src/parse-svg.test.js`

Expected: PASS, 3 tests.

```bash
git add src/parse-svg.js src/parse-svg.test.js
git commit -m "feat: parse KanjiVG stroke geometry safely"
```

---

### Task 3: Local-First KanjiVG Loader

**Files:**
- Create: `src/kanjivg.js`
- Test: `src/kanjivg.test.js`

**Interfaces:**
- Consumes: `segmentPhrase()` entry fields `glyph` and `filename`.
- Consumes: `parseKanjiSvg(svgText, glyph)` from Task 2.
- Produces: `createKanjiLoader(options): { load(entry): Promise<{ source: "local" | "remote", data: ParsedKanji }> }`
- Produces: `KanjiLoadError` with code `missing-local`, `offline-fallback`, `not-found`, `network`, or `invalid-svg`.

- [ ] **Step 1: Write failing loader tests**

```js
import { describe, expect, it, vi } from "vitest";
import { createKanjiLoader, KanjiLoadError, REMOTE_BASE } from "./kanjivg.js";

const SVG = `<svg viewBox="0 0 109 109"><g id="kvg:StrokePaths_x"><path d="M1,2L3,4"/></g></svg>`;
const entry = (glyph, filename) => ({ glyph, filename });

describe("createKanjiLoader", () => {
  it("loads Jōyō characters locally", async () => {
    const fetchImpl = vi.fn().mockResolvedValue(new Response(SVG, { status: 200 }));
    const loader = createKanjiLoader({ joyoSet: new Set(["今"]), fetchImpl });
    const result = await loader.load(entry("今", "04eca.svg"));
    expect(fetchImpl).toHaveBeenCalledWith("/kanji/04eca.svg");
    expect(result.source).toBe("local");
  });

  it("uses the pinned remote source for non-Jōyō characters", async () => {
    const fetchImpl = vi.fn().mockResolvedValue(new Response(SVG, { status: 200 }));
    const loader = createKanjiLoader({ joyoSet: new Set(), fetchImpl });
    await loader.load(entry("𠮷", "20bb7.svg"));
    expect(fetchImpl).toHaveBeenCalledWith(`${REMOTE_BASE}/20bb7.svg`);
  });

  it("does not retry a missing local invariant through the network", async () => {
    const fetchImpl = vi.fn().mockResolvedValue(new Response("", { status: 404 }));
    const loader = createKanjiLoader({ joyoSet: new Set(["今"]), fetchImpl });
    await expect(loader.load(entry("今", "04eca.svg"))).rejects.toMatchObject({ code: "missing-local" });
    expect(fetchImpl).toHaveBeenCalledTimes(1);
  });

  it("caches repeated loads by filename", async () => {
    const fetchImpl = vi.fn().mockResolvedValue(new Response(SVG, { status: 200 }));
    const loader = createKanjiLoader({ joyoSet: new Set(["今"]), fetchImpl });
    await Promise.all([loader.load(entry("今", "04eca.svg")), loader.load(entry("今", "04eca.svg"))]);
    expect(fetchImpl).toHaveBeenCalledTimes(1);
  });

  it("maps an offline fallback failure", async () => {
    const fetchImpl = vi.fn().mockRejectedValue(new TypeError("Failed to fetch"));
    const loader = createKanjiLoader({ joyoSet: new Set(), fetchImpl, online: () => false });
    await expect(loader.load(entry("𠮷", "20bb7.svg"))).rejects.toEqual(
      expect.objectContaining({ code: "offline-fallback" }),
    );
  });
});
```

- [ ] **Step 2: Run tests and verify failure**

Run: `npm test -- src/kanjivg.test.js`

Expected: FAIL because the loader module does not exist.

- [ ] **Step 3: Implement the loader and typed error mapping**

```js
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
  localBase = "/kanji",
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
    try {
      return { source: local ? "local" : "remote", data: parseKanjiSvg(await response.text(), entry.glyph) };
    } catch (error) {
      if (error instanceof KanjiSvgParseError) throw new KanjiLoadError("invalid-svg", error.message);
      throw error;
    }
  }

  return { load };
}
```

- [ ] **Step 4: Add assertions for 404, invalid SVG, and non-offline network errors**

```js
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
```

Keep these assertions on typed codes; the UI-copy mapping is tested separately in Task 6.

- [ ] **Step 5: Run tests and commit**

Run: `npm test -- src/kanjivg.test.js src/parse-svg.test.js`

Expected: PASS.

```bash
git add src/kanjivg.js src/kanjivg.test.js
git commit -m "feat: load local and remote KanjiVG data"
```

---

### Task 4: Pure Phrase Playback State

**Files:**
- Create: `src/player.js`
- Test: `src/player.test.js`

**Interfaces:**
- Consumes entries shaped as `{ glyph, status: "loading" | "ready" | "error", data?: ParsedKanji, error?: KanjiLoadError, source?: "local" | "remote" }`.
- Produces: `createPlayerState(entries): PlayerState`.
- Produces: `playerReducer(state, action): PlayerState`.
- Produces: `getPhraseProgress(state): { current: number, total: number }`.
- Actions: `replace-entries`, `resolve-entry`, `reject-entry`, `select`, `next`, `previous`, `play`, `pause`, and `restart`.

- [ ] **Step 1: Write failing reducer tests**

```js
import { describe, expect, it } from "vitest";
import { createPlayerState, getPhraseProgress, isAtPhraseEnd, playerReducer } from "./player.js";

const ready = (glyph, count) => ({
  glyph,
  status: "ready",
  data: { glyph, viewBox: "0 0 109 109", strokes: Array.from({ length: count }, (_, i) => ({ path: `M${i},0L1,1`, start: [i, 0] })) },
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
    const state = playerReducer(createPlayerState([ready("今", 2), ready("回", 1)]), { type: "previous" });
    expect(state).toMatchObject({ characterIndex: 1, strokeIndex: 0 });
  });

  it("skips unavailable entries", () => {
    const failed = { glyph: "𠮷", status: "error", error: { code: "not-found" } };
    const state = playerReducer(createPlayerState([ready("今", 1), failed, ready("回", 1)]), { type: "next" });
    expect(state.characterIndex).toBe(2);
  });

  it("selects a ready character at stroke one and pauses", () => {
    const initial = { ...createPlayerState([ready("今", 2), ready("回", 1)]), playing: true };
    expect(playerReducer(initial, { type: "select", index: 1 })).toMatchObject({
      characterIndex: 1, strokeIndex: 0, playing: false,
    });
  });
});
```

- [ ] **Step 2: Run the reducer tests and verify failure**

Run: `npm test -- src/player.test.js`

Expected: FAIL because `src/player.js` does not exist.

- [ ] **Step 3: Implement immutable reducer helpers**

```js
const readyIndices = (entries) => entries
  .map((entry, index) => entry.status === "ready" && entry.data.strokes.length ? index : -1)
  .filter((index) => index >= 0);

export function createPlayerState(entries) {
  return {
    entries,
    characterIndex: readyIndices(entries)[0] ?? 0,
    strokeIndex: 0,
    playing: false,
  };
}

function replaceEntry(state, index, entry) {
  const entries = state.entries.map((current, currentIndex) => currentIndex === index ? entry : current);
  const currentReady = entries[state.characterIndex]?.status === "ready";
  return {
    ...state,
    entries,
    characterIndex: currentReady ? state.characterIndex : readyIndices(entries)[0] ?? 0,
    strokeIndex: currentReady ? state.strokeIndex : 0,
  };
}

export function playerReducer(state, action) {
  if (action.type === "replace-entries") return createPlayerState(action.entries);
  if (action.type === "resolve-entry") {
    return replaceEntry(state, action.index, { ...state.entries[action.index], status: "ready", ...action.result });
  }
  if (action.type === "reject-entry") {
    return replaceEntry(state, action.index, { ...state.entries[action.index], status: "error", error: action.error });
  }

  const indices = readyIndices(state.entries);
  if (!indices.length) return { ...state, playing: false };

  if (action.type === "select") {
    if (!indices.includes(action.index)) return state;
    return { ...state, characterIndex: action.index, strokeIndex: 0, playing: false };
  }
  if (action.type === "play") return { ...state, playing: true };
  if (action.type === "pause") return { ...state, playing: false };
  if (action.type === "restart") {
    return { ...state, characterIndex: indices[0], strokeIndex: 0, playing: false };
  }

  const position = Math.max(0, indices.indexOf(state.characterIndex));
  const count = state.entries[state.characterIndex].data.strokes.length;
  if (action.type === "next") {
    if (state.strokeIndex < count - 1) return { ...state, strokeIndex: state.strokeIndex + 1 };
    return { ...state, characterIndex: indices[(position + 1) % indices.length], strokeIndex: 0 };
  }
  if (action.type === "previous") {
    if (state.strokeIndex > 0) return { ...state, strokeIndex: state.strokeIndex - 1 };
    const characterIndex = indices[(position - 1 + indices.length) % indices.length];
    return { ...state, characterIndex, strokeIndex: state.entries[characterIndex].data.strokes.length - 1 };
  }
  return state;
}
```

- [ ] **Step 4: Add tests for loading resolution, phrase totals, end detection, and zero-ready entries**

Implement and test these exact selectors:

```js
export function getPhraseProgress(state) {
  const ready = readyIndices(state.entries);
  const total = ready.reduce((sum, index) => sum + state.entries[index].data.strokes.length, 0);
  if (!ready.includes(state.characterIndex)) return { current: 0, total };
  const current = ready
    .filter((index) => index < state.characterIndex)
    .reduce((sum, index) => sum + state.entries[index].data.strokes.length, 0)
    + state.strokeIndex + 1;
  return { current, total };
}

export function isAtPhraseEnd(state) {
  const ready = readyIndices(state.entries);
  const last = ready.at(-1);
  return last !== undefined
    && state.characterIndex === last
    && state.strokeIndex === state.entries[last].data.strokes.length - 1;
}
```

```js
it("updates loading entries without changing phrase positions", () => {
  const loading = { glyph: "今", status: "loading" };
  let state = createPlayerState([loading, ready("回", 1)]);
  state = playerReducer(state, { type: "resolve-entry", index: 0, result: { source: "local", data: ready("今", 2).data } });
  expect(state.entries.map(({ glyph }) => glyph)).toEqual(["今", "回"]);
  expect(getPhraseProgress(state).total).toBe(3);
});

it("reports end and empty progress exactly", () => {
  const state = createPlayerState([ready("今", 1)]);
  expect(isAtPhraseEnd(state)).toBe(true);
  expect(getPhraseProgress(createPlayerState([{ glyph: "今", status: "loading" }]))).toEqual({ current: 0, total: 0 });
});
```

- [ ] **Step 5: Run tests and commit**

Run: `npm test -- src/player.test.js`

Expected: PASS.

```bash
git add src/player.js src/player.test.js
git commit -m "feat: add phrase playback state machine"
```

---

### Task 5: Asynchronous Application Controller

**Files:**
- Create: `src/app.js`
- Test: `src/app.test.js`

**Interfaces:**
- Consumes: `segmentPhrase(input)` from Task 1.
- Consumes: `loader.load(entry)` from Task 3.
- Consumes: player functions from Task 4.
- Produces: `createAppController({ loader, onChange, schedule, cancel, intervalMs }): AppController`.
- `AppController` methods: `submit(text)`, `select(index)`, `previous()`, `next()`, `togglePlay()`, `getState()`, `dispose()`.

- [ ] **Step 1: Write failing controller integration tests**

```js
import { describe, expect, it, vi } from "vitest";
import { createAppController } from "./app.js";

const parsed = (glyph, count = 1) => ({ glyph, viewBox: "0 0 109 109", strokes: Array.from({ length: count }, () => ({ path: "M1,1L2,2", start: [1, 1] })) });

describe("createAppController", () => {
  it("loads unique characters once but keeps repeated phrase positions", async () => {
    const loader = { load: vi.fn(({ glyph }) => Promise.resolve({ source: "local", data: parsed(glyph) })) };
    const controller = createAppController({ loader, onChange: vi.fn() });
    await controller.submit("今今");
    expect(controller.getState().entries.map(({ glyph }) => glyph)).toEqual(["今", "今"]);
    expect(loader.load).toHaveBeenCalledTimes(1);
  });

  it("ignores results from a stale phrase generation", async () => {
    let resolveOld;
    const loader = { load: vi.fn(({ glyph }) => glyph === "今"
      ? new Promise((resolve) => { resolveOld = resolve; })
      : Promise.resolve({ source: "local", data: parsed(glyph) })) };
    const controller = createAppController({ loader, onChange: vi.fn() });
    const oldSubmit = controller.submit("今");
    await controller.submit("回");
    resolveOld({ source: "local", data: parsed("今") });
    await oldSubmit;
    expect(controller.getState().entries[0].glyph).toBe("回");
  });

  it("keeps the previous phrase after empty input", async () => {
    const loader = { load: vi.fn(({ glyph }) => Promise.resolve({ source: "local", data: parsed(glyph) })) };
    const controller = createAppController({ loader, onChange: vi.fn() });
    await controller.submit("今");
    await expect(controller.submit("　、")).rejects.toThrow("Enter at least one character");
    expect(controller.getState().entries[0].glyph).toBe("今");
  });
});
```

- [ ] **Step 2: Run controller tests and verify failure**

Run: `npm test -- src/app.test.js`

Expected: FAIL because `src/app.js` does not exist.

- [ ] **Step 3: Implement generation-safe loading and state notifications**

Use this controller structure; keep the helper functions private:

```js
import { segmentPhrase } from "./text.js";
import { createPlayerState, isAtPhraseEnd, playerReducer } from "./player.js";

export function createAppController({
  loader,
  onChange,
  schedule = setTimeout,
  cancel = clearTimeout,
  intervalMs = 1250,
}) {
  let state = createPlayerState([]);
  let generation = 0;
  let timer = null;

  const emit = () => onChange(state);
  const dispatch = (action) => {
    state = playerReducer(state, action);
    emit();
  };
  const stopTimer = () => {
    if (timer !== null) cancel(timer);
    timer = null;
  };

  async function submit(text) {
    const specs = segmentPhrase(text);
    if (!specs.length) throw new Error("Enter at least one character.");
    const requestGeneration = ++generation;
    stopTimer();
    dispatch({ type: "replace-entries", entries: specs.map((entry) => ({ ...entry, status: "loading" })) });

    const unique = [...new Map(specs.map((entry) => [entry.filename, entry])).values()];
    await Promise.allSettled(unique.map(async (entry) => {
      try {
        const result = await loader.load(entry);
        if (requestGeneration !== generation) return;
        specs.forEach((spec, index) => {
          if (spec.filename === entry.filename) dispatch({ type: "resolve-entry", index, result });
        });
      } catch (error) {
        if (requestGeneration !== generation) return;
        specs.forEach((spec, index) => {
          if (spec.filename === entry.filename) dispatch({ type: "reject-entry", index, error });
        });
      }
    }));
  }
```

Return a promise from `submit(text)` that settles after all unique loads finish. `getState()` returns the current immutable player state.

- [ ] **Step 4: Implement playback scheduling**

`togglePlay()` must:

1. Pause and cancel the timer when already playing.
2. Restart at phrase stroke one if currently at the phrase end.
3. Dispatch `play` and schedule one tick.
4. On every tick, pause at the phrase end; otherwise dispatch `next` and schedule again.

Inject `schedule = setTimeout`, `cancel = clearTimeout`, and `intervalMs = 1250` so tests can use fake timers. `dispose()` cancels the timer and invalidates pending generations.

Complete the controller with:

```js
  const pause = () => {
    stopTimer();
    if (state.playing) dispatch({ type: "pause" });
  };
  const move = (type) => {
    pause();
    dispatch({ type });
  };
  const tick = () => {
    timer = null;
    if (!state.playing) return;
    if (isAtPhraseEnd(state)) {
      dispatch({ type: "pause" });
      return;
    }
    dispatch({ type: "next" });
    timer = schedule(tick, intervalMs);
  };
  const togglePlay = () => {
    if (state.playing) return pause();
    if (isAtPhraseEnd(state)) dispatch({ type: "restart" });
    dispatch({ type: "play" });
    timer = schedule(tick, intervalMs);
  };

  return {
    submit,
    select: (index) => { pause(); dispatch({ type: "select", index }); },
    previous: () => move("previous"),
    next: () => move("next"),
    togglePlay,
    getState: () => state,
    dispose: () => { generation += 1; pause(); },
  };
}
```

- [ ] **Step 5: Add fake-timer tests for play, pause, end stop, restart, and dispose**

```js
it("plays to the phrase end and stops", async () => {
  vi.useFakeTimers();
  const loader = { load: ({ glyph }) => Promise.resolve({ source: "local", data: parsed(glyph, 2) }) };
  const controller = createAppController({ loader, onChange: vi.fn() });
  await controller.submit("今");
  controller.togglePlay();
  vi.advanceTimersByTime(1250);
  expect(controller.getState()).toMatchObject({ strokeIndex: 1, playing: true });
  vi.advanceTimersByTime(1250);
  expect(controller.getState().playing).toBe(false);
  controller.togglePlay();
  expect(controller.getState()).toMatchObject({ strokeIndex: 0, playing: true });
  controller.dispose();
  vi.useRealTimers();
});
```

```js
afterEach(() => vi.useRealTimers());

it("cancels playback and invalidates late loads on dispose", async () => {
  let resolveLoad;
  const loader = { load: () => new Promise((resolve) => { resolveLoad = resolve; }) };
  const onChange = vi.fn();
  const controller = createAppController({ loader, onChange });
  const pending = controller.submit("今");
  controller.dispose();
  const callsAfterDispose = onChange.mock.calls.length;
  resolveLoad({ source: "local", data: parsed("今") });
  await pending;
  expect(onChange).toHaveBeenCalledTimes(callsAfterDispose);
});
```

- [ ] **Step 6: Run tests and commit**

Run: `npm test -- src/app.test.js src/player.test.js`

Expected: PASS.

```bash
git add src/app.js src/app.test.js
git commit -m "feat: orchestrate phrase loading and playback"
```

---

### Task 6: Accessible Visualizer Interface

**Files:**
- Create: `src/ui.js`
- Create: `src/styles.css`
- Modify: `src/main.js`
- Modify: `index.html`
- Test: `src/ui.test.js`

**Interfaces:**
- Consumes: controller state from Task 5.
- Produces: `mountUI(root, callbacks): { render(state), setPhrase(value), getPhrase(), showValidation(message), destroy() }`.
- Callbacks: `onSubmit(text)`, `onSelect(index)`, `onPrevious()`, `onTogglePlay()`, `onNext()`.

- [ ] **Step 1: Write failing DOM tests**

```js
import { describe, expect, it, vi } from "vitest";
import { ERROR_COPY, mountUI } from "./ui.js";

const data = {
  glyph: "今",
  viewBox: "0 0 109 109",
  strokes: [
    { path: "M1,2L3,4", start: [1, 2] },
    { path: "M5,6L7,8", start: [5, 6] },
  ],
};

function readyState() {
  return {
    entries: [{ glyph: "今", status: "ready", source: "local", data }],
    characterIndex: 0,
    strokeIndex: 0,
    playing: false,
  };
}

describe("mountUI", () => {
  it("submits the entered phrase", () => {
    const root = document.createElement("div");
    const onSubmit = vi.fn();
    const ui = mountUI(root, { onSubmit, onSelect: vi.fn(), onPrevious: vi.fn(), onTogglePlay: vi.fn(), onNext: vi.fn() });
    ui.setPhrase("今回");
    root.querySelector("form").dispatchEvent(new SubmitEvent("submit", { bubbles: true, cancelable: true }));
    expect(onSubmit).toHaveBeenCalledWith("今回");
  });

  it("renders strokes without copying source SVG markup", () => {
    const root = document.createElement("div");
    const ui = mountUI(root, { onSubmit: vi.fn(), onSelect: vi.fn(), onPrevious: vi.fn(), onTogglePlay: vi.fn(), onNext: vi.fn() });
    ui.render(readyState());
    expect(root.querySelectorAll(".stroke")).toHaveLength(2);
    expect(root.querySelector(".stroke.active").getAttribute("d")).toBe("M1,2L3,4");
    expect(root.querySelector("script")).toBeNull();
  });

  it("shows and disables an unavailable character", () => {
    const root = document.createElement("div");
    const ui = mountUI(root, { onSubmit: vi.fn(), onSelect: vi.fn(), onPrevious: vi.fn(), onTogglePlay: vi.fn(), onNext: vi.fn() });
    ui.render({ entries: [{ glyph: "𠮷", status: "error", error: { code: "offline-fallback" } }], characterIndex: 0, strokeIndex: 0, playing: false });
    expect(root.querySelector("[data-character-index]").disabled).toBe(true);
    expect(root.textContent).toContain("Not bundled and currently offline.");
  });
});
```

- [ ] **Step 2: Run DOM tests and verify failure**

Run: `npm test -- src/ui.test.js`

Expected: FAIL because `src/ui.js` does not exist.

- [ ] **Step 3: Implement semantic markup and event binding**

Start with a trusted static template; dynamic source data must only be assigned with `textContent`, `setAttribute`, and `createElementNS`:

```js
import { getPhraseProgress } from "./player.js";

const SVG_NS = "http://www.w3.org/2000/svg";

export function mountUI(root, callbacks) {
  root.innerHTML = `
    <header><h1>Kanji Stroke Visualizer</h1><p>Enter a Japanese phrase and play each stroke in order.</p></header>
    <form class="phrase-form">
      <label for="phrase">Japanese phrase</label>
      <div class="input-row"><input id="phrase" name="phrase" lang="ja" aria-describedby="validation"><button type="submit">Visualize</button></div>
      <p id="validation" class="validation" role="alert"></p>
    </form>
    <div class="character-list" role="group" aria-label="Phrase characters"></div>
    <section class="stage" aria-label="Stroke visualizer">
      <svg viewBox="0 0 109 109" role="img" aria-labelledby="stroke-title stroke-desc">
        <title id="stroke-title">Stroke order</title><desc id="stroke-desc">Completed, active, and future strokes for the selected character.</desc>
        <path class="guide" d="M5 54.5H104 M54.5 5V104"></path>
        <g class="strokes"></g><g class="start-marker"><circle r="5"></circle><text></text></g>
      </svg>
      <p class="character-error" role="status"></p>
    </section>
    <p class="progress" aria-live="polite"></p>
    <div class="controls" role="group" aria-label="Stroke controls">
      <button type="button" data-action="previous">Previous</button>
      <button type="button" data-action="play">Play</button>
      <button type="button" data-action="next">Next</button>
    </div>
    <footer>Stroke data: <a href="https://kanjivg.tagaini.net/">KanjiVG r20250816</a> · CC BY-SA 3.0</footer>`;

  const phrase = root.querySelector("#phrase");
  root.querySelector("form").addEventListener("submit", (event) => {
    event.preventDefault();
    callbacks.onSubmit(phrase.value);
  });
  root.querySelector('[data-action="previous"]').addEventListener("click", callbacks.onPrevious);
  root.querySelector('[data-action="play"]').addEventListener("click", callbacks.onTogglePlay);
  root.querySelector('[data-action="next"]').addEventListener("click", callbacks.onNext);
```

`render(state)` clears and recreates character buttons, selects `state.entries[state.characterIndex]`, disables error/loading buttons, and creates every stroke path with `document.createElementNS`. Set only `viewBox`, `d`, class, and marker geometry from parsed values. Never set `innerHTML` with source data.

Map loader error codes to exact copy:

```js
export const ERROR_COPY = {
  "missing-local": "Bundled stroke data is missing.",
  "offline-fallback": "Not bundled and currently offline.",
  "not-found": "No stroke data available.",
  "invalid-svg": "Stroke data could not be read.",
  "network": "Stroke data could not be loaded.",
};
```

- [ ] **Step 4: Implement active-stroke animation with a no-motion fallback**

Use this rendering core inside `render(state)`:

```js
const active = state.entries[state.characterIndex];
const svg = root.querySelector(".stage svg");
const strokeGroup = root.querySelector(".strokes");
strokeGroup.replaceChildren();

if (active?.status === "ready") {
  svg.setAttribute("viewBox", active.data.viewBox);
  active.data.strokes.forEach((stroke, index) => {
    const path = document.createElementNS(SVG_NS, "path");
    path.setAttribute("d", stroke.path);
    path.setAttribute("class", `stroke ${index < state.strokeIndex ? "done" : index === state.strokeIndex ? "active" : "future"}`);
    strokeGroup.append(path);
  });
  const [x, y] = active.data.strokes[state.strokeIndex].start;
  root.querySelector(".start-marker").setAttribute("transform", `translate(${x} ${y})`);
  root.querySelector(".start-marker text").textContent = String(state.strokeIndex + 1);
}

const activePath = root.querySelector(".stroke.active");
const reduceMotion = matchMedia("(prefers-reduced-motion: reduce)").matches;
if (activePath && !reduceMotion && typeof activePath.getTotalLength === "function") {
  const length = activePath.getTotalLength();
  activePath.style.strokeDasharray = String(length);
  activePath.style.strokeDashoffset = String(length);
  requestAnimationFrame(() => { activePath.style.strokeDashoffset = "0"; });
}
```

Set the progress line using `getPhraseProgress(state)`, and set the Play button text and `aria-label` to `Pause` while `state.playing` is true.

- [ ] **Step 5: Implement responsive styling**

Begin `src/styles.css` with the exact tokens and layout constraints below, then style the existing semantic classes without adding card grids or fixed viewport heights:

```css
:root { color-scheme: light dark; --bg: Canvas; --fg: CanvasText; --muted: color-mix(in srgb, CanvasText 55%, Canvas); --border: color-mix(in srgb, CanvasText 22%, Canvas); --accent: #2563eb; }
* { box-sizing: border-box; }
body { margin: 0; background: var(--bg); color: var(--fg); font: 16px/1.5 system-ui, sans-serif; }
#app { width: min(100% - 32px, 760px); margin: 0 auto; padding: 32px 0; }
.input-row, .controls, .character-list { display: flex; gap: 8px; flex-wrap: wrap; }
.input-row input { flex: 1 1 240px; min-width: 0; }
button, input { font: inherit; }
button { min-height: 44px; }
.stage { display: grid; place-items: center; min-height: 320px; }
.stage svg { width: min(100%, 320px); height: auto; overflow: visible; }
.guide { fill: none; stroke: var(--border); stroke-width: .7; stroke-dasharray: 3 3; }
.stroke { fill: none; stroke: currentColor; stroke-width: 3.6; stroke-linecap: round; stroke-linejoin: round; transition: stroke-dashoffset 900ms ease-in-out; }
.stroke.done { opacity: .78; }.stroke.future { color: var(--muted); opacity: .22; }.stroke.active { color: var(--accent); }
.start-marker circle { fill: var(--accent); stroke: var(--bg); }.start-marker text { fill: white; text-anchor: middle; dominant-baseline: central; font-size: 6px; }
@media (max-width: 420px) { #app { width: min(100% - 20px, 760px); padding-top: 20px; } .stage { min-height: 270px; } }
@media (prefers-reduced-motion: reduce) { .stroke { transition: none; } }
```

Preserve native focus outlines. Pair the accent active stroke with the numbered start marker so color is not the only cue.

- [ ] **Step 6: Wire `src/main.js`**

```js
import "./styles.css";
import { createAppController } from "./app.js";
import { createKanjiLoader } from "./kanjivg.js";
import { mountUI } from "./ui.js";

const root = document.querySelector("#app");
let controller;
const ui = mountUI(root, {
  onSubmit: (text) => controller.submit(text).catch((error) => ui.showValidation(error.message)),
  onSelect: (index) => controller.select(index),
  onPrevious: () => controller.previous(),
  onTogglePlay: () => controller.togglePlay(),
  onNext: () => controller.next(),
});

try {
  const response = await fetch("/joyo.json");
  if (!response.ok) throw new Error("Jōyō manifest could not be loaded.");
  const manifest = await response.json();
  const loader = createKanjiLoader({ joyoSet: new Set(manifest.kanji) });
  controller = createAppController({ loader, onChange: ui.render });
  ui.setPhrase("今回");
  await controller.submit("今回");
  addEventListener("beforeunload", () => controller.dispose(), { once: true });
} catch (error) {
  ui.showValidation(error.message);
}
```

- [ ] **Step 7: Add DOM tests for controls, progress copy, source copy, error mapping, and reduced motion**

```js
it("renders progress and marker geometry", () => {
  const root = document.createElement("div");
  const ui = mountUI(root, { onSubmit: vi.fn(), onSelect: vi.fn(), onPrevious: vi.fn(), onTogglePlay: vi.fn(), onNext: vi.fn() });
  ui.render(readyState());
  expect(root.querySelector(".progress").textContent).toContain("phrase stroke 1 of 2");
  expect(root.querySelector(".start-marker").getAttribute("transform")).toBe("translate(1 2)");
  expect(root.querySelector('[data-action="play"]').getAttribute("aria-label")).toBe("Play stroke order");
});

it.each(Object.entries(ERROR_COPY))("maps %s to exact user copy", (code, message) => {
  const root = document.createElement("div");
  const ui = mountUI(root, { onSubmit: vi.fn(), onSelect: vi.fn(), onPrevious: vi.fn(), onTogglePlay: vi.fn(), onNext: vi.fn() });
  ui.render({ entries: [{ glyph: "外", status: "error", error: { code } }], characterIndex: 0, strokeIndex: 0, playing: false });
  expect(root.textContent).toContain(message);
});
```

- [ ] **Step 8: Run tests and commit**

Run: `npm test`

Expected: all test files PASS.

```bash
git add index.html src/main.js src/ui.js src/ui.test.js src/styles.css
git commit -m "feat: add accessible stroke visualizer interface"
```

---

### Task 7: Vendor and Validate the Jōyō Offline Dataset

**Files:**
- Create: `scripts/vendor-kanji.mjs`
- Create: `scripts/validate-kanji.mjs`
- Create: `public/joyo.json`
- Create: `public/kanji/*.svg` (exactly 2,136 files)

**Interfaces:**
- Consumes: `joyo-kanji@0.2.1` CommonJS export `{ kanji: string[] }`.
- Consumes: KanjiVG asset `https://github.com/KanjiVG/kanjivg/releases/download/r20250816/kanjivg-20250816-main.zip`.
- Produces: `public/joyo.json` shaped as `{ "release": "r20250816", "count": 2136, "kanji": [...] }`.
- Produces: one zero-padded lowercase SVG filename per manifest entry.

- [ ] **Step 1: Write the validation script first**

```js
import { readFile, readdir } from "node:fs/promises";
import { fileURLToPath } from "node:url";
import { join } from "node:path";

const root = fileURLToPath(new URL("..", import.meta.url));
const manifest = JSON.parse(await readFile(join(root, "public/joyo.json"), "utf8"));
const fail = (message) => { throw new Error(message); };

if (manifest.release !== "r20250816") fail("Unexpected KanjiVG release.");
if (manifest.count !== 2136 || manifest.kanji.length !== 2136) fail("Expected exactly 2,136 Jōyō kanji.");
if (new Set(manifest.kanji).size !== 2136) fail("Jōyō manifest contains duplicates.");

const filenames = manifest.kanji.map((glyph) => `${glyph.codePointAt(0).toString(16).padStart(5, "0")}.svg`);
const expected = new Set(filenames);
const directory = join(root, "public/kanji");
const actual = (await readdir(directory)).filter((name) => name.endsWith(".svg"));
if (actual.length !== 2136 || actual.some((name) => !expected.has(name))) fail("Offline SVG directory does not match the manifest.");

for (const filename of filenames) {
  const svg = await readFile(join(directory, filename), "utf8");
  if (!svg.includes("StrokePaths_") || !/<path\b[^>]*\bd=["'][^"']+["']/u.test(svg)) {
    fail(`Invalid KanjiVG file: ${filename}`);
  }
}

console.log("Validated 2,136 Jōyō KanjiVG files from r20250816.");
```

- [ ] **Step 2: Run validation and verify it fails before data exists**

Run: `npm run validate:kanji`

Expected: FAIL because `public/joyo.json` is missing.

- [ ] **Step 3: Implement the reproducible vendor script**

```js
import { createRequire } from "node:module";
import { mkdir, readdir, rm, writeFile } from "node:fs/promises";
import { fileURLToPath } from "node:url";
import { join, resolve } from "node:path";
import { unzipSync } from "fflate";

const require = createRequire(import.meta.url);
const { kanji } = require("joyo-kanji");
const RELEASE = "r20250816";
const ZIP_URL = "https://github.com/KanjiVG/kanjivg/releases/download/r20250816/kanjivg-20250816-main.zip";
const root = fileURLToPath(new URL("..", import.meta.url));
const outputDirectory = resolve(root, "public/kanji");

if (kanji.length !== 2136 || new Set(kanji).size !== 2136) {
  throw new Error("joyo-kanji@0.2.1 must provide exactly 2,136 unique characters.");
}

const response = await fetch(ZIP_URL);
if (!response.ok) throw new Error(`KanjiVG download failed (${response.status}).`);
const files = unzipSync(new Uint8Array(await response.arrayBuffer()));
const archiveNames = Object.keys(files);
const expected = new Set();
await mkdir(outputDirectory, { recursive: true });

for (const glyph of kanji) {
  const filename = `${glyph.codePointAt(0).toString(16).padStart(5, "0")}.svg`;
  const suffix = `kanji/${filename}`;
  const archiveName = archiveNames.find((name) => name === suffix || name.endsWith(`/${suffix}`));
  if (!archiveName) throw new Error(`KanjiVG is missing ${glyph} (${filename}).`);
  expected.add(filename);
  await writeFile(join(outputDirectory, filename), files[archiveName]);
}

for (const name of await readdir(outputDirectory)) {
  if (name.endsWith(".svg") && !expected.has(name)) await rm(join(outputDirectory, name));
}

await writeFile(
  join(root, "public/joyo.json"),
  `${JSON.stringify({ release: RELEASE, count: kanji.length, kanji }, null, 2)}\n`,
  "utf8",
);
```

The resolved deletion target is the explicit `public/kanji` directory. The loop may remove only unexpected `.svg` basenames inside that directory; it must never recurse or target a parent directory.

- [ ] **Step 4: Run vendoring and validation**

Run: `npm run vendor:kanji`

Expected: writes exactly 2,136 SVGs and the manifest.

Run: `npm run validate:kanji`

Expected: `Validated 2,136 Jōyō KanjiVG files from r20250816.`

- [ ] **Step 5: Verify representative BMP and supplementary-plane Jōyō files**

Run:

```bash
test -f public/kanji/04eca.svg
test -f public/kanji/056de.svg
test -f public/kanji/20b9f.svg
```

Expected: all commands exit zero for 今, 回, and 𠮟.

- [ ] **Step 6: Run the complete test suite and commit the data separately**

Run: `npm test && npm run build && npm run validate:kanji`

Expected: all three commands PASS.

```bash
git add scripts/vendor-kanji.mjs scripts/validate-kanji.mjs public/joyo.json public/kanji
git commit -m "data: bundle Joyo KanjiVG stroke files"
```

---

### Task 8: Licensing, Documentation, and Final Verification

**Files:**
- Create: `LICENSES/KanjiVG-CC-BY-SA-3.0.txt`
- Create: `README.md`
- Modify: `index.html`
- Modify: `src/ui.js`
- Test: `src/ui.test.js`

**Interfaces:**
- Consumes: the completed application and data scripts.
- Produces: documented setup, provenance, behavior, and visible attribution.

- [ ] **Step 1: Add a failing attribution test**

```js
it("shows KanjiVG attribution and license", () => {
  const root = document.createElement("div");
  const callbacks = { onSubmit: vi.fn(), onSelect: vi.fn(), onPrevious: vi.fn(), onTogglePlay: vi.fn(), onNext: vi.fn() };
  mountUI(root, callbacks);
  const link = root.querySelector('a[href="https://kanjivg.tagaini.net/"]');
  expect(link?.textContent).toContain("KanjiVG");
  expect(root.textContent).toContain("CC BY-SA 3.0");
});
```

Run: `npm test -- src/ui.test.js`

Expected: FAIL until the visible credit is exact.

- [ ] **Step 2: Add licensing and release provenance**

Run:

```bash
mkdir -p LICENSES
curl -L --fail 'https://creativecommons.org/licenses/by-sa/3.0/legalcode.txt' -o LICENSES/KanjiVG-CC-BY-SA-3.0.txt
```

Add this comment to `index.html`:

```html
<!--
  Stroke data: KanjiVG r20250816, copyright Ulrich Apel.
  Project: https://kanjivg.tagaini.net/
  License: CC BY-SA 3.0; see LICENSES/KanjiVG-CC-BY-SA-3.0.txt.
-->
```

Ensure the visible UI credit links to KanjiVG and says `Stroke data: KanjiVG r20250816 · CC BY-SA 3.0`.

- [ ] **Step 3: Write the README**

Add `"preview": "vite preview"` to `package.json`, then write this README structure with the commands and claims unchanged:

````markdown
# Kanji Stroke Visualizer

Enter a Japanese phrase, choose a character, and play or step through its strokes.

## Requirements

Node.js 20.19 or newer.

## Start

```bash
npm install
npm run dev
```

## Production and tests

Use `npm run build` and `npm run preview` for the production build. Run `npm test` for automated tests.

## Stroke data

All 2,136 Jōyō kanji are bundled for offline use. Other characters use the network and the pinned KanjiVG `r20250816` jsDelivr source when available.

Refresh the vendored files with `npm run vendor:kanji`, then verify them with `npm run validate:kanji`.

## Limitations

This project does not grade handwriting, provide dictionary content, or cache online fallback characters with a service worker.

## License

KanjiVG is copyright Ulrich Apel and licensed under CC BY-SA 3.0. See `LICENSES/KanjiVG-CC-BY-SA-3.0.txt`.
````

- [ ] **Step 4: Run automated verification**

Run:

```bash
npm test
npm run validate:kanji
npm run build
git status --short
```

Expected: tests PASS, 2,136 files validate, production build succeeds, and only intended final documentation changes remain.

- [ ] **Step 5: Serve the production build and perform manual QA**

Run: `npm run preview -- --host 127.0.0.1`

Verify:

- `今回` loads from local files and reports ten phrase strokes.
- Play crosses from 今 stroke four to 回 stroke one and stops after 回 stroke six.
- Previous and Next wrap at phrase boundaries.
- Character buttons are keyboard reachable and announce selection.
- The stage and controls fit at 320 pixels without horizontal scrolling.
- Reduced-motion mode shows the active stroke immediately.
- With the network disabled, Jōyō input still works and a non-bundled character reports the offline fallback error without breaking the rest of the phrase.
- No source SVG `<script>`, styles, or metadata appear in the rendered visualizer.

Stop the preview server after verification.

- [ ] **Step 6: Commit documentation and final polish**

```bash
git add LICENSES/KanjiVG-CC-BY-SA-3.0.txt README.md package.json package-lock.json index.html src/ui.js src/ui.test.js
git commit -m "docs: add setup and KanjiVG attribution"
```

- [ ] **Step 7: Record final evidence**

Run:

```bash
git status --short
git log --oneline --decorate -8
npm test
npm run validate:kanji
npm run build
```

Expected: clean working tree; task commits present; all tests, data validation, and build pass from the final commit.
