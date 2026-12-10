import { describe, expect, it } from 'vitest';
import { type ChatReply } from '../lib/chat.js';
import { handleChat, type ChatDeps } from './chat-handler.js';

const reply: ChatReply = {
  reply: 'Salvē, Nathaniel!',
  translation: 'Hello, Nathaniel!',
  corrections: [],
  glossary: [{ word: 'salvē', lemma: 'salvē', meaning: 'hello' }],
  suggestions: [{ latin: 'Quōmodo valēs?', english: 'How are you?' }],
  goalReached: false,
};

const goodBody = {
  sceneId: 'salve-forum',
  messages: [
    { role: 'character', text: 'Salvē! Quid est nōmen tibi?' },
    { role: 'learner', text: 'Nōmen mihi est Nathaniel.' },
  ],
};

/** A fake Gemini that records what it was sent and answers with `response`. */
function fakeGemini(response: Response | (() => never)) {
  const calls: { url: string; init: RequestInit }[] = [];
  const fetch = (async (url: string, init: RequestInit) => {
    calls.push({ url, init });
    return typeof response === 'function' ? response() : response;
  }) as typeof globalThis.fetch;
  return { fetch, calls };
}

function geminiAnswer(text: string, status = 200): Response {
  return new Response(JSON.stringify({ candidates: [{ finishReason: 'STOP', content: { parts: [{ text }] } }] }), {
    status,
  });
}

function post(body: unknown, contentType = 'application/json'): Request {
  return new Request('https://salve.test/api/chat', {
    method: 'POST',
    headers: { 'Content-Type': contentType },
    body: typeof body === 'string' ? body : JSON.stringify(body),
  });
}

async function run(request: Request, deps: Partial<ChatDeps> & Pick<ChatDeps, 'fetch'>) {
  const response = await handleChat(request, { apiKey: 'test-key', model: 'gemini-test', ...deps });
  return { status: response.status, body: await response.json(), headers: response.headers };
}

describe('handleChat', () => {
  it('returns the checked reply', async () => {
    const gemini = fakeGemini(geminiAnswer(JSON.stringify(reply)));
    const result = await run(post(goodBody), { fetch: gemini.fetch });
    expect(result.status).toBe(200);
    expect(result.body).toEqual({ ok: true, reply });
    expect(result.headers.get('cache-control')).toBe('no-store');
  });

  it('sends the key in a header, never in the URL, and asks for the reply schema', async () => {
    const gemini = fakeGemini(geminiAnswer(JSON.stringify(reply)));
    await run(post(goodBody), { fetch: gemini.fetch });
    const call = gemini.calls[0]!;
    expect(call.url).toBe('https://generativelanguage.googleapis.com/v1beta/models/gemini-test:generateContent');
    expect((call.init.headers as Record<string, string>)['x-goog-api-key']).toBe('test-key');
    const sent = JSON.parse(String(call.init.body));
    expect(sent.generationConfig.responseMimeType).toBe('application/json');
    expect(sent.systemInstruction.parts[0].text).toContain('Mārcus');
  });

  it.each<[string, Request, number, string]>([
    ['a GET', new Request('https://salve.test/api/chat'), 405, 'Use POST.'],
    ['a form instead of JSON', post('a=1', 'application/x-www-form-urlencoded'), 415, 'Send JSON.'],
    ['broken JSON', post('{"sceneId":'), 400, 'The request was not valid JSON.'],
    ['an unknown scene', post({ ...goodBody, sceneId: 'mars' }), 400, 'Unknown scene.'],
    ['a huge body', post({ ...goodBody, padding: 'x'.repeat(40_000) }), 413, 'The conversation is too large.'],
  ])('rejects %s without calling Gemini', async (_, request, status, error) => {
    const gemini = fakeGemini(geminiAnswer(JSON.stringify(reply)));
    const result = await run(request, { fetch: gemini.fetch });
    expect(result).toMatchObject({ status, body: { ok: false, error } });
    expect(gemini.calls.length).toBe(0);
  });

  it('says so when the server has no API key', async () => {
    const gemini = fakeGemini(geminiAnswer(JSON.stringify(reply)));
    const result = await run(post(goodBody), { fetch: gemini.fetch, apiKey: undefined });
    expect(result.status).toBe(503);
    expect(gemini.calls.length).toBe(0);
  });

  it.each<[string, Response | (() => never), number]>([
    ['Gemini is out of quota', new Response('{}', { status: 429 }), 503],
    ['Gemini is overloaded', new Response('{}', { status: 503 }), 503],
    ['Gemini fails', new Response('{"error":{"message":"Bad field"}}', { status: 400 }), 502],
    ['Gemini sends no text', new Response(JSON.stringify({ candidates: [{ finishReason: 'OTHER' }] })), 502],
    ['Gemini sends the wrong shape', geminiAnswer('{"text":"Salvē"}'), 502],
    ['Gemini cannot be reached', () => { throw new TypeError('fetch failed'); }, 504],
    [
      'Gemini times out',
      () => {
        throw new DOMException('The operation timed out.', 'TimeoutError');
      },
      504,
    ],
  ])('turns "%s" into a friendly error', async (_, response, status) => {
    const result = await run(post(goodBody), { fetch: fakeGemini(response).fetch });
    expect(result.status).toBe(status);
    expect(result.body.ok).toBe(false);
    expect(typeof result.body.error).toBe('string');
  });
});
