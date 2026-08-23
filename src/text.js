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
