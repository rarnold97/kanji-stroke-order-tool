import { describe, it, expect, vi } from 'vitest';
import { createTranslationApi, createTranslationController } from './translation.js';

const result = (source, japanese = '今今') => ({ source, japanese, tokens: [{ surface: japanese, reading: null }], warnings: [] });

describe('translation coordination', () => {
  it('ignores superseded and manually invalidated responses', async () => {
    const pending = [];
    const api = { translate: vi.fn(() => new Promise((resolve) => pending.push(resolve))) };
    const player = { submit: vi.fn(), clear: vi.fn(), select: vi.fn() };
    const controller = createTranslationController({ api, player, onChange: () => {} });
    const a = controller.submit('a');
    const b = controller.submit('b');
    pending[1](result('b')); await b;
    pending[0](result('a')); await a;
    expect(controller.getState().result.source).toBe('b');
    expect(player.submit).toHaveBeenCalledWith('今今');
    const c = controller.submit('c'); controller.manualSubmitted(); pending[2](result('c')); await c;
    controller.select(0);
    expect(player.select).not.toHaveBeenCalled();
    expect(controller.getState().active).toBe(false);
  });
  it('clears kana-only results and keeps source on edits', async () => {
    const player = { submit: vi.fn(), clear: vi.fn(), select: vi.fn() };
    const controller = createTranslationController({ api: { translate: async () => result('a', 'かな') }, player, onChange: () => {} });
    await controller.submit('a'); controller.setSource('changed');
    expect(player.clear).toHaveBeenCalledOnce();
    expect(player.submit).not.toHaveBeenCalled();
    expect(controller.getState().sourceEdited).toBe(true);
    expect(controller.getState().result.source).toBe('a');
  });
  it('accepts trimmed source and rejects mismatched or malformed responses', async () => {
    const fetchImpl = vi.fn().mockResolvedValue({ ok: true, json: async () => result('hello') });
    const api = createTranslationApi({ fetchImpl });
    expect((await api.translate('  hello  ')).source).toBe('hello');
    fetchImpl.mockResolvedValueOnce({ ok: true, json: async () => result('other') });
    await expect(api.translate('hello')).rejects.toThrow();
  });
});

it('preserves a result on errors and ignores responses after disposal', async () => {
  let resolve;
  const api = { translate: vi.fn().mockResolvedValueOnce(result('first')).mockRejectedValueOnce(new Error('Start Ollama.')).mockImplementationOnce(() => new Promise((done) => { resolve = done; })) };
  const player = { submit: vi.fn(), clear: vi.fn(), select: vi.fn() };
  const onChange = vi.fn();
  const controller = createTranslationController({ api, player, onChange });
  await controller.submit('first'); await controller.submit('second');
  expect(controller.getState().error).toBe('Start Ollama.');
  expect(controller.getState().result.source).toBe('first');
  const late = controller.submit('third'); controller.dispose();
  const calls = onChange.mock.calls.length;
  resolve(result('third')); await late;
  expect(onChange).toHaveBeenCalledTimes(calls);
  expect(player.submit).toHaveBeenCalledTimes(1);
});

it('retries status after failure and rejects lossless-token violations', async () => {
  const api = { status: vi.fn().mockRejectedValueOnce(new Error()).mockResolvedValueOnce({ ready: true }) };
  const controller = createTranslationController({ api, player: {}, onChange: () => {} });
  await controller.checkStatus(); await controller.checkStatus();
  expect(controller.getState().status.ready).toBe(true);
  const fetchImpl = vi.fn().mockResolvedValue({ ok: true, json: async () => ({ ...result('a'), japanese: 'other' }) });
  await expect(createTranslationApi({ fetchImpl }).translate('a')).rejects.toThrow();
});

it('compares edits with the submitted editor snapshot including surrounding whitespace', async () => {
  const api = { translate: vi.fn(async (text) => result(text.trim())) };
  const player = { submit: vi.fn(), clear: vi.fn(), select: vi.fn() };
  const controller = createTranslationController({ api, player, onChange: () => {} });
  await controller.submit('  hello  ');
  expect(controller.getState().result.source).toBe('hello');
  expect(controller.getState().sourceEdited).toBe(false);
  controller.setSource('  hello!  ');
  expect(controller.getState().sourceEdited).toBe(true);
  controller.setSource('  hello  ');
  expect(controller.getState().sourceEdited).toBe(false);
  await controller.submit('  hello  ');
  expect(controller.getState().sourceEdited).toBe(false);
});
