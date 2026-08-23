import { readFile, readdir } from "node:fs/promises";
import { createRequire } from "node:module";
import { basename, join } from "node:path";
import { fileURLToPath } from "node:url";

const root = fileURLToPath(new URL("..", import.meta.url));
const require = createRequire(import.meta.url);
const { kanji: canonicalJoyo } = require("joyo-kanji");
const dist = join(root, "dist");
const fail = (message) => { throw new Error(message); };

const indexHtml = await readFile(join(dist, "index.html"), "utf8");
const localReferences = [...indexHtml.matchAll(/\b(?:href|src)="([^"]+)"/gu)]
  .map((match) => match[1])
  .filter((reference) => reference.includes("assets/"));
if (!localReferences.length || localReferences.some((reference) => reference.startsWith("/"))) {
  fail("Production HTML must use base-relative asset URLs.");
}

const manifest = JSON.parse(await readFile(join(dist, "joyo.json"), "utf8"));
if (
  manifest.release !== "r20250816"
  || manifest.count !== 2136
  || !Array.isArray(manifest.kanji)
  || manifest.kanji.length !== 2136
  || new Set(manifest.kanji).size !== 2136
) {
  fail("Production build has an invalid Jōyō manifest.");
}
if (
  canonicalJoyo.length !== 2136
  || manifest.kanji.some((glyph, index) => glyph !== canonicalJoyo[index])
) {
  fail("Production build does not contain the canonical Jōyō manifest.");
}
const expectedSvgFiles = new Set(manifest.kanji.map((glyph) => (
  `${glyph.codePointAt(0).toString(16).padStart(5, "0")}.svg`
)));
let deployedSvgFiles;
try {
  deployedSvgFiles = (await readdir(join(dist, "kanji")))
    .filter((filename) => filename.endsWith(".svg"));
} catch {
  fail("Production build is missing the offline SVG directory.");
}
if (
  deployedSvgFiles.length !== 2136
  || deployedSvgFiles.some((filename) => !expectedSvgFiles.has(filename))
) {
  fail("Production offline SVG directory does not match the Jōyō manifest.");
}

const expectedLicense = await readFile(
  join(root, "LICENSES/KanjiVG-CC-BY-SA-3.0.txt"),
  "utf8",
);
const files = await readdir(dist, { recursive: true });
const licenseFiles = files.filter((filename) => (
  basename(filename).startsWith("KanjiVG-CC-BY-SA-3.0") && filename.endsWith(".txt")
));
const matchingLicense = await Promise.all(licenseFiles.map(async (filename) => ({
  filename,
  contents: await readFile(join(dist, filename), "utf8"),
}))).then((candidates) => candidates.find(({ contents }) => contents === expectedLicense));
if (!matchingLicense) fail("Production build is missing the complete KanjiVG license text.");

const scripts = files.filter((filename) => filename.endsWith(".js"));
const licenseReferenced = (await Promise.all(
  scripts.map((filename) => readFile(join(dist, filename), "utf8")),
)).some((source) => source.includes(basename(matchingLicense.filename)));
if (!licenseReferenced) fail("Production UI does not reference the emitted KanjiVG license.");

console.log(`Validated base-relative production assets and ${matchingLicense.filename}.`);
