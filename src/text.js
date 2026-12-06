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

export function isKanji(glyph) {
  return /[\p{Unified_Ideograph}\u3007]/u.test(glyph);
}

export function prepareTranslation(tokens) {
  const kanji = [];
  return {
    kanji,
    tokens: tokens.map(({ surface, reading }) => ({
      surface,
      reading,
      parts: Array.from(surface, (text) => {
        if (!isKanji(text)) return { text, occurrenceIndex: null };
        const occurrenceIndex = kanji.length;
        kanji.push(text);
        return { text, occurrenceIndex };
      }),
    })),
  };
}
