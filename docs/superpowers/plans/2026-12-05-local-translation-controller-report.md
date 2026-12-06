# Local translation controller report

## Overall status: COMPLETED — implementation, evaluation, and reviews

Implementation resides on `codex/local-japanese-translation` in
`/Users/rarnold/.codex/worktrees/a4c5/kanji-stroke-order-tool`. User explicitly
authorized committing and pushing all changes. Original main is preserved.

## Task ledger

| Task | State | Owner/profile | Changed paths | Validation and verdict |
| --- | --- | --- | --- | --- |
| D1/P1 Design and plan | Accepted | Planner gpt-6-astra/xhigh; Reviewer gpt-6-sol/high | design, implementation, ledger documents | Builder and plan approved |
| T1 Local engine and readings | Accepted | backend_coder, Coder gpt-6.1-terra/medium | app.py/tests, translation.py/tests, readings.py/tests, pyproject.toml, uv.lock |31 Python; live tokenizer/model; requirements and quality approved after2 fixes |
| T2 Translation interface | Accepted | frontend_coder, Coder gpt-6.1-terra/medium | src/**, vite.config.js, README.md, dist/** |109 JS; build/assets; Firefox desktop/mobile/proxy; requirements and quality approved after1 fix |
| T3 Kanji outline spacing | Accepted | frontend_coder, same profile | src/styles.css, dist/** | Firefox desktop/375x812; build; requirements and quality approved |
| T4 Translation tone evaluation | Accepted | backend_coder, same profile | README.md, translation-tone-evaluation.md |91 live comparisons; no reliable improvement found; runtime unchanged |
| F1 Original whole-change review | Accepted | final_review, Reviewer gpt-6-sol/high | Read-only | Approve with nonblocking note |
| F2 Publication refresh review | Accepted | publication_final_review, Reviewer gpt-6-sol/high | Read-only | Approve with nonblocking P3 setup-status note |

## Dispatch record

User approved available named profiles instead of unavailable saved gpt-5.6
profiles: Planner gpt-6-astra/xhigh, Coder gpt-6.1-terra/medium, Reviewer
gpt-6-sol/high. Fresh dispatches use explicit approved model/effort and isolated
context. Controller authored coordination artifacts only; no silent fallback.
Original threads: design_check, implementation_plan, plan_review, backend_coder,
backend_requirements, backend_quality, frontend_coder, frontend_requirements,
frontend_quality, final_review. Follow-ups resumed original Coders and used
spacing_requirements, spacing_quality, tone_requirements, tone_quality.

## Progress record

Plan preapproved by user and independently reviewed. Backend review fixes covered
short provider bodies and oversized numeric Content-Length. Frontend fix covered
late SVG/timer races and padded English source tracking. Transient ENOSPC
recovered on retry without deleting data. Controller snapshots renamed to .txt
after Vitest discovered their old test-like filenames. Native Firefox recovered
browser verification when browser-host access was unavailable.

Spacing candidate1 widened outlines but still crossed ruby in Firefox; candidate2
raised readings with sufficient sentence line spacing and passed actual desktop
and mobile checks. Tone evaluation tested baseline plus five prompts and an
already-installed alternative model, preserving exact failures and successes.
No prompt/model change was adopted; the formal-tone problem remains. No additional
model downloads or paid services were used in this evaluation.

## Implemented outcome

English translates locally through Ollama TranslateGemma4B, with optional local
word-level furigana and ordered selectable kanji in the existing stroke player.
Manual Japanese entry, error preservation, stale-request protection, repeated
kanji occurrences, and kana-only clearing are covered. Python serves API and
bundled assets; Vite proxies development API calls. Initial authorized model
download was approximately3.3GB. Translated kanji buttons now have roomier
padding and a visible gap below their furigana.

## Verification evidence

- `npm test`:109/109 PASS,11files, rerun after final CSS.
- `uv run python -m unittest discover -p '*_test.py' -v`:31/31 PASS, rerun after final CSS.
- `npm run build`:PASS after final CSS; includes asset validation.
- `npm run validate:build`:PASS, rerun by controller; assets and license valid.
- `npm run validate:kanji`:PASS,2,136 Jōyō SVGs from r20250816.
- `git diff --check`:PASS.
- Native dictionary and5 original live translations verified; see local-translation-verification.md.
- Firefox desktop/mobile: translation, ruby toggle, repeated kanji, playback, keyboard, manual takeover, edited source, kana-only clearing; injected-service missing-model/offline/reading-warning/recovery; actual Vite proxy.
- Follow-up Firefox spacing:375x812 at100% zoom and desktop; visible ruby gap and wrapping, toggle/selection passed. Other browser engines not visually tested.
- Tone investigation:91 recorded calls across13 inputs; all complete/nonempty. Four reproduction scripts compile. See [exact outputs, settings and limitations](2026-12-05-translation-tone-evaluation.md). Small subjective evaluation, no native-speaker or quantitative benchmark; deterministic trial settings differ from production.

## Review results

Original design/plan, requirements/quality with scoped re-reviews, and whole-change
review approved. Spacing requirements/quality approved. Tone requirements and quality approved;
final publication refresh approved with the same nonblocking P3 setup-status note.

## Residual risks or decisions

Overly formal translations remain: tested alternatives were inconsistent and
sometimes lost meaning, so baseline retained. Dictionary readings can be
contextually imperfect. Original final review noted P3: setup warning can remain
after fixing Ollama until page refresh. Six npm audit findings (3moderate/3high)
predate this feature. Disk was tight after the authorized initial model download;
no data deleted. No new decision needed for the authorized commit/push.

## Publication handoff

All child agents completed. Final publication reviewer independently reran
109 JavaScript and31 Python tests, build validation, all2,136 kanji checks, and
staged diff checks; all passed. No blocking findings remain. User authorized
commit/push to origin; final response records the published commit and remote
verification. No merge to main or deployment was requested or performed.
