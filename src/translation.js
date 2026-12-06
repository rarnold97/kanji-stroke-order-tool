import { prepareTranslation } from './text.js';

const invalid = () => new Error('The translation service returned an invalid response. Please retry.');

export function createTranslationApi({ fetchImpl = fetch } = {}) {
  async function request(url, options) {
    const response = await fetchImpl(url, options);
    let body;
    try { body = await response.json(); } catch { throw invalid(); }
    if (!response.ok) throw new Error(typeof body?.error?.message === 'string' ? body.error.message : 'Translation service unavailable. Please retry.');
    return body;
  }
  return {
    async status({ signal } = {}) {
      const value = await request('./api/status', { signal });
      if (!value || typeof value.model !== 'string' || typeof value.ready !== 'boolean'
        || !['ready', 'unavailable', 'model-missing', 'error'].includes(value.ollama)
        || !['ready', 'unavailable'].includes(value.readings)) throw invalid();
      return value;
    },
    async translate(text, { signal } = {}) {
      const value = await request('./api/translate', {
        method: 'POST', headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ text }), signal,
      });
      if (!value || value.source !== text.trim() || typeof value.japanese !== 'string' || !value.japanese
        || !Array.isArray(value.tokens) || !Array.isArray(value.warnings)
        || !value.warnings.every((warning) => typeof warning === 'string')
        || !value.tokens.every((token) => token && typeof token.surface === 'string' && token.surface.length > 0
          && (token.reading === null || (typeof token.reading === 'string' && /^[\u3041-\u3096\u309D\u309Eー]+$/u.test(token.reading))))
        || value.tokens.map((token) => token.surface).join('') !== value.japanese) throw invalid();
      return value;
    },
  };
}

export function createTranslationController({ player, api, onChange }) {
  let state = { pending: false, error: '', result: null, sourceEdited: false, active: false, status: null };
  let source = '';
  let resultEditorSource = '';
  let generation = 0;
  let statusGeneration = 0;
  let request;
  let statusRequest;
  let disposed = false;
  const update = (patch) => { state = { ...state, ...patch }; if (!disposed) onChange(state); };
  const invalidate = () => { generation += 1; request?.abort(); request = null; };
  return {
    async submit(text) {
      source = text;
      invalidate();
      const current = generation;
      request = new AbortController();
      update({ pending: true, error: '', sourceEdited: !!state.result && source !== resultEditorSource });
      try {
        const result = await api.translate(text, { signal: request.signal });
        if (disposed || current !== generation) return;
        const prepared = prepareTranslation(result.tokens);
        resultEditorSource = text;
        update({ result: { ...result, ...prepared }, pending: false, active: true, sourceEdited: source !== resultEditorSource });
        if (prepared.kanji.length) await player.submit(prepared.kanji.join(''));
        else player.clear();
      } catch (error) {
        if (disposed || current !== generation) return;
        update({ pending: false, error: error.message || 'Translation failed. Please retry.' });
      }
    },
    setSource(text) { source = text; update({ sourceEdited: !!state.result && source !== resultEditorSource }); },
    manualSubmitted() { invalidate(); update({ pending: false, active: false }); },
    select(index) { if (state.active && !disposed) player.select(index); },
    async checkStatus() {
      const current = ++statusGeneration;
      statusRequest?.abort(); statusRequest = new AbortController();
      try {
        const status = await api.status({ signal: statusRequest.signal });
        if (!disposed && current === statusGeneration) update({ status });
      } catch {
        if (!disposed && current === statusGeneration) update({ status: null });
      }
    },
    getState: () => state,
    dispose() { disposed = true; invalidate(); statusGeneration += 1; statusRequest?.abort(); },
  };
}
