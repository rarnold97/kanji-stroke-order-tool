# Kanji Stroke Visualizer

Enter a Japanese phrase, choose a character, and play or step through its strokes.

## Quick start with uv

The downloadable workspace includes the production build, so only
[uv](https://docs.astral.sh/uv/) is required to run it:

```bash
uv run app.py
```

The launcher selects an available local port, prints the URL, and opens it in
your default browser. Use `uv run app.py --no-browser` to prevent automatic
browser opening, or `uv run app.py --port 8000` to choose a port.

Press Ctrl-C to stop the server.

## Development requirements

Node.js 20.19 or newer is required only for development.

## Start development mode

```bash
npm install
npm run dev
```

## Production and tests

Use `npm run build` and `npm run preview` for the production build. Run `npm test` for automated tests.

## Stroke data

All 2,136 Jōyō kanji are bundled for offline use. Other characters use the network and the pinned KanjiVG `r20250816` jsDelivr source when available.

Refresh the vendored files with `npm run vendor:kanji`, then verify them with `npm run validate:kanji`.

## Limitations

This project does not grade handwriting, provide dictionary content, or cache online fallback characters with a service worker.

## License

KanjiVG is copyright Ulrich Apel and licensed under CC BY-SA 3.0. See `LICENSES/KanjiVG-CC-BY-SA-3.0.txt`.
