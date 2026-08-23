import { readFileSync } from "node:fs";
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
    const invalid = `<svg xmlns="http://www.w3.org/2000/svg"><g id="kvg:StrokePaths_04eca"><path d="L1 2"/></g></svg>`;
    expect(() => parseKanjiSvg(invalid, "今")).toThrow("Invalid stroke path");
  });

  it.each([
    ["今", "04eca.svg", 4, [49.42, 14.25]],
    ["回", "056de.svg", 6, [17.5, 26.25]],
    ["𠮟", "20b9f.svg", 5, [14.75, 38.79]],
  ])("parses real vendored %s geometry", (glyph, filename, count, firstStart) => {
    const svg = readFileSync(`public/kanji/${filename}`, "utf8");

    const parsed = parseKanjiSvg(svg, glyph);

    expect(parsed.glyph).toBe(glyph);
    expect(parsed.viewBox).toBe("0 0 109 109");
    expect(parsed.strokes).toHaveLength(count);
    expect(parsed.strokes[0].start).toEqual(firstStart);
  });

  it("still rejects malformed XML while making KanjiVG namespaces compatible", () => {
    const malformed = '<svg><g id="kvg:StrokePaths_04eca"><path d="M1,2L3,4"/></svg>';

    expect(() => parseKanjiSvg(malformed, "今")).toThrow("Invalid SVG document");
  });

  it("rejects geometry whose KanjiVG identifier belongs to another glyph", () => {
    const ima = readFileSync("public/kanji/04eca.svg", "utf8");

    expect(() => parseKanjiSvg(ima, "回")).toThrow("No stroke paths found");
  });

  it("rejects stroke geometry inside a non-SVG XML document", () => {
    const nonSvg = '<not-svg viewBox="0 0 109 109"><g id="kvg:StrokePaths_04eca"><path d="M1,2L3,4"/></g></not-svg>';

    expect(() => parseKanjiSvg(nonSvg, "今")).toThrow("Invalid SVG document");
  });
});
