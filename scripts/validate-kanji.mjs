import { readFile, readdir } from "node:fs/promises";
import { createRequire } from "node:module";
import { fileURLToPath } from "node:url";
import { join } from "node:path";
import { JSDOM } from "jsdom";
import { parseKanjiSvg } from "../src/parse-svg.js";

const root = fileURLToPath(new URL("..", import.meta.url));
const require = createRequire(import.meta.url);
const { kanji: canonicalJoyo } = require("joyo-kanji");
const manifest = JSON.parse(await readFile(join(root, "public/joyo.json"), "utf8"));
const fail = (message) => { throw new Error(message); };

if (manifest.release !== "r20250816") fail("Unexpected KanjiVG release.");
if (manifest.count !== 2136 || manifest.kanji.length !== 2136) fail("Expected exactly 2,136 Jōyō kanji.");
if (new Set(manifest.kanji).size !== 2136) fail("Jōyō manifest contains duplicates.");
if (
  canonicalJoyo.length !== 2136
  || manifest.kanji.some((glyph, index) => glyph !== canonicalJoyo[index])
) {
  fail("Manifest does not match the canonical Jōyō manifest from joyo-kanji@0.2.1.");
}

const filenames = manifest.kanji.map((glyph) => `${glyph.codePointAt(0).toString(16).padStart(5, "0")}.svg`);
const expected = new Set(filenames);
const directory = join(root, "public/kanji");
const actual = (await readdir(directory)).filter((name) => name.endsWith(".svg"));
if (actual.length !== 2136 || actual.some((name) => !expected.has(name))) fail("Offline SVG directory does not match the manifest.");

const parserWindow = new JSDOM("").window;
globalThis.DOMParser = parserWindow.DOMParser;
for (const [index, filename] of filenames.entries()) {
  const svg = await readFile(join(directory, filename), "utf8");
  try {
    parseKanjiSvg(svg, manifest.kanji[index]);
  } catch {
    fail(`Invalid KanjiVG file: ${filename}`);
  }
}
parserWindow.close();

console.log("Validated 2,136 Jōyō KanjiVG files from r20250816.");
