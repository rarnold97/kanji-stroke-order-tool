import { it, expect, vi } from 'vitest';
import { mountTranslationUI } from './translation-ui.js';
import { prepareTranslation } from './text.js';

it('renders word ruby and distinct safe kanji controls without losing focus on player updates', () => {
  const root = document.createElement('div'); document.body.append(root);
  const onSelect = vi.fn();
  const ui = mountTranslationUI(root, { onTranslate: vi.fn(), onSourceEdit: vi.fn(), onSelect });
  const tokens = [{ surface: '学校 今今 <img>', reading: 'がっこう' }];
  ui.render({ pending: false, error: '', active: true, sourceEdited: false, status: null, result: { source: '<script>', japanese: tokens[0].surface, warnings: [], ...prepareTranslation(tokens) } });
  const buttons = root.querySelectorAll('ruby button');
  expect(buttons).toHaveLength(4);
  expect(root.querySelector('img')).toBeNull();
  expect(root.querySelector('script')).toBeNull();
  ui.renderPlayer({ entries: Array.from({ length: 4 }, () => ({ status: 'ready' })), characterIndex: 0 });
  buttons[2].focus(); buttons[2].click();
  expect(onSelect).toHaveBeenCalledWith(2);
  ui.renderPlayer({ entries: Array.from({ length: 4 }, () => ({ status: 'ready' })), characterIndex: 2 });
  expect(document.activeElement).toBe(buttons[2]);
  expect(buttons[2].getAttribute('aria-pressed')).toBe('true');
  ui.destroy(); root.remove();
});

it('shows pending, setup, no-kanji and warning states and toggles readings', () => {
  const root = document.createElement('div');
  const onTranslate = vi.fn(); const onSourceEdit = vi.fn();
  const ui = mountTranslationUI(root, { onTranslate, onSourceEdit, onSelect: vi.fn() });
  const state = { pending: true, error: '', active: true, sourceEdited: true, status: { ollama: 'model-missing' }, result: { source: 'hello', japanese: 'かな', warnings: ['readings-unavailable'], ...prepareTranslation([{ surface: 'かな', reading: null }]) } };
  ui.render(state);
  expect(root.textContent).toContain('Translating locally');
  expect(root.textContent).toContain('No kanji in this translation.');
  expect(root.textContent).toContain('Furigana is unavailable');
  ui.render({ ...state, pending: false, error: 'retry' });
  expect(root.textContent).toContain('ollama pull translategemma:4b');
  expect(root.textContent).toContain('retry');
  const checkbox = root.querySelector('.furigana-toggle'); checkbox.checked = false; checkbox.dispatchEvent(new Event('change'));
  expect(root.querySelector('.japanese-result').classList.contains('hide-furigana')).toBe(true);
  const input = root.querySelector('textarea'); input.value = 'changed'; input.dispatchEvent(new Event('input'));
  root.querySelector('form').dispatchEvent(new Event('submit', { cancelable: true }));
  expect(onSourceEdit).toHaveBeenCalledWith('changed'); expect(onTranslate).toHaveBeenCalledWith('changed');
  ui.destroy();
});

it('shows reading setup degradation independently of model readiness', () => {
  const root = document.createElement('div');
  const ui = mountTranslationUI(root, { onTranslate: vi.fn(), onSourceEdit: vi.fn(), onSelect: vi.fn() });
  ui.render({ pending: false, error: '', result: null, active: false, sourceEdited: false, status: { ollama: 'ready', readings: 'unavailable' } });
  expect(root.textContent).toContain('Furigana is unavailable');
  ui.destroy();
});
