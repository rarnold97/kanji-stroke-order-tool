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
