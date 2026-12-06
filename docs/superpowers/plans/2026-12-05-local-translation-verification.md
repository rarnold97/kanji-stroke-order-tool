# Local translation verification

Observed on macOS 15.5 arm64, CPython 3.14.3, Fugashi 1.5.2, UniDic Lite 1.0.8, Ollama 0.40.19. `uv run --with 'fugashi[unidic-lite]' python -c 'from fugashi import Tagger; t=Tagger(); print([(w.surface, w.feature.kana, w.feature.lemma) for w in t("学校に行った。食べました。")])'` succeeded natively and returned: 学校/ガッコウ/学校, に/ニ/に, 行っ/イッ/行く, た/タ/た, 。/empty/。, 食べ/タベ/食べる, まし/マシ/ます, た/タ/た, 。/empty/。. `uv add 'fugashi[unidic-lite]'` succeeded. `ollama pull translategemma:4b` downloaded and verified 3.3 GB successfully; no upgrade was performed.

A locally started `uv run app.py --no-browser --port 8765` returned status `{"model":"translategemma:4b","ready":true,"ollama":"ready","readings":"ready"}`. The following requests used the live API; time is wall-clock elapsed. All five returned no warnings and surfaces joined exactly to the translation. Readings were observed as hiragana or null; examples include 電車/でんしゃ, 傘/かさ, 手伝っ/てつだっ, 試験/しけん, 飛び退い/とびのい.

| Input | Actual output | Seconds |
| --- | --- | ---: |
| I left my umbrella on the train. | 電車の中で傘を置き忘れました。 | 10.73 |
| Could you help me find the station? | 駅を探すのを手伝っていただけますか？ | 0.86 |
| That exam was a piece of cake. | その試験は非常に簡単でした。 | 0.65 |
| I saw her duck. | 彼女が飛び退いたのを見た。 | 0.76 |
| Hello! | こんにちは！ | 0.44 |

The first two outputs plausibly convey their inputs. The idiom was interpreted as an easy exam, and the ambiguous sentence selected a woman moving aside; other meanings remain possible. The greeting contained no kanji. This is an informal plausibility check, not native-speaker review or a quality guarantee. The first timing includes cold model loading. The locally started server was stopped after testing.

## Frontend implementation verification

`npm ci` installed the locked dependencies; npm reported 6 existing audit findings (3 moderate, 3 high). The initial `npm test` baseline passed 93 tests in 9 files. The mapping/clear tests failed for their missing interfaces before implementation and then passed. The coordinator and view tests initially failed because their modules were absent; they now pass. Reading-status and startup-failure checks were also observed failing before their fixes.

Final checks: `uv run python -m unittest discover -p '*_test.py' -v` passed 31 tests; `npm test` passed 106 tests in 11 files; `npm run build` passed including asset/license validation; `npm run validate:kanji` validated 2,136 files. Tests include repeated and supplementary kanji mapping, superseded/manual/disposed requests, source trimming, reading and token validation, kana-only clearing, ruby focus/selection, degraded readings and model setup, and preservation of the original player.

With the documented Python and Vite commands running, `curl -sS http://127.0.0.1:8765/api/status` and `curl -sS -H 'Origin: http://127.0.0.1:5173' http://127.0.0.1:5173/api/status` both returned ready status. A live POST of `I went to school.` returned `私は学校へ行きました。` with aligned tokens and readings, no warnings. Browser access through the in-app automation host was unavailable; the controller performed Firefox production UI checks separately (see its browser report). Simulated failure and no-kanji checks are covered by JS tests, not claimed as live service failures. Filesystem temporarily returned ENOSPC during testing; retry succeeded without deleting data, with approximately 317 MiB available at handoff.
