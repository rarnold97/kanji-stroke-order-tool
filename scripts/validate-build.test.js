// @vitest-environment node

import { execFile } from "node:child_process";
import { mkdtemp, mkdir, readFile, rm, symlink, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join, resolve } from "node:path";
import { promisify } from "node:util";
import { afterEach, expect, it } from "vitest";

const execute = promisify(execFile);
const directoryLinkType = process.platform === "win32" ? "junction" : "dir";
let fixtureRoot;

afterEach(async () => {
  if (fixtureRoot) await rm(fixtureRoot, { recursive: true, force: true });
  fixtureRoot = undefined;
});

it("rejects a production artifact without the offline SVG corpus", async () => {
  fixtureRoot = await mkdtemp(join(tmpdir(), "kanji-build-validation-"));
  await Promise.all([
    mkdir(join(fixtureRoot, "scripts"), { recursive: true }),
    mkdir(join(fixtureRoot, "LICENSES"), { recursive: true }),
    mkdir(join(fixtureRoot, "dist/assets"), { recursive: true }),
  ]);
  await symlink(resolve("node_modules"), join(fixtureRoot, "node_modules"), directoryLinkType);

  const [validator, manifest, license] = await Promise.all([
    readFile("scripts/validate-build.mjs", "utf8"),
    readFile("public/joyo.json", "utf8"),
    readFile("LICENSES/KanjiVG-CC-BY-SA-3.0.txt", "utf8"),
  ]);
  await Promise.all([
    writeFile(join(fixtureRoot, "scripts/validate-build.mjs"), validator),
    writeFile(join(fixtureRoot, "LICENSES/KanjiVG-CC-BY-SA-3.0.txt"), license),
    writeFile(join(fixtureRoot, "dist/joyo.json"), manifest),
    writeFile(
      join(fixtureRoot, "dist/index.html"),
      '<script type="module" src="./assets/index.js"></script>',
    ),
    writeFile(
      join(fixtureRoot, "dist/assets/index.js"),
      'const license = "KanjiVG-CC-BY-SA-3.0-test.txt";',
    ),
    writeFile(join(fixtureRoot, "dist/assets/KanjiVG-CC-BY-SA-3.0-test.txt"), license),
  ]);

  await expect(
    execute(process.execPath, [join(fixtureRoot, "scripts/validate-build.mjs")]),
  ).rejects.toMatchObject({
    stderr: expect.stringContaining("offline SVG directory"),
  });
});

it("rejects a coordinated non-canonical Jōyō manifest", async () => {
  fixtureRoot = await mkdtemp(join(tmpdir(), "kanji-build-validation-"));
  await Promise.all([
    mkdir(join(fixtureRoot, "scripts"), { recursive: true }),
    mkdir(join(fixtureRoot, "LICENSES"), { recursive: true }),
    mkdir(join(fixtureRoot, "dist/assets"), { recursive: true }),
  ]);
  await symlink(resolve("node_modules"), join(fixtureRoot, "node_modules"), directoryLinkType);

  const [validator, sourceManifest, license] = await Promise.all([
    readFile("scripts/validate-build.mjs", "utf8"),
    readFile("public/joyo.json", "utf8"),
    readFile("LICENSES/KanjiVG-CC-BY-SA-3.0.txt", "utf8"),
  ]);
  const manifest = JSON.parse(sourceManifest);
  manifest.kanji[0] = "𠮷";
  await Promise.all([
    writeFile(join(fixtureRoot, "scripts/validate-build.mjs"), validator),
    writeFile(join(fixtureRoot, "LICENSES/KanjiVG-CC-BY-SA-3.0.txt"), license),
    writeFile(join(fixtureRoot, "dist/joyo.json"), JSON.stringify(manifest)),
    writeFile(
      join(fixtureRoot, "dist/index.html"),
      '<script type="module" src="./assets/index.js"></script>',
    ),
  ]);

  await expect(
    execute(process.execPath, [join(fixtureRoot, "scripts/validate-build.mjs")]),
  ).rejects.toMatchObject({
    stderr: expect.stringContaining("canonical Jōyō manifest"),
  });
});
