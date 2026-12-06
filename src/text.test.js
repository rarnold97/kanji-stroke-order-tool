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

it('translation mapping preserves text and distinct kanji occurrences', async () => {
  const { prepareTranslation } = await import('./text.js');
  const surface = '今かな今、𠮟葛\u{E0100}';
  const result = prepareTranslation([{ surface, reading: null }]);
  expect(result.kanji).toEqual(['今', '今', '𠮟', '葛']);
  expect(result.tokens[0].parts.map((part) => part.text).join('')).toBe(surface);
  expect(result.tokens[0].parts.filter((part) => part.occurrenceIndex !== null).map((part) => part.occurrenceIndex)).toEqual([0, 1, 2, 3]);
  expect(prepareTranslation([{ surface: 'かな', reading: null }]).kanji).toEqual([]);
});
