import { describe, expect, it } from 'vitest';
import type { ChatReply, ChatRequest } from '../lib/chat.js';
import { sendChat } from './api.js';

const request: ChatRequest = { sceneId: 'salve-forum', messages: [{ role: 'learner', text: 'Salvē!' }] };
const reply: ChatReply = {
  reply: 'Salvē!',
  translation: 'Hello!',
  corrections: [],
  glossary: [],
  suggestions: [],
  goalReached: false,
};

function fakeFetch(respond: () => Response) {
  const calls: { url: string; init: RequestInit }[] = [];
  const fetch = (async (url: string, init: RequestInit) => {
    calls.push({ url, init });
    return respond();
  }) as typeof globalThis.fetch;
  return { fetch, calls };
}

const json = (body: unknown, status = 200) => () => new Response(JSON.stringify(body), { status });

describe('sendChat', () => {
  it('posts the request as JSON to /api/chat and returns the checked reply', async () => {
    const fake = fakeFetch(json({ ok: true, reply }));
    expect(await sendChat(request, fake.fetch)).toEqual({ ok: true, value: reply });
    expect(fake.calls[0]?.url).toBe('/api/chat');
    expect(fake.calls[0]?.init.method).toBe('POST');
    expect(JSON.parse(String(fake.calls[0]?.init.body))).toEqual(request);
  });

  it("shows the server's own error message", async () => {
    const fake = fakeFetch(json({ ok: false, error: 'The AI took too long. Try again.' }, 504));
    expect(await sendChat(request, fake.fetch)).toEqual({ ok: false, error: 'The AI took too long. Try again.' });
  });

  it.each<[string, () => Response, string]>([
    ['a page instead of JSON', () => new Response('<html>Oops</html>', { status: 500 }), 'Something went wrong (error 500). Try again.'],
    ['ok without a reply', json({ ok: true }), 'The answer was not a JSON object.'],
    ['a reply in the wrong shape', json({ ok: true, reply: { text: 'x' } }), 'The answer had no reply.'],
    ['ok: true with an error status', json({ ok: true, reply }, 500), 'Something went wrong (error 500). Try again.'],
    ['an error without a message', json({ ok: false }, 502), 'Something went wrong (error 502). Try again.'],
  ])('turns %s into a readable error', async (_, respond, error) => {
    expect(await sendChat(request, fakeFetch(respond).fetch)).toEqual({ ok: false, error });
  });

  it('explains a network failure', async () => {
    const fetch = (async () => {
      throw new TypeError('Failed to fetch');
    }) as typeof globalThis.fetch;
    expect(await sendChat(request, fetch)).toEqual({
      ok: false,
      error: 'Could not reach salve. Check your connection and try again.',
    });
  });
});
