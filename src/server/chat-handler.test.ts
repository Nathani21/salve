import { describe, expect, it } from 'vitest';
import { type ChatReply } from '../lib/chat.js';
import { MAX_BODY_BYTES, handleChat, isJsonContentType, readLimitedText, type ChatDeps } from './chat-handler.js';
import type { LimitCheck } from './limits.js';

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

/** A fake Gemini that records what it was sent and answers with `respond(init)`. */
function fakeGemini(respond: (init: RequestInit) => Response) {
  const calls: { url: string; init: RequestInit }[] = [];
  const fetch = (async (url: string, init: RequestInit) => {
    calls.push({ url, init });
    return respond(init);
  }) as typeof globalThis.fetch;
  return { fetch, calls };
}

function geminiAnswer(text: string, status = 200): Response {
  return new Response(JSON.stringify({ candidates: [{ finishReason: 'STOP', content: { parts: [{ text }] } }] }), {
    status,
  });
}

/** A body stream that fails while it is being read. */
function brokenBody(): ReadableStream<Uint8Array> {
  return new ReadableStream({
    start(controller) {
      controller.error(new Error('connection reset'));
    },
  });
}

/** A body that starts but never finishes, until the request's signal aborts it (like a real fetch). */
function hangingBody(signal: AbortSignal | null | undefined): ReadableStream<Uint8Array> {
  return new ReadableStream({
    start(controller) {
      controller.enqueue(new TextEncoder().encode('{"candidates":'));
      signal?.addEventListener('abort', () => controller.error(signal.reason));
    },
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
  const response = await handleChat(request, { apiKey: 'test-key', model: 'gemini-test', limits: [], ...deps });
  return { status: response.status, body: await response.json(), headers: response.headers };
}

describe('handleChat', () => {
  it('returns the checked reply', async () => {
    const gemini = fakeGemini(() => geminiAnswer(JSON.stringify(reply)));
    const result = await run(post(goodBody), { fetch: gemini.fetch });
    expect(result.status).toBe(200);
    expect(result.body).toEqual({ ok: true, reply });
    expect(result.headers.get('cache-control')).toBe('no-store');
  });

  it('sends the key in a header, never in the URL, and asks for the reply schema', async () => {
    const gemini = fakeGemini(() => geminiAnswer(JSON.stringify(reply)));
    await run(post(goodBody), { fetch: gemini.fetch });
    const call = gemini.calls[0]!;
    expect(call.url).toBe('https://generativelanguage.googleapis.com/v1beta/models/gemini-test:generateContent');
    expect((call.init.headers as Record<string, string>)['x-goog-api-key']).toBe('test-key');
    const sent = JSON.parse(String(call.init.body));
    expect(sent.generationConfig.responseMimeType).toBe('application/json');
    expect(sent.systemInstruction.parts[0].text).toContain('Mārcus');
  });

  it.each(['application/json', 'Application/JSON', 'application/json; charset=utf-8'])(
    'accepts the content type %s',
    async (contentType) => {
      const gemini = fakeGemini(() => geminiAnswer(JSON.stringify(reply)));
      expect((await run(post(goodBody, contentType), { fetch: gemini.fetch })).status).toBe(200);
    },
  );

  it.each<[string, Request, number, string]>([
    ['a GET', new Request('https://salve.test/api/chat'), 405, 'Use POST.'],
    ['a form instead of JSON', post('a=1', 'application/x-www-form-urlencoded'), 415, 'Send JSON.'],
    ['text that mentions JSON in a parameter', post(goodBody, 'text/plain; note=application/json'), 415, 'Send JSON.'],
    ['broken JSON', post('{"sceneId":'), 400, 'The request was not valid JSON.'],
    ['an unknown scene', post({ ...goodBody, sceneId: 'mars' }), 400, 'Unknown scene.'],
    ['a huge body', post({ ...goodBody, padding: 'x'.repeat(40_000) }), 413, 'The conversation is too large.'],
  ])('rejects %s without calling Gemini', async (_, request, status, error) => {
    const gemini = fakeGemini(() => geminiAnswer(JSON.stringify(reply)));
    const result = await run(request, { fetch: gemini.fetch });
    expect(result).toMatchObject({ status, body: { ok: false, error } });
    expect(gemini.calls.length).toBe(0);
  });

  it('says so when the server has no API key', async () => {
    const gemini = fakeGemini(() => geminiAnswer(JSON.stringify(reply)));
    const result = await run(post(goodBody), { fetch: gemini.fetch, apiKey: undefined });
    expect(result.status).toBe(503);
    expect(gemini.calls.length).toBe(0);
  });

  it.each<[string, (init: RequestInit) => Response, number]>([
    ['Gemini is out of quota', () => new Response('{}', { status: 429 }), 503],
    ['Gemini is overloaded', () => new Response('{}', { status: 503 }), 503],
    ['Gemini fails', () => new Response('{"error":{"message":"Bad field"}}', { status: 400 }), 502],
    ['Gemini fails and its error body breaks', () => new Response(brokenBody(), { status: 400 }), 502],
    ['Gemini answers but the body breaks', () => new Response(brokenBody(), { status: 200 }), 502],
    ['Gemini sends no text', () => new Response(JSON.stringify({ candidates: [{ finishReason: 'OTHER' }] })), 502],
    ['Gemini sends parts that are not a list', () => new Response('{"candidates":[{"content":{"parts":{}}}]}'), 502],
    ['Gemini sends the wrong shape', () => geminiAnswer('{"text":"Salvē"}'), 502],
    [
      'Gemini cannot be reached',
      () => {
        throw new TypeError('fetch failed');
      },
      504,
    ],
  ])('turns "%s" into a friendly error', async (_, respond, status) => {
    const result = await run(post(goodBody), { fetch: fakeGemini(respond).fetch });
    expect(result.status).toBe(status);
    expect(result.body.ok).toBe(false);
    expect(typeof result.body.error).toBe('string');
  });

  it('times out when Gemini starts answering but never finishes', async () => {
    const gemini = fakeGemini((init) => new Response(hangingBody(init.signal), { status: 200 }));
    const result = await run(post(goodBody), { fetch: gemini.fetch, timeoutMs: 30 });
    expect(result).toMatchObject({ status: 504, body: { ok: false, error: 'The AI took too long. Try again.' } });
  });
});

describe('handleChat rate limits', () => {
  const NOW = Date.UTC(2026, 11, 11, 12, 0);

  function limitCheck(success: boolean) {
    const asked: string[] = [];
    const check: LimitCheck = {
      name: 'visitor',
      scope: 'visitor',
      limit: async (id) => {
        asked.push(id);
        return { success, reset: NOW + 120_000 };
      },
    };
    return { check, asked };
  }

  it('answers 429 with Retry-After and does not call Gemini when a limit says no', async () => {
    const gemini = fakeGemini(() => geminiAnswer(JSON.stringify(reply)));
    const limit = limitCheck(false);
    const request = post(goodBody);
    request.headers.set('x-real-ip', '203.0.113.7');
    const result = await run(request, { fetch: gemini.fetch, limits: [limit.check], now: () => NOW });
    expect(result.status).toBe(429);
    expect(result.headers.get('retry-after')).toBe('120');
    expect(result.body).toEqual({
      ok: false,
      error: "You're sending messages quickly. Please wait 2 minutes and try again.",
    });
    expect(gemini.calls.length).toBe(0);
    expect(limit.asked[0]).toMatch(/^[0-9a-f]{32}$/); // a hash, not the IP
  });

  it('calls Gemini when the limits allow', async () => {
    const gemini = fakeGemini(() => geminiAnswer(JSON.stringify(reply)));
    const result = await run(post(goodBody), { fetch: gemini.fetch, limits: [limitCheck(true).check] });
    expect(result.status).toBe(200);
    expect(gemini.calls.length).toBe(1);
  });

  it('does not count a broken request against the limits', async () => {
    const limit = limitCheck(true);
    const result = await run(post({ ...goodBody, sceneId: 'mars' }), {
      fetch: fakeGemini(() => geminiAnswer(JSON.stringify(reply))).fetch,
      limits: [limit.check],
    });
    expect(result.status).toBe(400);
    expect(limit.asked).toEqual([]);
  });

  it('refuses to run when rate limiting should be on but is not set up', async () => {
    const gemini = fakeGemini(() => geminiAnswer(JSON.stringify(reply)));
    const result = await run(post(goodBody), { fetch: gemini.fetch, limits: 'missing' });
    expect(result).toMatchObject({
      status: 503,
      body: { ok: false, error: 'The chat is not set up yet (no rate limiting on the server).' },
    });
    expect(gemini.calls.length).toBe(0);
  });
});

describe('isJsonContentType', () => {
  it.each<[string | null, boolean]>([
    ['application/json', true],
    ['APPLICATION/JSON', true],
    [' application/json ; charset=utf-8', true],
    ['application/json-patch+json', false],
    ['text/plain; note=application/json', false],
    ['', false],
    [null, false],
  ])('%s -> %s', (header, expected) => {
    expect(isJsonContentType(header)).toBe(expected);
  });
});

describe('readLimitedText', () => {
  /** A stream of `chunks` chunks of `size` bytes that counts how many were pulled. */
  function counted(chunks: number, size: number) {
    let pulled = 0;
    const stream = new ReadableStream<Uint8Array>({
      pull(controller) {
        if (pulled === chunks) return controller.close();
        pulled++;
        controller.enqueue(new Uint8Array(size).fill(97)); // "aaa…"
      },
    });
    return { stream, pulled: () => pulled };
  }

  it('reads a body up to the limit, inclusive', async () => {
    const { stream } = counted(4, MAX_BODY_BYTES / 4);
    expect((await readLimitedText(stream, MAX_BODY_BYTES))?.length).toBe(MAX_BODY_BYTES);
  });

  it('stops reading as soon as the body passes the limit', async () => {
    const { stream, pulled } = counted(100, 10_000); // 1 MB on offer
    expect(await readLimitedText(stream, MAX_BODY_BYTES)).toBe(null);
    expect(pulled()).toBeLessThan(10); // 4 chunks pass 32 KB; far from all 100
  });

  it('decodes characters split across chunks', async () => {
    const bytes = new TextEncoder().encode('salvē');
    const stream = new ReadableStream<Uint8Array>({
      start(controller) {
        controller.enqueue(bytes.slice(0, 5)); // "salv" + the first byte of "ē"
        controller.enqueue(bytes.slice(5));
        controller.close();
      },
    });
    expect(await readLimitedText(stream, 100)).toBe('salvē');
  });

  it('treats no body as empty text', async () => {
    expect(await readLimitedText(null, 100)).toBe('');
  });
});
