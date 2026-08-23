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

it("rejects a coordinated non-canonical source manifest", async () => {
  fixtureRoot = await mkdtemp(join(tmpdir(), "kanji-source-validation-"));
  await Promise.all([
    mkdir(join(fixtureRoot, "scripts"), { recursive: true }),
    mkdir(join(fixtureRoot, "src"), { recursive: true }),
    mkdir(join(fixtureRoot, "public"), { recursive: true }),
  ]);
  await symlink(resolve("node_modules"), join(fixtureRoot, "node_modules"), directoryLinkType);

  const [validator, parser, sourceManifest] = await Promise.all([
    readFile("scripts/validate-kanji.mjs", "utf8"),
    readFile("src/parse-svg.js", "utf8"),
    readFile("public/joyo.json", "utf8"),
  ]);
  const manifest = JSON.parse(sourceManifest);
  manifest.kanji[0] = "𠮷";
  await Promise.all([
    writeFile(join(fixtureRoot, "scripts/validate-kanji.mjs"), validator),
    writeFile(join(fixtureRoot, "src/parse-svg.js"), parser),
    writeFile(join(fixtureRoot, "public/joyo.json"), JSON.stringify(manifest)),
  ]);

  await expect(
    execute(process.execPath, [join(fixtureRoot, "scripts/validate-kanji.mjs")]),
  ).rejects.toMatchObject({
    stderr: expect.stringContaining("canonical Jōyō manifest"),
  });
});
