# Kanji Phrase Stroke Visualizer Design

Date: 2026-08-10

## Goal

Build a small browser application that accepts a Japanese phrase and presents an animated, step-by-step stroke visualizer for each supported character. The project must run with `npm install` followed by `npm run dev`.

The application guarantees offline stroke data for all 2,136 Jōyō kanji. Characters outside that set use an online fallback when KanjiVG provides a matching file.

## Scope

### Included

- A phrase input that accepts Unicode text.
- A selectable character list derived from the phrase.
- One large stroke visualizer at a time.
- Play, pause, previous-stroke, and next-stroke controls.
- Continuous playback across the complete phrase.
- Local data for the 2,136 Jōyō kanji.
- Online fallback for other KanjiVG characters.
- Clear per-character loading and error states.
- Responsive, keyboard-accessible interface.
- Automated unit and integration tests.
- KanjiVG attribution and license notices.

### Excluded

- Handwriting recognition or grading.
- Stroke tracing with pointer or touch input.
- Translations, readings, dictionary definitions, or romanization.
- User accounts, saved phrase lists, or analytics.
- A backend service or database.
- A service worker or guarantee that previously fetched fallback characters remain available offline.

## Technical Approach

The project uses Vanilla JavaScript modules with Vite. There is no application framework and no backend.

The project pins KanjiVG data to the stable `r20250816` release. Local Jōyō SVGs and the online fallback must resolve against the same release so identical characters use identical stroke geometry regardless of source. The fallback URL template is `https://cdn.jsdelivr.net/gh/KanjiVG/kanjivg@r20250816/kanji/<filename>`.

### Project boundaries

- `src/text.js`: turns phrase input into normalized character entries and Unicode filenames.
- `src/kanjivg.js`: selects the local or remote source, loads SVG text, caches resolved promises in memory, and returns typed errors.
- `src/parse-svg.js`: converts KanjiVG SVG text into ordered stroke paths and start positions.
- `src/player.js`: owns the active character, active stroke, playback state, and phrase-level navigation.
- `src/ui.js`: renders controls and current state, binds accessible events, and performs no data fetching directly.
- `src/main.js`: composes the modules and owns the current phrase request generation.
- `public/kanji/`: contains the 2,136 bundled Jōyō SVG files.
- `public/joyo.json`: provides an exact membership manifest for local-first source selection.

Each module has one responsibility and communicates through plain values and explicit function calls. The loader does not know about the interface, the parser does not know where data came from, and the player does not manipulate the DOM.

## User Experience

The first view contains a labeled phrase field prefilled with `今回`, a submit action, and the visualizer. Submitting with Enter or the button loads the phrase.

Every non-separator character becomes a character button in phrase order. Repeated characters remain visible as separate phrase positions, but they share the same loaded stroke-data promise.

The selected character is shown as a large SVG over subtle center guidelines. Completed strokes use the primary foreground, the active stroke uses the accent color and animates from its path start to its end, and future strokes remain faint. A numbered marker identifies the active stroke's starting point.

The status line shows:

- the selected glyph;
- the selected character's stroke number and total;
- the phrase-level stroke number and total; and
- the data source only when a fallback or error needs explanation.

Play starts at the current position and advances through all remaining strokes and characters. At the end it stops. Pressing Play at the completed end restarts at phrase stroke one. Previous and Next wrap around the complete phrase. Selecting a character stops playback and starts at that character's first stroke.

Animations respect `prefers-reduced-motion`. All controls use native buttons and inputs, retain visible focus styles, and expose state through labels and `aria-live` status text.

## Input Processing

Input is normalized with Unicode NFC. Iteration uses Unicode code points rather than UTF-16 code units so supplementary-plane ideographs stay intact.

Whitespace, common punctuation, and standalone Unicode variation selectors are treated as separators and do not become character buttons. All other code points are attempted, including kana and non-Jōyō ideographs.

Each code point maps to its lowercase hexadecimal value, padded to at least five digits, followed by `.svg`. For example, `今` maps to `04eca.svg`.

Changing or resubmitting the phrase increments a request generation. Results from an older generation are ignored, preventing slow fallback requests from overwriting the latest phrase.

## Data Loading

For each unique character:

1. Check `public/joyo.json` membership.
2. If it is Jōyō, load `/kanji/<filename>` and do not require the network.
3. Otherwise request the same filename from a version-pinned KanjiVG CDN URL.
4. Cache the in-flight or completed promise in memory for the current session.
5. Parse the SVG only after a successful response.

The Jōyō manifest and bundled SVGs are generated from a fixed source list and the pinned KanjiVG release. A project script validates that the manifest contains exactly 2,136 unique characters and that every listed SVG exists.

The application depends only on local assets for Jōyō kanji. Online fallback availability is best-effort and is not an offline guarantee.

## SVG Parsing

The parser uses `DOMParser` and never inserts untrusted source markup into the page.

It extracts paths from the KanjiVG `StrokePaths` group in document order. The order of those paths is the stroke order. The start position for every marker comes from that path's initial move-to coordinates; KanjiVG's nearby printed-number coordinates are not used as geometry.

The parser returns a plain structure:

```js
{
  glyph: "今",
  viewBox: "0 0 109 109",
  strokes: [{ path: "M...", start: [49.42, 14.25] }]
}
```

The renderer creates its own SVG elements from these values. KanjiVG identifiers, styles, scripts, and unrelated metadata are not copied into the application DOM.

## Error Handling

Errors are isolated per character so one failure never prevents other characters from loading or playing.

- Empty or separator-only input: keep the previous valid phrase and show an inline validation message.
- Missing local Jōyō file: show a project-data error; do not silently switch to the network because offline completeness is an invariant.
- Failed fallback while offline: show `Not bundled and currently offline.`
- Fallback HTTP 404: show `No stroke data available.`
- Invalid or empty SVG: show `Stroke data could not be read.`
- Other network failure: show `Stroke data could not be loaded.`

Unavailable character buttons remain visible and disabled. Playback skips unavailable characters and recalculates the phrase stroke total from successfully loaded characters. If none load, playback controls are disabled.

## Styling

The interface reuses the visual language of the approved `今回` prototype: restrained colors, a single dominant SVG, lightweight character buttons, and compact playback controls. The layout supports widths from 320 pixels upward and avoids horizontal scrolling.

CSS custom properties define theme colors. The design supports light and dark system preferences and never relies on color alone: selection, current position, and errors also have text or shape cues.

## Testing

Vitest provides unit and DOM integration tests.

### Unit coverage

- NFC normalization and Unicode code-point iteration.
- Separator and variation-selector filtering.
- Five-digit and supplementary-plane filenames.
- Jōyō local-first source selection.
- Non-Jōyō fallback source selection.
- SVG path order and start-position parsing.
- Player next, previous, wrap, restart, selection, and skip-unavailable transitions.

### Integration coverage

- Default `今回` loads entirely from local fixtures and plays ten strokes.
- A mocked non-Jōyō character loads through the fallback.
- Offline fallback failure produces the correct per-character status.
- Repeated characters load data once but remain separate phrase positions.
- A supplementary-plane ideograph remains one phrase character.
- A stale earlier phrase request cannot replace a newer phrase.

### Completion checks

- `npm test` passes.
- `npm run build` passes.
- The Jōyō validation script reports exactly 2,136 unique SVGs with no missing files.
- The production build is served locally and manually checked at desktop and 320-pixel widths.
- Keyboard navigation, reduced motion, local `今回`, and a mocked fallback failure are manually verified.

## Licensing

KanjiVG is copyright Ulrich Apel and distributed under CC BY-SA 3.0. The application includes visible attribution, a link to the KanjiVG project, a copy of the applicable license, and source-release provenance. Bundled and remotely loaded stroke geometry remains subject to that license.

## Acceptance Criteria

The feature is complete when a user can run `npm install` and `npm run dev`, enter a phrase, select any successfully loaded character, and step through or play its strokes. All Jōyō kanji work with network access disabled. Other KanjiVG-supported characters work when the fallback is reachable. Failures remain localized and understandable, tests and production build pass, and the source attribution is present.
