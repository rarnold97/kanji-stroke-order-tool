# Kanji Stroke Visualizer

Translate an English sentence locally into Japanese, explore word-level furigana, and play the stroke order of each kanji. You can also enter Japanese directly.

## Quick start

Install [uv](https://docs.astral.sh/uv/) and [Ollama](https://ollama.com/), start Ollama locally, and download the translation model once:

```bash
ollama pull translategemma:4b
uv run app.py
```

`uv` installs the Python dependencies and the local UniDic Lite dictionary. The launcher serves the included production build, prints a local URL, and opens your browser. Use `uv run app.py --no-browser` to prevent automatic browser opening, or `uv run app.py --port 8000` to choose a port. Press Ctrl-C to stop the launcher.

The local model can produce overly formal Japanese, even for casual input. Prompt trials produced inconsistent tone and sometimes changed or omitted meaning; see the [translation tone evaluation](docs/superpowers/plans/2026-12-05-translation-tone-evaluation.md) for examples.

Translation accepts up to 500 Unicode characters after trimming. Inference time varies with your machine. Furigana is word-level and readings can be ambiguous or incorrect, especially for names; unknown readings may be omitted. Translation runs through the local Ollama model with no paid or hosted fallback. Manual Japanese entry remains available if Ollama is unavailable.

The model and dependencies must be installed beforehand for offline use. All 2,136 Jōyō kanji stroke files are bundled; other characters use the pinned KanjiVG `r20250816` jsDelivr source when online.

## Development

Node.js 20.19 or newer is required. Install locked dependencies with `npm ci`. Start these commands in separate terminals:

```bash
uv run app.py --no-browser --port 8765 --dev-origin http://127.0.0.1:5173
```

```bash
npm run dev
```

Vite serves at `http://127.0.0.1:5173` and proxies the local API to Python. Run `npm test` and `uv run python -m unittest discover -p '*_test.py' -v` for tests. Run `npm run build` to generate the production bundle and `npm run validate:kanji` to verify bundled stroke data. Standalone static hosting and `npm run preview` do not provide the translation API; use the Python launcher for production translation.

Refresh the vendored stroke files with `npm run vendor:kanji` when needed.

## Limitations

This project does not grade handwriting, provide dictionary content, or cache online fallback characters with a service worker.

## License

KanjiVG is copyright Ulrich Apel and licensed under CC BY-SA 3.0. See `LICENSES/KanjiVG-CC-BY-SA-3.0.txt`.
