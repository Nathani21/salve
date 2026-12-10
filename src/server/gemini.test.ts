import { describe, expect, it } from 'vitest';
import { REPLY_SCHEMA } from '../lib/chat.js';
import { DEFAULT_MODEL, geminiRequestBody, geminiText, geminiUrl } from './gemini.js';

describe('geminiUrl', () => {
  it('builds the generateContent URL', () => {
    expect(geminiUrl(DEFAULT_MODEL)).toBe(
      `https://generativelanguage.googleapis.com/v1beta/models/${DEFAULT_MODEL}:generateContent`,
    );
  });

  it.each(['../secret', 'a b', 'A:b'])('rejects an odd model name (%s)', (model) => {
    expect(() => geminiUrl(model)).toThrow(RangeError);
  });
});

describe('geminiRequestBody', () => {
  const body = geminiRequestBody('Be Marcus.', [
    { role: 'character', text: 'Salvē!' },
    { role: 'learner', text: 'Salvē, Mārce!' },
  ]);

  it('sends the instructions as the system instruction', () => {
    expect(body.systemInstruction).toEqual({ parts: [{ text: 'Be Marcus.' }] });
  });

  it('starts with the user and alternates, mapping learner to user and character to model', () => {
    expect(body.contents).toEqual([
      { role: 'user', parts: [{ text: '(The scene begins.)' }] },
      { role: 'model', parts: [{ text: 'Salvē!' }] },
      { role: 'user', parts: [{ text: 'Salvē, Mārce!' }] },
    ]);
  });

  it('joins two messages in a row from the same side', () => {
    const joined = geminiRequestBody('x', [
      { role: 'learner', text: 'Salvē!' },
      { role: 'learner', text: 'Quid agis?' },
    ]);
    expect(joined.contents).toEqual([{ role: 'user', parts: [{ text: '(The scene begins.)\nSalvē!\nQuid agis?' }] }]);
  });

  it('asks for JSON in the reply schema', () => {
    expect(body.generationConfig.responseMimeType).toBe('application/json');
    expect(body.generationConfig.responseJsonSchema).toBe(REPLY_SCHEMA);
  });
});

describe('geminiText', () => {
  const answer = (parts: unknown[], finishReason = 'STOP') => ({ candidates: [{ finishReason, content: { parts } }] });

  it('skips broken parts and keeps the text ones', () => {
    expect(geminiText(answer([null, 7, { text: '{"reply":"Salvē"}' }]))).toEqual({ ok: true, value: '{"reply":"Salvē"}' });
  });

  it('joins the text parts', () => {
    expect(geminiText(answer([{ text: '{"reply":' }, { text: '"Salvē"}' }]))).toEqual({
      ok: true,
      value: '{"reply":"Salvē"}',
    });
  });

  it.each<[string, unknown, string]>([
    ['nothing', null, 'Gemini sent an empty answer.'],
    ['a blocked prompt', { promptFeedback: { blockReason: 'SAFETY' } }, 'Gemini blocked the message (SAFETY).'],
    ['no text', answer([], 'OTHER'), 'Gemini sent no text (finishReason: OTHER).'],
    ['no candidates', {}, 'Gemini sent no text (finishReason: unknown).'],
    ['a cut-off answer', answer([{ text: '{"reply":"Sal' }], 'MAX_TOKENS'), 'Gemini stopped before finishing the answer.'],
    ['parts that are not a list', { candidates: [{ content: { parts: {} } }] }, 'Gemini sent parts in the wrong shape.'],
    ['candidates that are not a list', { candidates: 'x' }, 'Gemini sent candidates in the wrong shape.'],
    ['a null part', answer([null], 'STOP'), 'Gemini sent no text (finishReason: STOP).'],
  ])('explains %s', (_, response, error) => {
    expect(geminiText(response)).toEqual({ ok: false, error });
  });
});
