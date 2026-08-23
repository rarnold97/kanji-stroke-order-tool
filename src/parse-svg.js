export class KanjiSvgParseError extends Error {
  constructor(message) {
    super(message);
    this.name = "KanjiSvgParseError";
  }
}

const KANJIVG_NAMESPACE = "http://kanjivg.tagaini.net";
const SVG_NAMESPACE = "http://www.w3.org/2000/svg";

function bindKanjiVgNamespace(svgText) {
  const source = String(svgText);
  const openingTag = source.match(/<svg(?=[\s>])[^>]*>/u);
  if (!openingTag || /\sxmlns:kvg\s*=/u.test(openingTag[0])) return source;

  const insertionPoint = openingTag.index + "<svg".length;
  return `${source.slice(0, insertionPoint)} xmlns:kvg="${KANJIVG_NAMESPACE}"${source.slice(insertionPoint)}`;
}

function initialMove(path) {
  const match = path.match(/^\s*[Mm]\s*(-?\d*\.?\d+(?:e[-+]?\d+)?)\s*[, ]\s*(-?\d*\.?\d+(?:e[-+]?\d+)?)/i);
  if (!match) throw new KanjiSvgParseError("Invalid stroke path.");
  return [Number(match[1]), Number(match[2])];
}

function strokeGroupId(glyph) {
  const codePoint = String(glyph).codePointAt(0);
  if (codePoint === undefined) return undefined;
  return `kvg:StrokePaths_${codePoint.toString(16).padStart(5, "0")}`;
}

export function parseKanjiSvg(svgText, glyph) {
  const compatibleSvg = bindKanjiVgNamespace(svgText);
  const document = new DOMParser().parseFromString(compatibleSvg, "image/svg+xml");
  if (document.querySelector("parsererror")) {
    throw new KanjiSvgParseError("Invalid SVG document.");
  }

  const svg = document.documentElement;
  if (svg.localName !== "svg" || svg.namespaceURI !== SVG_NAMESPACE) {
    throw new KanjiSvgParseError("Invalid SVG document.");
  }
  const expectedGroupId = strokeGroupId(glyph);
  const group = Array.from(document.querySelectorAll('[id^="kvg:StrokePaths_"]'))
    .find((element) => element.getAttribute("id") === expectedGroupId);
  const paths = group ? Array.from(group.querySelectorAll("path[d]")) : [];
  if (!paths.length) throw new KanjiSvgParseError("No stroke paths found.");

  return {
    glyph,
    viewBox: svg.getAttribute("viewBox") || "0 0 109 109",
    strokes: paths.map((element) => {
      const path = element.getAttribute("d");
      return { path, start: initialMove(path) };
    }),
  };
}
