# Local English-to-Japanese translation design

Status: user approved proceeding with the linked design and current profiles;
independent builder check passed (nothing important left to decide).

## Intent and approved choices

Translate English sentences into Japanese and let learners explore the kanji
with the existing stroke visualizer. Natural wording and preservation of meaning
matter more than literal word substitution. Display furigana without attempting
stroke playback for the reading annotations.

The user selected TranslateGemma 4B through local Ollama and approved its roughly
3.3 GB model download. No paid APIs, API keys, subscriptions, or hosted translation
fallbacks. Local inference still consumes machine resources.

## Approaches considered

- Selected: TranslateGemma 4B, a dedicated translation model served by Ollama.
  It supports Japanese and has a documented translation prompt. Its conversational
  quality must be checked using actual English sentences, not assumed.
- Alternative: the already installed Nemotron model. It avoids another download,
  but its translation quality is unverified and translation is not its dedicated role.
- Hosted translation was considered earlier and dropped in favor of the user's
  preference to avoid costs.

Evidence: Ollama is running locally; its model inventory currently contains
`nemotron-3-nano:4b`. The host is Apple Silicon with 16 GiB RAM.

## Proposed behavior

Keep the Japanese phrase input and existing player. Add a separate English
sentence input and Translate action, with a loading status and actionable errors.
Successful translation displays the full Japanese sentence, including kana,
spacing, and punctuation, with a furigana visibility toggle.

Send only kanji from the translated sentence to the stroke player, preserving
order and repeated occurrences. Selectable kanji in the sentence should select
the matching occurrence in the player. Kana and furigana remain readable text.
For sentences without kanji, show the translation and a clear no-kanji state with
no stale stroke display. Manual Japanese entry retains its existing behavior.

This is a proposed extension of the current restrained responsive interface,
not a redesign. Translation errors preserve the last successful result and do
not disable manual Japanese visualization. New requests or manual phrase
submissions invalidate previous translation requests so late responses cannot
replace newer user work. Editing the English input marks the shown result as
belonging to its submitted source, rather than silently relabeling it.

## Translation engine

Extend the Python launcher with a same-origin JSON translation endpoint. Keep
the UI in vanilla JavaScript/Vite. The Python service calls only the locally
configured Ollama endpoint, using `translategemma:4b` by default. Do not accept
arbitrary provider URLs or model names from browser request bodies.

Use TranslateGemma's documented English-to-Japanese prompt and message format.
Request translation only, preserve meaning and nuance, and do not add an
unverified general-purpose editing pass. Initial scope has no tone/context
controls: custom prompt changes would require evidence that this specialized
model handles them reliably. Model configuration can remain server-side.

Set explicit input/body/output limits, a finite inference timeout, bounded
generation/context settings appropriate for sentences, and bounded concurrency.
Reject empty/oversized/invalid requests. Distinguish Ollama unavailable, model
missing, timeout, malformed response, and inference failure. Never silently
substitute a paid or remote provider. Do not download models during translation.
Keep binding to loopback by default and prevent cross-origin browser requests
from triggering local inference. Treat model output strictly as untrusted text.

Expose a lightweight status check for setup feedback. The exact endpoint names,
error codes, timeout values, and concurrency mechanism are implementation-plan
decisions, with tests covering their chosen boundaries.

## Furigana

Generate readings locally using a maintained Japanese tokenizer and dictionary;
the proposed starting point is Fugashi with UniDic Lite. Validate Apple Silicon
installation and surface-form reading availability before fixing dependencies.
Use readings for the actual inflected surface, not dictionary-form pronunciations.
Render word-level ruby over kanji-containing tokens, with kana readings converted
to hiragana. Word-level annotation is acceptable; per-character reading alignment
is out of scope. Preserve all original text exactly when joining token surfaces.
Unknown readings must be omitted rather than invented, and reading-generation
failure must not discard a successful translation. Names and ambiguous readings
remain a documented limitation.

## Integration and setup

Preserve `uv run app.py` as the production entry point. Document the one-time
Ollama/model setup and Python dependencies. Install the approved model during
implementation and test actual inference if the runtime supports it. If an
Ollama upgrade or other material environment change is necessary, report that
specific dependency rather than silently altering the user's global setup.

Provide a documented development workflow with Vite proxying the API to the
Python service. Production static assets and API share the Python origin.
Rebuild and validate the bundled distribution so the existing launcher presents
the feature. Preserve KanjiVG licensing and bundled Jōyō assets.

Translation and readings work offline after setup. Existing non-Jōyō stroke
lookup may still require its pinned CDN; do not claim the entire app is offline.

## Non-goals

No handwriting grading, accounts, saved translations, speech, paid fallback,
training a model, automatic global Ollama upgrades, or guarantee of human-level
translation accuracy. No commits, pushes, deployment, or external publication.

## Completion evidence

- Existing and new JavaScript tests pass, including safe ruby rendering,
  kanji occurrence selection, no-kanji results, stale-request handling, errors,
  and preservation of the manual-input workflow.
- Python tests cover endpoint validation, local provider requests, failure
  mapping, bounded concurrency, reading preservation, and static serving.
- `npm run build`, `npm run validate:kanji`, and the Python test suite pass.
- Real local-model smoke tests cover ordinary sentences, an idiom, an ambiguous
  phrase, and a kana-only result where feasible. Record outputs and timings;
  distinguish observed quality from subjective preference and mocked tests.
- Browser checks cover translation, furigana, kanji selection/playback, loading
  and setup errors, keyboard use, and a narrow viewport.
- Independent requirement, quality, and final whole-change reviews approve.

## References

- https://ollama.com/library/translategemma — supported languages, model size,
  and the required prompt format.
- https://github.com/polm/fugashi — tokenizer and dictionary setup.
- Existing implementation: `app.py`, `src/main.js`, `src/app.js`, `src/ui.js`,
  `src/text.js`, `vite.config.js`, and `app_test.py`.

## Coordination

The installed profiled-subagent-driven-development skill specifies unavailable
`gpt-5.6-*` models. The user explicitly approved using the available Coder
gpt-6.1-terra/medium, Planner gpt-6-astra/xhigh, and Reviewer gpt-6-sol/high
profiles instead. The routing blocker is resolved.
This document lives under `docs/superpowers/plans/` because the controller's
write permissions are limited to planning and coordination artifacts there.
