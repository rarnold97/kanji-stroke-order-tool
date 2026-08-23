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
