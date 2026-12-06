# Local Translation Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking. The user selected subagent implementation with the approved available profiles; use the profiled workflow. The user preapproved the plan. Do not introduce another approval pause or make commits.

**Goal:** Translate English locally into Japanese, show reliable word-level furigana, and explore each kanji occurrence with the existing stroke player.

**Architecture:** Extend the Python launcher with a bounded JSON API backed exclusively by local Ollama and a local reading service. Add a translation coordinator and view beside the existing manual-input/player flow; send only translated kanji to the player. Keep original sentence text and reading annotations separate from stroke data.

**Tech Stack:** Python 3.10+, standard-library HTTP client/server, Fugashi with UniDic Lite after installation verification, Ollama `translategemma:4b`, vanilla JavaScript, Vite, Vitest/jsdom, unittest.

**Spec:** [2026-12-05-local-translation-design.md](2026-12-05-local-translation-design.md). Its draft-status sentence is superseded by the controller's explicit design approval and the user's plan preapproval.

## Global Constraints

- No paid APIs, API keys, subscriptions, or hosted translation fallbacks.
- No tone/context controls, editing pass, saved translations, or automatic model download during requests.
- Preserve `uv run app.py` as the production entry point and the existing manual Japanese behavior, including kana segmentation.
- Treat model output strictly as untrusted text. Reading failure must not discard successful translation; unknown readings are omitted.
- Preserve original translation spacing, punctuation, and Unicode text. Per-character reading alignment is out of scope.
- Preserve KanjiVG licensing and bundled Jōyō assets. Non-Jōyō stroke lookup can still use its existing pinned CDN.
- No commits, pushes, deployment, external publication, or automatic global Ollama upgrades. Dependency installation and the approximately 3.3 GB model download are already authorized.
- Execute in `/Users/rarnold/.codex/worktrees/a4c5/kanji-stroke-order-tool`, based on `ecacb9d55b464d2fe5db192d90f14e6ed467a7fe`; controller copies these coordination documents there. Deliver uncommitted work and verification evidence.

## Review Focus

- A late translation or stroke load after manual submission must never replace newer work; test both races in Task 2.
- Repeated/supplementary kanji, variation selectors, and token gaps must retain exact sentence text and distinct player indices; test Tasks 1 and 2.
- Inflected words and orthographic readings must use surface kana, not lemma or long-vowel pronunciation; test Task 1 with fake features and the installed dictionary.
- Missing setup, provider failures, and reading failures must preserve the last result and usable manual controls; test Tasks 1 and 2 separately.
- Cross-origin requests, oversized bodies, and occupied inference capacity must be rejected before inference; test Task 1 through actual loopback HTTP.

## Current-state map and file ownership

| Owner | Files/symbols | Responsibility |
| --- | --- | --- |
| Task 1 | `app.py`: `QuietStaticHandler`, `create_server`, `build_parser`; `app_test.py` | Add API routing/security while preserving static serving and launcher defaults. |
| Task 1 | New `translation.py`, `translation_test.py` | Provider prompt, bounded request, status, error mapping, single inference slot. |
| Task 1 | New `readings.py`, `readings_test.py`; `pyproject.toml`, `uv.lock` | Verified local dictionary, lossless surface tokens and readings. |
| Task 1 | New `docs/superpowers/plans/2026-12-05-local-translation-verification.md` | Record installation/model/runtime evidence; Task 2 appends only after Task 1 finishes. |
| Task 2 | New `src/translation.js`, `src/translation.test.js` | API client and request/result/player ownership coordinator. |
| Task 2 | New `src/translation-ui.js`, `src/translation-ui.test.js` | English form, setup/errors, ruby, occurrence controls. |
| Task 2 | `src/text.js`, `src/text.test.js`; `src/app.js`, `src/app.test.js` | Translated-kanji presentation mapping and explicit player clearing. |
| Task 2 | `src/main.js`, `src/main.test.js`; `src/ui.js`, `src/ui.test.js`; `src/styles.css` | Composition, separate form binding, accessible responsive integration. |
| Task 2 | `vite.config.js`, `README.md`, generated `dist/**` | Development API proxy, setup instructions, distributable build. |

`main.js` loads the Jōyō manifest, creates `createAppController`, and submits `今回`. `submit()` uses `segmentPhrase()` and deduplicates loading while retaining occurrence positions. Its generation already ignores stale SVG loads. `playerReducer` supports `replace-entries` with an empty array. `mountUI` clears the stage when active state changes, but currently binds `querySelector("form")`; make that selector explicit before adding another form. Keep `player.js`, KanjiVG loader/parser, vendored data, and package dependencies unchanged unless a demonstrated defect requires controller review.

## Fixed contracts and decisions

### JSON API

`POST /api/translate`, `Content-Type: application/json`, exact request shape `{"text":"English sentence"}`. Reject additional fields, non-object JSON, invalid UTF-8, non-string text, and whitespace-only input. Trim only the English input; accept at most **500 Unicode code points** after trimming. Do not restrict English to ASCII.

Success is HTTP 200:

```json
{
  "source": "I went to school.",
  "japanese": "学校に行った。",
  "tokens": [
    {"surface": "学校", "reading": "がっこう"},
    {"surface": "に", "reading": "に"},
    {"surface": "行っ", "reading": "いっ"},
    {"surface": "た", "reading": "た"},
    {"surface": "。", "reading": null}
  ],
  "warnings": []
}
```

Tokenization in the example is illustrative; the invariant is `tokens.map(t => t.surface).join("") === japanese`. Each surface is nonempty. A reading is hiragana/long-vowel marks or null; kana-only tokens may carry readings but never receive ruby. Reading failure returns one unannotated token containing the complete Japanese text and `warnings: ["readings-unavailable"]`. Unknown individual readings are null without inventing a replacement.

`GET /api/status` never performs inference or downloads. HTTP 200 body: `{model: "translategemma:4b", ready: boolean, ollama: "ready"|"unavailable"|"model-missing"|"error", readings: "ready"|"unavailable"}`. `ready` means the model is available; readings can degrade independently. Query only local `/api/tags`, with a **2 second** timeout. A status failure must not permanently disable retrying translation.

Errors have `{error: {code: string, message: string}}`, using fixed actionable copy without provider response dumps, submitted text, or stack traces:

| HTTP | Code | Meaning/action |
| --- | --- | --- |
| 400 | `invalid-request` | Invalid shape/encoding/text; correct the sentence. |
| 411 / 413 / 415 | `length-required` / `request-too-large` / `unsupported-media-type` | Invalid body framing, body above 8,192 bytes or text above 500 code points, wrong content type. |
| 403 | `forbidden-origin` | API request failed the local browser/host checks below. |
| 404 / 405 | `not-found` / `method-not-allowed` | Unknown API route or unsupported API method. |
| 503 | `busy` | Another inference is running; retry after it finishes. |
| 503 | `ollama-unavailable` | Start Ollama locally. |
| 503 | `model-missing` | Run `ollama pull translategemma:4b` once. |
| 504 | `translation-timeout` | Local inference exceeded its timeout; retry. |
| 502 | `invalid-response` | Empty, malformed, incomplete, truncated, or oversized provider output. |
| 502 | `inference-failed` | Other provider HTTP/runtime failure; inspect local Ollama. |

### Provider, bounds, and browser isolation

- Hard-code server-side `OLLAMA_BASE_URL = "http://127.0.0.1:11434"` and `MODEL = "translategemma:4b"`; no browser override or new provider configuration UI.
- `build_prompt(text: str) -> str` instantiates the **Prompt Format** template in the [official model guide](https://ollama.com/library/translategemma#prompt-guide), substituting `English`, `en`, `Japanese`, `ja`, and the submitted text. Preserve its two instructional lines and **two empty lines** before the text: the second instruction and source are separated by `\n\n\n`. Do not use the page's generic “Hello!” API example, add a system message, or paraphrase the template.
- POST `/api/chat`: exactly one user message, `stream: false`, `options: {num_ctx: 4096, num_predict: 768}`. Use a **120 second** HTTP timeout, maximum **65,536 response bytes**, and maximum **2,000 Japanese Unicode code points**. Require `done: true`, a nonempty string `message.content`, and no length-limit finish reason. Preserve content unchanged after validation. These are conservative sentence-sized implementation bounds, not quality guarantees. The [chat API](https://docs.ollama.com/api/chat) defines the message and completion fields; [tags](https://docs.ollama.com/api/tags) supplies installed model names.
- Use a standard-library transport with environment proxies disabled and redirects disabled. Only the two fixed local paths above may be contacted. Map model-not-found responses distinctly; do not turn every 404 into model missing without checking the local model inventory/error.
- One shared nonblocking semaphore per server covers provider inference and reading generation. Busy returns immediately without creating a queued inference. Release in `finally` on every exit. A disconnected browser may leave the bounded local inference finishing; UI abort is not a promise to cancel Ollama execution.
- API callers must have a loopback peer and a `Host` naming `localhost`, `127.0.0.1`, or `[::1]` with the server's actual port. If present, `Origin` must equal that validated HTTP origin or the explicitly configured development origin. Reject `Origin: null` and `Sec-Fetch-Site: cross-site`; allow absent Origin for local CLI clients. No permissive CORS or successful preflight route.
- Add optional `--dev-origin http://127.0.0.1:5173`, accepting only an HTTP loopback origin without credentials/path/query. Default is absent. Vite binds `127.0.0.1:5173` with `strictPort: true` and proxies `/api` to `http://127.0.0.1:8765` with `changeOrigin: true`; preserve the browser Origin header.
- Require one valid Content-Length, reject Transfer-Encoding, bound request reads, and give inbound reads a **5 second** socket timeout. API responses include JSON content type, Content-Length, and `Cache-Control: no-store`. Static routes retain current behavior; existing non-loopback `--host` remains a static-serving option, not permission for remote API inference.

### Reading and frontend interfaces

- `readings.py`: `ReadingService(tagger_factory=None)` exposes `available: bool` and `annotate(text: str) -> tuple[list[dict], list[str]]` (tokens, warnings). Lazily import/initialize Fugashi with explicit `unidic_lite.DICDIR`; catch setup failure without preventing static startup. Serialize actual tokenization within the translation slot.
- `translation.py`: `TranslationError` exposes `code`, `status`, `message`; `TranslationService(readings=None, opener=None)` exposes `status() -> dict` and `translate(text: str) -> dict`. Inject the transport/reading service for deterministic tests; normal construction always uses the fixed local transport. `app.create_server(dist, host, port, *, translation_service=None, dev_origin=None)` preserves existing callers.
- `src/text.js`: add `isKanji(glyph)` using `/[\p{Unified_Ideograph}\u3007]/u`, and `prepareTranslation(tokens) -> {kanji: string[], tokens: {surface, reading, parts: {text, occurrenceIndex: number|null}[]}[]}`. Iterate code points, assign consecutive indices to each kanji occurrence, and preserve every other character as text. Do not normalize displayed surfaces or reuse manual `segmentPhrase` to filter translated text.
- `createAppController` adds synchronous `clear(): void`: increment load generation, stop the timer, and dispatch `replace-entries` with `[]`. Keep `submit("")` validation unchanged.
- `src/translation.js`: `createTranslationApi({fetchImpl = fetch} = {})` returns `status({signal} = {})` and `translate(text, {signal} = {})`, using `./api/status` and `./api/translate`. Validate response shape, source match, reading types, and lossless surface joining before acceptance. `createTranslationController({player, api, onChange})` returns `submit(text)`, `setSource(text)`, `manualSubmitted()`, `select(index)`, `checkStatus()`, `getState()`, and `dispose()`.
- Translation state: `{pending: boolean, error: string, result: null|TranslationResult, sourceEdited: boolean, active: boolean, status: null|StatusResult}`. Keep editor text internally for source comparison; keep furigana visibility in the view. `active` means the displayed result owns the current player entries. All request, status, and teardown continuations have generation/disposal guards; use AbortController for superseded requests.
- `mountTranslationUI(root, {onTranslate, onSourceEdit, onSelect})` returns `render(translationState)`, `renderPlayer(playerState)`, and `destroy()`. `mountUI` exposes `translationRoot`; `main.js` composes both views and controllers. Translation view never calls the player directly.

## Task ledger

### Task 1: Local translation and lossless reading API

**Dependencies:** none; isolated worktree exists. **Ownership:** Task 1 files in the table only. **Consumes:** approved design and fixed contracts above. **Produces:** tested `TranslationService`, `ReadingService`, injectable HTTP API, locked Python dependencies, model/setup evidence. Do not edit frontend files.

- [ ] **1. Verify the proposed reading dependency before fixing it.** In the worktree, run `uv run --with 'fugashi[unidic-lite]' python -c 'from fugashi import Tagger; t=Tagger(); print([(w.surface, w.feature.kana, w.feature.lemma) for w in t("学校に行った。食べました。")])'`. Confirm native Apple Silicon installation and actual `feature.kana` surface data. Record package versions and observed token surfaces/readings in the verification artifact. If this requires a global package/tool change or `kana` is unavailable, report the specific blocker; do not silently swap tokenizer or pronunciation field. After success, run `uv add 'fugashi[unidic-lite]'` and retain `uv.lock`.

- [ ] **2. Write failing reading tests in `readings_test.py`.** Inject token nodes to assert `学校` with `kana="ガッコウ"`, `pron="ガッコー"` yields `がっこう`; `行っ` with `kana="イッ"`, lemma `行く` yields `いっ`; unknown/missing/`*`/non-kana readings become null. Assert exact reconstruction of `"  学校\nに　行った。𠮷 葛\U000E0100"`, including skipped gaps and trailing text. A thrown tokenizer error or unalignable surface yields the whole original text with the warning. Run `uv run python -m unittest readings_test -v` and confirm failure for missing implementation.

- [ ] **3. Implement `ReadingService` in `readings.py`.** Consume surface `feature.kana`, never lemma, `kanaBase`, `pronBase`, or `pron`. Convert reading katakana to hiragana (normalization permitted only for readings); reject readings outside hiragana/long-vowel marks. Preserve tokenizer-skipped gaps as null-reading tokens by locating each surface from a monotonically advancing source cursor, then append trailing source text. Omit unknown-node readings. Any inconsistent alignment fails closed to the single-token warning result. Run the reading tests, including a real dictionary assertion that reconstructed surfaces equal the input and the installed dictionary gives `学校 -> がっこう` and inflected `行っ -> いっ`.

- [ ] **4. Write failing provider and HTTP tests in `translation_test.py` and `app_test.py`.** Assert exact one-user-message prompt/template substitutions and three newlines before source; fixed URL/model/settings; stream false; no redirects/proxies; timeout/byte/output caps; `/api/tags` status without chat. Assert every error row, malformed/truncated responses, missing model versus unreachable service, and successful text surviving reading failure. Through an ephemeral loopback server, test Unicode length 500/501, body 8,192/8,193, invalid JSON/types/extra provider fields, content type/framing, foreign Host/Origin, null Origin, explicit development origin, and absent-Origin CLI. Hold a fake inference with threading Events: the second request returns busy without calling its transport; release/error frees the slot for the next request. Assert existing static/CLI tests still apply. Run `uv run python -m unittest app_test translation_test -v` and confirm the new assertions fail for absent behavior.

- [ ] **5. Implement `translation.py` and the API routes in `app.py`.** Use the fixed interfaces/bounds above, a shared service per server, JSON errors for API paths, and `super().do_GET()` for static files. Keep reading initialization failure isolated from launcher/static use. Bound request/provider reads before decoding; catch and map transport failures without leaking internals. Run `uv run python -m unittest discover -p '*_test.py' -v`; all old and new tests must pass with fake provider calls and no model/network dependence.

- [ ] **6. Exercise the authorized local model and record evidence.** Run `ollama pull translategemma:4b`; use nonblocking process polling and progress updates. Do not upgrade Ollama automatically if it reports incompatibility. Start `uv run app.py --no-browser --port 8765`, check `/api/status`, then POST ordinary sentences (`I left my umbrella on the train.`, `Could you help me find the station?`), an idiom (`That exam was a piece of cake.`), ambiguity (`I saw her duck.`), and a likely kana-only greeting (`Hello!`). Record exact inputs, outputs, elapsed seconds, warnings, model/version, and whether meaning, idiom handling, and ambiguity are plausible. Do not require exact model wording, invent a reference translation, or claim native-speaker review. Validate token joining/readings on each result. If greeting contains kanji, record that and retain deterministic no-kanji frontend coverage. Stop only servers started for this check. Report concrete quality/runtime failures to the controller before the dependent task; successful mock tests alone are insufficient acceptance.

**Acceptance evidence:** complete Python suite; true native tokenizer surface readings; live local status and model outputs/timings; original static launcher tests passing. The verification artifact distinguishes actual observations from unit fixtures and remaining model limitations.

### Task 2: Translation UI, player integration, setup, and distribution

**Dependencies:** Task 1 passes its requirement/quality gate and exposes the fixed contract. **Ownership:** Task 2 files in the table; append to the verification artifact sequentially. **Consumes:** Task 1 API and existing player. **Produces:** complete user flow, setup documentation, tested production build. No backend-contract changes without returning the concrete gap to the controller.

- [ ] **1. Install existing JS dependencies and add failing mapping/clear tests.** Run `npm ci` (Vitest is not currently installed). In `src/text.test.js`, assert `prepareTranslation([{surface:"今かな今、𠮟葛\u{E0100}", reading:null}]).kanji` equals `["今","今","𠮟","葛"]`, occurrence indices are `[0,1,2,3]`, and concatenated parts equal the original surface. Assert kana-only gives no kanji and manual `segmentPhrase("学ぶ")` still includes `ぶ`. In `src/app.test.js`, clear a playing/partially loading phrase, resolve the old load, and assert empty entries, stopped playback, no timer resurrection, and no late repopulation. Keep the existing invalid manual submit test. Run `npm test -- src/text.test.js src/app.test.js` and confirm new behavior fails.

- [ ] **2. Implement the mapping helpers and `clear()` in their existing modules.** Keep occurrence numbering independent of loader deduplication. Reuse the existing reducer's empty `replace-entries` state. Run the same focused tests; preserve all existing assertions.

- [ ] **3. Add failing API/coordinator tests in `src/translation.test.js`.** With deferred fetch/player promises, assert A cannot overwrite B even if A ignores abort; a manual submission invalidates A before manual validation; disposal ignores all late responses; an edited English input retains result.source and sets sourceEdited. Errors and malformed successful responses preserve last result/player state. Success sends only the ordered kanji string to `player.submit`; kana-only calls `player.clear`, never empty `submit`. After manual submission, `active=false` and selecting old translated text does not call player.select. Status failure remains retryable. Run `npm test -- src/translation.test.js` and verify failure, then implement `createTranslationApi` and `createTranslationController` to satisfy those assertions.

- [ ] **4. Add failing view/composition tests in `src/translation-ui.test.js`, `src/ui.test.js`, and `src/main.test.js`.** Assert separate labeled forms, submitted source copy, loading/error/no-kanji/warning states, furigana toggle, and safe text-node rendering of source/model/reading strings containing `<img>` or `<script>`. Test word ruby spanning both kanji buttons of `学校`, while repeated `今` buttons select distinct occurrence indices. The base text excluding `rt` must exactly equal Japanese text, including whitespace. No kana or `rt` node is a stroke target. Native buttons are keyboard operable; ready/selected states track player state, loading/unavailable entries are disabled, and focus survives player ticks. Existing main tests' mock fetch accepts the new local status endpoint while retaining all static base-path/CDN assertions. Test manual input during translation, startup-manifest failure, and a no-kanji result clearing actual old SVG/marker/progress/character buttons. Run `npm test -- src/translation-ui.test.js src/ui.test.js src/main.test.js` and confirm new requirements fail.

- [ ] **5. Implement the view and composition in `src/translation-ui.js`, `src/ui.js`, `src/main.js`, and `src/styles.css`.** Mount an English textarea/Translate action, loading status, actionable setup/error text, and result with a checked-by-default furigana toggle. Keep inputs/manual controls available while translating; a new Translate submission supersedes the previous request. Display the immutable submitted English source; editing shows that the current text differs. On manual submission, retain the last translation as reference, label manual visualization active, and disable its occurrence controls until a new successful translation. Render ruby only for kanji-containing tokens with a known reading, using DOM creation/textContent; preserve whitespace with `white-space: pre-wrap`. The full word is the ruby base, with only its kanji characters as occurrence buttons. Player updates change button availability/pressed state without rebuilding/focus loss. Use `.phrase-form` explicitly for old submit/destroy handlers. Route every manual submit through `manualSubmitted()` before `player.submit()`. Route player onChange to both views and dispose both controllers/views on unload, including partial startup failure. Display `No kanji in this translation.` after clear; old errors/strokes must be gone. Run the focused JS suites and then `npm test`.

- [ ] **6. Add the development proxy and update `README.md`.** Document one-time local Ollama installation/start, `ollama pull translategemma:4b`, dependency/dictionary setup via uv, and `uv run app.py`. State sentence limits, variable inference time, word-level furigana and ambiguous/name-reading limitations, no paid fallback, and offline scope. Give two development terminals: `uv run app.py --no-browser --port 8765 --dev-origin http://127.0.0.1:5173` and `npm run dev`; pin Vite host/port/proxy as specified. Explain that standalone static hosting/`npm run preview` lacks the translation API; use the Python launcher for production translation. Preserve manual use when Ollama is unavailable. Do not instruct users to alter Ollama's global origins or upgrade it automatically.

- [ ] **7. Build and perform full verification.** Run `uv run python -m unittest discover -p '*_test.py' -v`, `npm test`, `npm run build`, and `npm run validate:kanji`; all must pass. `npm run build` already runs `validate-build`, so do not redundantly regenerate vendored data. Keep generated `dist/**` changes and confirm complete attribution remains in the bundle. Review the diff for unintended model/cache/dependency directories or unrelated edits.

- [ ] **8. Verify the running production UI and record the handoff.** Start the worktree launcher and exercise real translation, ruby toggle, repeated-kanji selection, playback, manual entry while inference is pending, and retry after an error. Check keyboard submission/focus and a ~375 px viewport with no horizontal overflow. Cover no-kanji, missing-model, unavailable-service, and reading-warning UI deterministically through browser request fixtures or an injected test service; do not remove the installed model or stop the user's Ollama daemon. Clearly label simulated cases. Also smoke-test the Vite-to-Python proxy using the documented commands. Append observations/screenshots where available and exact check outcomes to the verification artifact. Controller obtains independent requirement, quality, and final whole-change reviews, resolves material findings, and makes the uncommitted worktree deliverable available to the user without another approval pause.

**Acceptance evidence:** complete JS/Python suites; production build and kanji checks; real production translation; deterministic race/error/no-kanji proofs; browser keyboard/mobile proof; documented working development commands; independent reviews.

## Parallelization

Sequential: Task 1 implementation → requirement/quality gate → Task 2 implementation → requirement/quality gate → final whole-change review. Do not run parallel writers on `app.py`, interface definitions, the verification artifact, lockfiles, or generated `dist`. Within Task 1, an already-started model pull may run while unit tests/code work continues; it does not bypass the real-model acceptance gate.

## Risk and verification matrix

| Risk | Evidence / response |
| --- | --- |
| Apple Silicon dependency or UniDic field mismatch | Task 1 installation/feature probe before lockfile adoption; report incompatible environment rather than adding unapproved global tools. |
| Incorrect inflected/name reading | Surface-kana tests and real dictionary checks; unknown omission and documented ambiguity, no correctness guarantee for names. |
| Weak translation or unsupported runtime | Actual idiom/ambiguous/ordinary smoke outputs and timings; report evidence, no silent model switch or upgrade. |
| Local resource exhaustion or cross-site inference | Request/output/time/concurrency limits, Host/Origin/peer tests, fixed transport without proxies/redirects; no automatic retry loop. |
| Stale translation, repeated kanji mismatch, empty player retaining strokes | Generation tests, explicit occurrence indices, `clear()` load/timer tests, composed DOM checks. |
| Model text becoming markup / fragile keyboard flow | DOM-text tests, focused native buttons, stable per-player update rendering, actual browser verification. |
| Built artifact diverges from source | Build plus asset/license validator and production-launch browser check. |

No migration or data-retention change exists. Rollback is restoring the changed source/configuration and rebuilding the prior bundle in the isolated worktree; do not remove the user's shared Ollama models. No source sentences/results are persisted by the app or added to routine logs. Only explicit verification fixtures and their observed outputs enter the verification report.

## Evidence used and self-review

Inspected approved design; `app.py`, `app_test.py`, `pyproject.toml`, `package.json`, `vite.config.js`; frontend composition/controller/text/UI/test files, player reducer entry replacement, styles; `README.md`, `.gitignore`, and `scripts/validate-build.mjs`. Controller supplied the working Ollama endpoint, ARM64/16 GiB host, current model inventory, passing four-test Python baseline, missing JS dependencies, worktree creation, and authorization. Primary references: [TranslateGemma prompt](https://ollama.com/library/translategemma#prompt-guide), [chat](https://docs.ollama.com/api/chat), [tags](https://docs.ollama.com/api/tags), [Fugashi setup](https://github.com/polm/fugashi#installing-a-dictionary), and [UniDic Lite](https://github.com/polm/unidic-lite).

Planning does not establish installed ARM64 wheel compatibility, actual `feature.kana` values, model quality/timings, or browser correctness; Task 1/2 checks explicitly supply that evidence. These bounded implementation gates do not require further product choices unless an actual incompatible environment is found.

Self-review checks: every design requirement maps to Task 1 or 2; HTTP/JS property names and injected interfaces agree; the five review-focus failures have named tests; manual behavior and prior static tests remain explicit; no extra product controls, services, schema/migration, commits, or deployment were added.

**Open questions:** none.
