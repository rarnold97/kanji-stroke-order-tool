# Translation register evaluation — 2026-12-05

## Method and limits

Ran installed `translategemma:4b` model ID `c49d986b0764` with Ollama 0.40.19 on macOS arm64; 13 source sentences, baseline and four candidate instruction lines, 65 calls. `temperature: 0`, `seed: 42`, `num_ctx: 4096`, and `num_predict: 768` were used for each call, with sequential independent chats. Deterministic settings improve comparability but do not guarantee identical results across hardware or versions. Production currently does not set temperature or seed. All 65 responses were nonempty and ended `done: true`, `done_reason: stop`. No translation accuracy metric or native-speaker review was performed.

[Ollama’s model guide](https://ollama.com/library/translategemma#prompt-guide) specifies a single user message, the two instructional lines, and two blank lines before the text. Each candidate inserts one instruction line before the existing second instructional line; this is a deviation from the published exact template, not an officially validated register control. The source remains after the same two blank lines.

## Observations and recommendation

The two mild prompts did not reliably reduce formality. For the user’s Yu-Gi-Oh sentence every candidate returned `私は…大好きです` rather than an unambiguously casual plain-form translation, and it describes loving the game rather than explicitly playing it. Candidate C produced plain-form dinner, negation, idiom, weekend, and game outputs, but changed “I saw her duck” into seeing her try to hide something, omitted “attached” in the business request, and softened “expensive” to “a little expensive.” Its polite boss apology uses the literal address 上司 and the less formal ごめんなさい. Candidate D retained polite or honorific wording in several casual requests and produced the same softening on “expensive.” The baseline itself also has shortcomings: it drops “attached” and translates the ambiguous duck one way. These are subjective non-native observations, not authoritative judgments.

On this evidence, do not ship any tested candidate as a reliable fix: C changes some registers but does not solve the user's example and can change meaning, while the others show little consistent register improvement. No alternative was adopted without stronger evidence. Larger models were neither downloaded nor evaluated.

## Results

Rows show exact generated text. The model was not evaluated by matching a reference translation.

| English input | Baseline | A | B | C | D |
| --- | --- | --- | --- | --- | --- |
| I love playing yugioh trading card game | 私は遊戯王のトレーディングカードゲームをとても楽しんでいます。 | 私は遊戯王のトレーディングカードゲームが大好きです。 | 私は遊戯王のトレーディングカードゲームが大好きです。 | 私は遊戯王のトレーディングカードゲームが大好きです。 | 私は遊戯王のトレーディングカードゲームが大好きです。 |
| Do you want to grab dinner tonight? | 今夜、一緒に夕食でもどうですか？ | 今夜、一緒に夕食でもどうですか？ | 今夜、一緒に夕食でもどうですか？ | 今夜、一緒に夕食でもどう？ | 今夜、一緒に夕食でもどうですか？ |
| Can you help me with this? | この件について、私を助けていただけますか？ | この件について、私を助けていただけますか？ | これについて、手伝っていただけますか？ | これについて、手伝っていただけますか？ | これについて、手伝っていただけますか？ |
| I like coffee more than tea. | 私はコーヒーの方がお茶よりも好きです。 | 私はコーヒーの方がお茶よりも好きです。 | 私はコーヒーの方がお茶よりも好きです。 | 私はコーヒーの方がお茶よりも好きです。 | 私はコーヒーの方がお茶よりも好きです。 |
| I do not want to go today. | 今日、行きたくありません。 | 今日は行きたくないです。 | 今日は行きたくないです。 | 今日は行きたくない。 | 今日は行きたくないです。 |
| That exam was a piece of cake. | その試験は非常に簡単でした。 | その試験は、全く問題ありませんでした。 | その試験は、全く問題ありませんでした。 | その試験は、すごく簡単だった。 | その試験は、すごく簡単だった。 |
| I saw her duck. | 彼女が飛び退いたのを見た。 | 彼女が飛び退いたのを見た。 | 彼女が飛び退いたのを見た。 | 彼女が何かを隠そうとしていたのを見た。 | 彼女が飛び退いたのを見た。 |
| I forgot my umbrella on the train. | 電車に乗っているときに、傘を忘れてしまった。 | 電車に乗っているときに、傘を忘れてしまった。 | 電車に乗っているときに、傘を忘れてしまった。 | 電車に乗っているときに、傘を忘れてしまった。 | 電車に乗っているときに、傘を忘れてしまった。 |
| Hey, long time no see! | やあ、久しぶり！ | 久しぶり！ | 久しぶり！ | 久しぶり！ | 久しぶり！ |
| What are you doing this weekend? | 週末は何をされる予定ですか？ | 今週末は何をされる予定ですか？ | 今週末、何か予定はありますか？ | 今週末、何か予定ある？ | 週末は何をしますか？ |
| I am sorry, boss. I missed the deadline. | 申し訳ありません、上司。締め切りに間に合いませんでした。 | ごめんなさい、上司。締め切りに間に合いませんでした。 | ごめんなさい、上司。締め切りを過ぎてしまいました。 | ごめんなさい、上司。締め切りを過ぎてしまいました。 | ごめんなさい、上司。締め切りに間に合いませんでした。 |
| Could you please review the attached proposal by Friday? | つきましては、提案書を金曜日までにご確認いただけますでしょうか。 | つきましては、金曜日までに添付の提案書をご確認いただけますでしょうか。 | つきましては、金曜日までに添付の提案書をご確認いただけますでしょうか。 | 提案書を金曜までに確認していただけますでしょうか？ | つきましては、金曜日までに添付の提案書をご確認いただけますでしょうか。 |
| I think this game is fun, but it is expensive. | このゲームは面白いと思いますが、値段が高いと感じます。 | このゲームは面白いと思いますが、少し高価なようです。 | このゲームは面白いと思いますが、少し高価なようです。 | このゲームは面白いと思うけど、ちょっと高いな。 | このゲームは面白いと思うけど、ちょっと高いな。 |

## Reproduction

From the worktree with Ollama running and the model already installed, run the following two scripts from the project root. Each prints one JSON record per call, including elapsed seconds and completion status. They use the baseline `build_prompt` as it existed during this evaluation.

```bash
PYTHONPATH=. uv run python - <<'PY'
import json,time,urllib.request
from translation import build_prompt
cases=['I love playing yugioh trading card game','Do you want to grab dinner tonight?','Can you help me with this?','I like coffee more than tea.','I do not want to go today.','That exam was a piece of cake.','I saw her duck.','I forgot my umbrella on the train.','Hey, long time no see!','What are you doing this weekend?','I am sorry, boss. I missed the deadline.','Could you please review the attached proposal by Friday?','I think this game is fun, but it is expensive.']
guides={'baseline':'','candidate_a':'Use natural everyday conversational Japanese when the source is casual. Preserve the source meaning and relationship; use polite or formal Japanese when the context calls for it. Avoid unnecessary pronouns, exaggerated slang, and added details.', 'candidate_b':'Match the source register: default to natural casual Japanese for everyday conversation, but retain polite or formal language when the source or relationship requires it. Do not add slang, explicit subjects, or information absent from the source.'}
for text in cases:
 for name,guide in guides.items():
  prompt=build_prompt(text)
  if guide: prompt=prompt.replace('\nProduce only', '\n'+guide+'\nProduce only',1)
  payload={'model':'translategemma:4b','messages':[{'role':'user','content':prompt}],'stream':False,'options':{'num_ctx':4096,'num_predict':768,'temperature':0,'seed':42}}
  req=urllib.request.Request('http://127.0.0.1:11434/api/chat',data=json.dumps(payload).encode(),headers={'Content-Type':'application/json'})
  start=time.monotonic()
  try:
   with urllib.request.urlopen(req,timeout=120) as response: result=json.load(response)
   entry={'case':text,'variant':name,'output':result.get('message',{}).get('content'),'done':result.get('done'),'done_reason':result.get('done_reason'),'seconds':round(time.monotonic()-start,2)}
  except Exception as e: entry={'case':text,'variant':name,'error':repr(e),'seconds':round(time.monotonic()-start,2)}
  print(json.dumps(entry,ensure_ascii=False),flush=True)
PY
PYTHONPATH=. uv run python - <<'PY'
import json,time,urllib.request
from translation import build_prompt
cases=['I love playing yugioh trading card game','Do you want to grab dinner tonight?','Can you help me with this?','I like coffee more than tea.','I do not want to go today.','That exam was a piece of cake.','I saw her duck.','I forgot my umbrella on the train.','Hey, long time no see!','What are you doing this weekend?','I am sorry, boss. I missed the deadline.','Could you please review the attached proposal by Friday?','I think this game is fun, but it is expensive.']
guides={'candidate_c':'For ordinary casual conversation, use plain-form Japanese (だ・る style), not です・ます or honorific speech. Keep polite or formal speech only when the source or relationship clearly requires it. Preserve meaning; omit unnecessary pronouns and do not add slang.', 'candidate_d':'日常会話では自然な常体（だ・る調）で訳し、不要な主語や敬語を避けてください。上司やビジネスなど丁寧さが必要な文脈では丁寧語を保ち、意味や情報を変えず、俗語を追加しないでください。'}
for text in cases:
 for name,guide in guides.items():
  prompt=build_prompt(text)
  if guide: prompt=prompt.replace('\nProduce only', '\n'+guide+'\nProduce only',1)
  payload={'model':'translategemma:4b','messages':[{'role':'user','content':prompt}],'stream':False,'options':{'num_ctx':4096,'num_predict':768,'temperature':0,'seed':42}}
  req=urllib.request.Request('http://127.0.0.1:11434/api/chat',data=json.dumps(payload).encode(),headers={'Content-Type':'application/json'})
  start=time.monotonic()
  try:
   with urllib.request.urlopen(req,timeout=120) as response: result=json.load(response)
   entry={'case':text,'variant':name,'output':result.get('message',{}).get('content'),'done':result.get('done'),'done_reason':result.get('done_reason'),'seconds':round(time.monotonic()-start,2)}
  except Exception as e: entry={'case':text,'variant':name,'error':repr(e),'seconds':round(time.monotonic()-start,2)}
  print(json.dumps(entry,ensure_ascii=False),flush=True)
PY
```

## Raw records

```jsonl
{"case": "I love playing yugioh trading card game", "variant": "baseline", "output": "私は遊戯王のトレーディングカードゲームをとても楽しんでいます。", "done": true, "done_reason": "stop", "seconds": 0.84}
{"case": "I love playing yugioh trading card game", "variant": "candidate_a", "output": "私は遊戯王のトレーディングカードゲームが大好きです。", "done": true, "done_reason": "stop", "seconds": 1.0}
{"case": "I love playing yugioh trading card game", "variant": "candidate_b", "output": "私は遊戯王のトレーディングカードゲームが大好きです。", "done": true, "done_reason": "stop", "seconds": 1.02}
{"case": "Do you want to grab dinner tonight?", "variant": "baseline", "output": "今夜、一緒に夕食でもどうですか？", "done": true, "done_reason": "stop", "seconds": 0.78}
{"case": "Do you want to grab dinner tonight?", "variant": "candidate_a", "output": "今夜、一緒に夕食でもどうですか？", "done": true, "done_reason": "stop", "seconds": 0.88}
{"case": "Do you want to grab dinner tonight?", "variant": "candidate_b", "output": "今夜、一緒に夕食でもどうですか？", "done": true, "done_reason": "stop", "seconds": 0.88}
{"case": "Can you help me with this?", "variant": "baseline", "output": "この件について、私を助けていただけますか？", "done": true, "done_reason": "stop", "seconds": 0.85}
{"case": "Can you help me with this?", "variant": "candidate_a", "output": "この件について、私を助けていただけますか？", "done": true, "done_reason": "stop", "seconds": 0.93}
{"case": "Can you help me with this?", "variant": "candidate_b", "output": "これについて、手伝っていただけますか？", "done": true, "done_reason": "stop", "seconds": 0.87}
{"case": "I like coffee more than tea.", "variant": "baseline", "output": "私はコーヒーの方がお茶よりも好きです。", "done": true, "done_reason": "stop", "seconds": 0.74}
{"case": "I like coffee more than tea.", "variant": "candidate_a", "output": "私はコーヒーの方がお茶よりも好きです。", "done": true, "done_reason": "stop", "seconds": 0.83}
{"case": "I like coffee more than tea.", "variant": "candidate_b", "output": "私はコーヒーの方がお茶よりも好きです。", "done": true, "done_reason": "stop", "seconds": 0.82}
{"case": "I do not want to go today.", "variant": "baseline", "output": "今日、行きたくありません。", "done": true, "done_reason": "stop", "seconds": 0.65}
{"case": "I do not want to go today.", "variant": "candidate_a", "output": "今日は行きたくないです。", "done": true, "done_reason": "stop", "seconds": 0.69}
{"case": "I do not want to go today.", "variant": "candidate_b", "output": "今日は行きたくないです。", "done": true, "done_reason": "stop", "seconds": 0.69}
{"case": "That exam was a piece of cake.", "variant": "baseline", "output": "その試験は非常に簡単でした。", "done": true, "done_reason": "stop", "seconds": 0.64}
{"case": "That exam was a piece of cake.", "variant": "candidate_a", "output": "その試験は、全く問題ありませんでした。", "done": true, "done_reason": "stop", "seconds": 0.82}
{"case": "That exam was a piece of cake.", "variant": "candidate_b", "output": "その試験は、全く問題ありませんでした。", "done": true, "done_reason": "stop", "seconds": 0.83}
{"case": "I saw her duck.", "variant": "baseline", "output": "彼女が飛び退いたのを見た。", "done": true, "done_reason": "stop", "seconds": 0.7}
{"case": "I saw her duck.", "variant": "candidate_a", "output": "彼女が飛び退いたのを見た。", "done": true, "done_reason": "stop", "seconds": 0.78}
{"case": "I saw her duck.", "variant": "candidate_b", "output": "彼女が飛び退いたのを見た。", "done": true, "done_reason": "stop", "seconds": 0.78}
{"case": "I forgot my umbrella on the train.", "variant": "baseline", "output": "電車に乗っているときに、傘を忘れてしまった。", "done": true, "done_reason": "stop", "seconds": 0.84}
{"case": "I forgot my umbrella on the train.", "variant": "candidate_a", "output": "電車に乗っているときに、傘を忘れてしまった。", "done": true, "done_reason": "stop", "seconds": 0.92}
{"case": "I forgot my umbrella on the train.", "variant": "candidate_b", "output": "電車に乗っているときに、傘を忘れてしまった。", "done": true, "done_reason": "stop", "seconds": 0.92}
{"case": "Hey, long time no see!", "variant": "baseline", "output": "やあ、久しぶり！", "done": true, "done_reason": "stop", "seconds": 0.61}
{"case": "Hey, long time no see!", "variant": "candidate_a", "output": "久しぶり！", "done": true, "done_reason": "stop", "seconds": 0.55}
{"case": "Hey, long time no see!", "variant": "candidate_b", "output": "久しぶり！", "done": true, "done_reason": "stop", "seconds": 0.54}
{"case": "What are you doing this weekend?", "variant": "baseline", "output": "週末は何をされる予定ですか？", "done": true, "done_reason": "stop", "seconds": 0.65}
{"case": "What are you doing this weekend?", "variant": "candidate_a", "output": "今週末は何をされる予定ですか？", "done": true, "done_reason": "stop", "seconds": 0.78}
{"case": "What are you doing this weekend?", "variant": "candidate_b", "output": "今週末、何か予定はありますか？", "done": true, "done_reason": "stop", "seconds": 0.82}
{"case": "I am sorry, boss. I missed the deadline.", "variant": "baseline", "output": "申し訳ありません、上司。締め切りに間に合いませんでした。", "done": true, "done_reason": "stop", "seconds": 0.98}
{"case": "I am sorry, boss. I missed the deadline.", "variant": "candidate_a", "output": "ごめんなさい、上司。締め切りに間に合いませんでした。", "done": true, "done_reason": "stop", "seconds": 1.11}
{"case": "I am sorry, boss. I missed the deadline.", "variant": "candidate_b", "output": "ごめんなさい、上司。締め切りを過ぎてしまいました。", "done": true, "done_reason": "stop", "seconds": 1.11}
{"case": "Could you please review the attached proposal by Friday?", "variant": "baseline", "output": "つきましては、提案書を金曜日までにご確認いただけますでしょうか。", "done": true, "done_reason": "stop", "seconds": 0.99}
{"case": "Could you please review the attached proposal by Friday?", "variant": "candidate_a", "output": "つきましては、金曜日までに添付の提案書をご確認いただけますでしょうか。", "done": true, "done_reason": "stop", "seconds": 1.13}
{"case": "Could you please review the attached proposal by Friday?", "variant": "candidate_b", "output": "つきましては、金曜日までに添付の提案書をご確認いただけますでしょうか。", "done": true, "done_reason": "stop", "seconds": 1.12}
{"case": "I think this game is fun, but it is expensive.", "variant": "baseline", "output": "このゲームは面白いと思いますが、値段が高いと感じます。", "done": true, "done_reason": "stop", "seconds": 0.85}
{"case": "I think this game is fun, but it is expensive.", "variant": "candidate_a", "output": "このゲームは面白いと思いますが、少し高価なようです。", "done": true, "done_reason": "stop", "seconds": 0.97}
{"case": "I think this game is fun, but it is expensive.", "variant": "candidate_b", "output": "このゲームは面白いと思いますが、少し高価なようです。", "done": true, "done_reason": "stop", "seconds": 1.19}
{"case": "I love playing yugioh trading card game", "variant": "candidate_c", "output": "私は遊戯王のトレーディングカードゲームが大好きです。", "done": true, "done_reason": "stop", "seconds": 1.11}
{"case": "I love playing yugioh trading card game", "variant": "candidate_d", "output": "私は遊戯王のトレーディングカードゲームが大好きです。", "done": true, "done_reason": "stop", "seconds": 1.07}
{"case": "Do you want to grab dinner tonight?", "variant": "candidate_c", "output": "今夜、一緒に夕食でもどう？", "done": true, "done_reason": "stop", "seconds": 0.9}
{"case": "Do you want to grab dinner tonight?", "variant": "candidate_d", "output": "今夜、一緒に夕食でもどうですか？", "done": true, "done_reason": "stop", "seconds": 0.96}
{"case": "Can you help me with this?", "variant": "candidate_c", "output": "これについて、手伝っていただけますか？", "done": true, "done_reason": "stop", "seconds": 0.95}
{"case": "Can you help me with this?", "variant": "candidate_d", "output": "これについて、手伝っていただけますか？", "done": true, "done_reason": "stop", "seconds": 0.95}
{"case": "I like coffee more than tea.", "variant": "candidate_c", "output": "私はコーヒーの方がお茶よりも好きです。", "done": true, "done_reason": "stop", "seconds": 0.91}
{"case": "I like coffee more than tea.", "variant": "candidate_d", "output": "私はコーヒーの方がお茶よりも好きです。", "done": true, "done_reason": "stop", "seconds": 0.97}
{"case": "I do not want to go today.", "variant": "candidate_c", "output": "今日は行きたくない。", "done": true, "done_reason": "stop", "seconds": 0.73}
{"case": "I do not want to go today.", "variant": "candidate_d", "output": "今日は行きたくないです。", "done": true, "done_reason": "stop", "seconds": 0.79}
{"case": "That exam was a piece of cake.", "variant": "candidate_c", "output": "その試験は、すごく簡単だった。", "done": true, "done_reason": "stop", "seconds": 0.87}
{"case": "That exam was a piece of cake.", "variant": "candidate_d", "output": "その試験は、すごく簡単だった。", "done": true, "done_reason": "stop", "seconds": 0.87}
{"case": "I saw her duck.", "variant": "candidate_c", "output": "彼女が何かを隠そうとしていたのを見た。", "done": true, "done_reason": "stop", "seconds": 1.0}
{"case": "I saw her duck.", "variant": "candidate_d", "output": "彼女が飛び退いたのを見た。", "done": true, "done_reason": "stop", "seconds": 0.86}
{"case": "I forgot my umbrella on the train.", "variant": "candidate_c", "output": "電車に乗っているときに、傘を忘れてしまった。", "done": true, "done_reason": "stop", "seconds": 1.01}
{"case": "I forgot my umbrella on the train.", "variant": "candidate_d", "output": "電車に乗っているときに、傘を忘れてしまった。", "done": true, "done_reason": "stop", "seconds": 1.0}
{"case": "Hey, long time no see!", "variant": "candidate_c", "output": "久しぶり！", "done": true, "done_reason": "stop", "seconds": 0.63}
{"case": "Hey, long time no see!", "variant": "candidate_d", "output": "久しぶり！", "done": true, "done_reason": "stop", "seconds": 0.63}
{"case": "What are you doing this weekend?", "variant": "candidate_c", "output": "今週末、何か予定ある？", "done": true, "done_reason": "stop", "seconds": 0.83}
{"case": "What are you doing this weekend?", "variant": "candidate_d", "output": "週末は何をしますか？", "done": true, "done_reason": "stop", "seconds": 0.8}
{"case": "I am sorry, boss. I missed the deadline.", "variant": "candidate_c", "output": "ごめんなさい、上司。締め切りを過ぎてしまいました。", "done": true, "done_reason": "stop", "seconds": 1.19}
{"case": "I am sorry, boss. I missed the deadline.", "variant": "candidate_d", "output": "ごめんなさい、上司。締め切りに間に合いませんでした。", "done": true, "done_reason": "stop", "seconds": 1.21}
{"case": "Could you please review the attached proposal by Friday?", "variant": "candidate_c", "output": "提案書を金曜までに確認していただけますでしょうか？", "done": true, "done_reason": "stop", "seconds": 1.1}
{"case": "Could you please review the attached proposal by Friday?", "variant": "candidate_d", "output": "つきましては、金曜日までに添付の提案書をご確認いただけますでしょうか。", "done": true, "done_reason": "stop", "seconds": 1.24}
{"case": "I think this game is fun, but it is expensive.", "variant": "candidate_c", "output": "このゲームは面白いと思うけど、ちょっと高いな。", "done": true, "done_reason": "stop", "seconds": 1.02}
{"case": "I think this game is fun, but it is expensive.", "variant": "candidate_d", "output": "このゲームは面白いと思うけど、ちょっと高いな。", "done": true, "done_reason": "stop", "seconds": 1.0}
```

## Additional concise-prompt and installed-model comparison

Across the initial and additional experiments, 91 live calls were made. A final standalone prompt replaced the model guide template entirely, using one user message with a concise translation instruction and a clearly labeled source sentence. This intentionally departs from the official TranslateGemma prompt format. The same settings and 13 inputs were used with TranslateGemma 4B and the already-installed `nemotron-3-nano:4b` (ID `af872b2f353c`, 2.9 GB); `think: false` was sent for Nemotron and its returned `thinking` field was null for all responses. All 26 returned `done: true`, `done_reason: stop`, with nonempty text. Timing includes cold model swaps: TranslateGemma 0.55–0.93 s, Nemotron 4.53 s first request then 0.46–1.10 s. Hardware, caching and system load affect timings.

Neither setup warrants a switch based on this sample. The concise TranslateGemma output still used です and omitted playing for Yu-Gi-Oh; it dropped the tea comparison, treated the ambiguous duck as hiding something, and added a question to the greeting. Nemotron omitted the Yu-Gi-Oh name and weakened love to liking, rendered duck as diving, and remained polite on several casual examples. Its business request kept the attachment and formality; other cases show both useful and awkward output. These observations are subjective and not native-speaker validated; no automatic quality metric was used.

| English input | TranslateGemma concise | Nemotron concise |
| --- | --- | --- |
| I love playing yugioh trading card game | 遊戯王のカードゲームが大好きです。 | カードゲームをやるのが好きです。 |
| Do you want to grab dinner tonight? | 今夜、一緒にご飯でも食べませんか？ | 今夜は食事を一緒にする？ |
| Can you help me with this? | これ、手伝ってくれますか？ | この件、手伝ってもらえますか？ |
| I like coffee more than tea. | コーヒーの方が好きです。 | コーヒーがティーより好きです。 |
| I do not want to go today. | 今日は行きたくないです。 | 今日は行きたくないです。 |
| That exam was a piece of cake. | その試験は、すごく簡単だった。 | そのテストは簡単だった。 |
| I saw her duck. | 彼女が何かを隠したのを見た。 | 彼女が飛び込んだのを見た。 |
| I forgot my umbrella on the train. | 電車に乗ったときに、傘を忘れてしまった。 | 電車で傘を忘れました。 |
| Hey, long time no see! | 久しぶり、元気だった？ | 久しぶりだね！ |
| What are you doing this weekend? | 週末は何をしますか？ | この週末、何をしていますか？ |
| I am sorry, boss. I missed the deadline. | すみません、上司。締め切りに間に合いませんでした。 | すみません、お世話になっております。期限を守れなかったです。 |
| Could you please review the attached proposal by Friday? | 金曜までに、添付の提案書を見てもらえますか？ | 添付の提案を金曜までにご確認いただけますか？ |
| I think this game is fun, but it is expensive. | このゲームは面白いけど、ちょっと高いな。 | このゲームは面白いけど、高いです。 |

The complete scripts for both comparisons follow. Run from the project root with the listed installed models; no download is performed.

```bash
PYTHONPATH=. uv run python - <<'PY'
import json,time,urllib.request
from translation import build_prompt
cases=['I love playing yugioh trading card game','Do you want to grab dinner tonight?','Can you help me with this?','I like coffee more than tea.','I do not want to go today.','That exam was a piece of cake.','I saw her duck.','I forgot my umbrella on the train.','Hey, long time no see!','What are you doing this weekend?','I am sorry, boss. I missed the deadline.','Could you please review the attached proposal by Friday?','I think this game is fun, but it is expensive.']
guides={'concise':''}
for text in cases:
 for name,guide in guides.items():
  prompt=('Translate the English sentence into natural Japanese. For everyday conversation, use natural plain conversational Japanese; retain polite language when the source or business context requires it. Preserve the meaning, avoid unnecessary pronouns, and do not add context, slang, or commentary. Output only the translation.\n\nEnglish sentence:\n'+text)
  payload={'model':'translategemma:4b','messages':[{'role':'user','content':prompt}],'stream':False,'options':{'num_ctx':4096,'num_predict':768,'temperature':0,'seed':42}}
  req=urllib.request.Request('http://127.0.0.1:11434/api/chat',data=json.dumps(payload).encode(),headers={'Content-Type':'application/json'})
  start=time.monotonic()
  try:
   with urllib.request.urlopen(req,timeout=120) as response: result=json.load(response)
   entry={'case':text,'variant':name,'output':result.get('message',{}).get('content'),'done':result.get('done'),'done_reason':result.get('done_reason'),'seconds':round(time.monotonic()-start,2)}
  except Exception as e: entry={'case':text,'variant':name,'error':repr(e),'seconds':round(time.monotonic()-start,2)}
  print(json.dumps(entry,ensure_ascii=False),flush=True)
PY
PYTHONPATH=. uv run python - <<'PY'
import json,time,urllib.request
from translation import build_prompt
cases=['I love playing yugioh trading card game','Do you want to grab dinner tonight?','Can you help me with this?','I like coffee more than tea.','I do not want to go today.','That exam was a piece of cake.','I saw her duck.','I forgot my umbrella on the train.','Hey, long time no see!','What are you doing this weekend?','I am sorry, boss. I missed the deadline.','Could you please review the attached proposal by Friday?','I think this game is fun, but it is expensive.']
guides={'concise':''}
for text in cases:
 for name,guide in guides.items():
  prompt=('Translate the English sentence into natural Japanese. For everyday conversation, use natural plain conversational Japanese; retain polite language when the source or business context requires it. Preserve the meaning, avoid unnecessary pronouns, and do not add context, slang, or commentary. Output only the translation.\n\nEnglish sentence:\n'+text)
  payload={'model':'nemotron-3-nano:4b','messages':[{'role':'user','content':prompt}],'stream':False,'think':False,'options':{'num_ctx':4096,'num_predict':768,'temperature':0,'seed':42}}
  req=urllib.request.Request('http://127.0.0.1:11434/api/chat',data=json.dumps(payload).encode(),headers={'Content-Type':'application/json'})
  start=time.monotonic()
  try:
   with urllib.request.urlopen(req,timeout=120) as response: result=json.load(response)
   entry={'case':text,'variant':name,'output':result.get('message',{}).get('content'),'thinking':result.get('message',{}).get('thinking'),'done':result.get('done'),'done_reason':result.get('done_reason'),'seconds':round(time.monotonic()-start,2)}
  except Exception as e: entry={'case':text,'variant':name,'error':repr(e),'seconds':round(time.monotonic()-start,2)}
  print(json.dumps(entry,ensure_ascii=False),flush=True)
PY
```

Raw records (elapsed seconds, completion and thinking fields):

```jsonl
{"case": "I love playing yugioh trading card game", "variant": "concise", "output": "遊戯王のカードゲームが大好きです。", "done": true, "done_reason": "stop", "seconds": 0.85}
{"case": "Do you want to grab dinner tonight?", "variant": "concise", "output": "今夜、一緒にご飯でも食べませんか？", "done": true, "done_reason": "stop", "seconds": 0.74}
{"case": "Can you help me with this?", "variant": "concise", "output": "これ、手伝ってくれますか？", "done": true, "done_reason": "stop", "seconds": 0.69}
{"case": "I like coffee more than tea.", "variant": "concise", "output": "コーヒーの方が好きです。", "done": true, "done_reason": "stop", "seconds": 0.55}
{"case": "I do not want to go today.", "variant": "concise", "output": "今日は行きたくないです。", "done": true, "done_reason": "stop", "seconds": 0.6}
{"case": "That exam was a piece of cake.", "variant": "concise", "output": "その試験は、すごく簡単だった。", "done": true, "done_reason": "stop", "seconds": 0.68}
{"case": "I saw her duck.", "variant": "concise", "output": "彼女が何かを隠したのを見た。", "done": true, "done_reason": "stop", "seconds": 0.73}
{"case": "I forgot my umbrella on the train.", "variant": "concise", "output": "電車に乗ったときに、傘を忘れてしまった。", "done": true, "done_reason": "stop", "seconds": 0.84}
{"case": "Hey, long time no see!", "variant": "concise", "output": "久しぶり、元気だった？", "done": true, "done_reason": "stop", "seconds": 0.59}
{"case": "What are you doing this weekend?", "variant": "concise", "output": "週末は何をしますか？", "done": true, "done_reason": "stop", "seconds": 0.6}
{"case": "I am sorry, boss. I missed the deadline.", "variant": "concise", "output": "すみません、上司。締め切りに間に合いませんでした。", "done": true, "done_reason": "stop", "seconds": 0.93}
{"case": "Could you please review the attached proposal by Friday?", "variant": "concise", "output": "金曜までに、添付の提案書を見てもらえますか？", "done": true, "done_reason": "stop", "seconds": 0.93}
{"case": "I think this game is fun, but it is expensive.", "variant": "concise", "output": "このゲームは面白いけど、ちょっと高いな。", "done": true, "done_reason": "stop", "seconds": 0.79}
{"case": "I love playing yugioh trading card game", "variant": "concise", "output": "カードゲームをやるのが好きです。", "thinking": null, "done": true, "done_reason": "stop", "seconds": 4.53}
{"case": "Do you want to grab dinner tonight?", "variant": "concise", "output": "今夜は食事を一緒にする？", "thinking": null, "done": true, "done_reason": "stop", "seconds": 0.95}
{"case": "Can you help me with this?", "variant": "concise", "output": "この件、手伝ってもらえますか？", "thinking": null, "done": true, "done_reason": "stop", "seconds": 0.77}
{"case": "I like coffee more than tea.", "variant": "concise", "output": "コーヒーがティーより好きです。", "thinking": null, "done": true, "done_reason": "stop", "seconds": 0.7}
{"case": "I do not want to go today.", "variant": "concise", "output": "今日は行きたくないです。", "thinking": null, "done": true, "done_reason": "stop", "seconds": 0.53}
{"case": "That exam was a piece of cake.", "variant": "concise", "output": "そのテストは簡単だった。", "thinking": null, "done": true, "done_reason": "stop", "seconds": 0.59}
{"case": "I saw her duck.", "variant": "concise", "output": "彼女が飛び込んだのを見た。", "thinking": null, "done": true, "done_reason": "stop", "seconds": 0.73}
{"case": "I forgot my umbrella on the train.", "variant": "concise", "output": "電車で傘を忘れました。", "thinking": null, "done": true, "done_reason": "stop", "seconds": 0.62}
{"case": "Hey, long time no see!", "variant": "concise", "output": "久しぶりだね！", "thinking": null, "done": true, "done_reason": "stop", "seconds": 0.46}
{"case": "What are you doing this weekend?", "variant": "concise", "output": "この週末、何をしていますか？", "thinking": null, "done": true, "done_reason": "stop", "seconds": 0.61}
{"case": "I am sorry, boss. I missed the deadline.", "variant": "concise", "output": "すみません、お世話になっております。期限を守れなかったです。", "thinking": null, "done": true, "done_reason": "stop", "seconds": 1.1}
{"case": "Could you please review the attached proposal by Friday?", "variant": "concise", "output": "添付の提案を金曜までにご確認いただけますか？", "thinking": null, "done": true, "done_reason": "stop", "seconds": 1.07}
{"case": "I think this game is fun, but it is expensive.", "variant": "concise", "output": "このゲームは面白いけど、高いです。", "thinking": null, "done": true, "done_reason": "stop", "seconds": 0.91}
```
