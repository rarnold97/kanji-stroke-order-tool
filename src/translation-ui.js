export function mountTranslationUI(root, { onTranslate, onSourceEdit, onSelect }) {
  root.innerHTML = `<section class="translation"><h2>Translate English</h2>
    <form class="translation-form"><label for="english">English sentence</label>
    <textarea id="english" maxlength="1000" rows="3"></textarea><button type="submit">Translate</button></form>
    <p class="translation-status" role="status"></p><p class="translation-error" role="alert"></p>
    <div class="translation-result" hidden><p>Submitted English: <span class="translation-source"></span></p>
    <p class="source-edited"></p><p class="ownership"></p>
    <label><input type="checkbox" class="furigana-toggle" checked> Show furigana</label>
    <p class="japanese-result" lang="ja"></p><p class="translation-warning" role="status"></p></div></section>`;
  const form = root.querySelector('form');
  const input = root.querySelector('textarea');
  const status = root.querySelector('.translation-status');
  const error = root.querySelector('.translation-error');
  const resultRoot = root.querySelector('.translation-result');
  const japanese = root.querySelector('.japanese-result');
  const toggle = root.querySelector('.furigana-toggle');
  let lastResult = null;
  let state;
  let playerState = { entries: [], characterIndex: 0 };
  const submit = (event) => { event.preventDefault(); onTranslate(input.value); };
  const edit = () => onSourceEdit(input.value);
  const select = (event) => { const button = event.target.closest('[data-occurrence]'); if (button && !button.disabled) onSelect(Number(button.dataset.occurrence)); };
  const showReading = () => { japanese.classList.toggle('hide-furigana', !toggle.checked); };
  form.addEventListener('submit', submit); input.addEventListener('input', edit);
  japanese.addEventListener('click', select); toggle.addEventListener('change', showReading);
  function updateButtons() {
    for (const button of japanese.querySelectorAll('[data-occurrence]')) {
      const index = Number(button.dataset.occurrence);
      button.disabled = !state?.active || playerState.entries[index]?.status !== 'ready';
      button.setAttribute('aria-pressed', String(!!state?.active && playerState.characterIndex === index));
    }
  }
  function render(next) {
    state = next;
    status.textContent = next.pending ? 'Translating locally…' : next.status?.ollama === 'unavailable' ? 'Start Ollama to translate locally.' : next.status?.ollama === 'model-missing' ? 'Run ollama pull translategemma:4b to install the model.' : '';
    if (!next.pending && next.status?.readings === 'unavailable') status.textContent += `${status.textContent ? ' ' : ''}Furigana is unavailable; check the local dictionary setup.`;
    error.textContent = next.error;
    resultRoot.hidden = !next.result;
    if (!next.result) return;
    root.querySelector('.translation-source').textContent = next.result.source;
    root.querySelector('.source-edited').textContent = next.sourceEdited ? 'The English text has changed since this translation.' : '';
    root.querySelector('.ownership').textContent = next.active ? '' : 'Manual visualization is active.';
    root.querySelector('.translation-warning').textContent = [next.result.warnings.includes('readings-unavailable') ? 'Furigana is unavailable; translation is still shown.' : '', !next.result.kanji.length ? 'No kanji in this translation.' : ''].filter(Boolean).join(' ');
    if (lastResult !== next.result) {
      japanese.replaceChildren();
      for (const token of next.result.tokens) {
        const hasKanji = token.parts.some((part) => part.occurrenceIndex !== null);
        const container = hasKanji && token.reading ? document.createElement('ruby') : document.createDocumentFragment();
        for (const part of token.parts) {
          if (part.occurrenceIndex === null) container.append(document.createTextNode(part.text));
          else {
            const button = document.createElement('button'); button.type = 'button';
            button.dataset.occurrence = String(part.occurrenceIndex); button.textContent = part.text;
            container.append(button);
          }
        }
        if (hasKanji && token.reading) { const rt = document.createElement('rt'); rt.textContent = token.reading; container.append(rt); }
        japanese.append(container);
      }
      lastResult = next.result;
    }
    updateButtons(); showReading();
  }
  return { render, renderPlayer(next) { playerState = next; updateButtons(); }, destroy() {
    form.removeEventListener('submit', submit); input.removeEventListener('input', edit);
    japanese.removeEventListener('click', select); toggle.removeEventListener('change', showReading);
  } };
}
