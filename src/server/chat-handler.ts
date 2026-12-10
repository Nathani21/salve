import { SCENES, findScene } from '../data/scenes.js';
import { WORDS } from '../data/words.js';
import { parseChatReply, parseChatRequest, sceneInstructions, type ChatReply } from '../lib/chat.js';
import { geminiRequestBody, geminiText, geminiUrl } from './gemini.js';

/**
 * POST /api/chat: check the request, ask Gemini, check the answer, send it back.
 * Everything it needs from outside (the key, the model, fetch) is passed in, so tests
 * can run it with a fake Gemini. It never logs what anyone wrote.
 */

export interface ChatDeps {
  apiKey: string | undefined;
  model: string;
  fetch: typeof fetch;
  /** How long to wait for Gemini before giving up. */
  timeoutMs?: number;
}

/** What the browser gets: a reply, or a message it can show as it is. */
export type ChatResponseBody = { ok: true; reply: ChatReply } | { ok: false; error: string };

const MAX_BODY_BYTES = 32_000;
const SCENE_IDS: ReadonlySet<string> = new Set(SCENES.map((s) => s.id));

export async function handleChat(request: Request, deps: ChatDeps): Promise<Response> {
  if (request.method !== 'POST') return answer(405, 'Use POST.', { Allow: 'POST' });
  if (!deps.apiKey) return answer(503, 'The chat is not set up yet (no API key on the server).');
  if (!(request.headers.get('content-type') ?? '').includes('application/json')) {
    return answer(415, 'Send JSON.');
  }

  const raw = await request.text();
  if (new TextEncoder().encode(raw).length > MAX_BODY_BYTES) return answer(413, 'The conversation is too large.');
  let body: unknown;
  try {
    body = JSON.parse(raw);
  } catch {
    return answer(400, 'The request was not valid JSON.');
  }

  const parsed = parseChatRequest(body, SCENE_IDS);
  if (!parsed.ok) return answer(400, parsed.error);
  const scene = findScene(parsed.value.sceneId)!;

  let geminiResponse: Response;
  try {
    geminiResponse = await deps.fetch(geminiUrl(deps.model), {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', 'x-goog-api-key': deps.apiKey },
      body: JSON.stringify(geminiRequestBody(sceneInstructions(scene, WORDS), parsed.value.messages)),
      signal: AbortSignal.timeout(deps.timeoutMs ?? 25_000),
    });
  } catch (error) {
    const timedOut = error instanceof Error && error.name === 'TimeoutError';
    console.error('chat: Gemini request failed', timedOut ? 'timeout' : String(error));
    return answer(504, timedOut ? 'The AI took too long. Try again.' : 'Could not reach the AI. Try again.');
  }

  if (geminiResponse.status === 429 || geminiResponse.status === 503) {
    console.error(`chat: Gemini busy or out of quota (${geminiResponse.status})`);
    return answer(503, 'The AI is busy or out of free messages for today. Try again later.');
  }
  if (!geminiResponse.ok) {
    // The status and Gemini's own message help debugging; they hold no user text.
    console.error('chat: Gemini error', geminiResponse.status, (await geminiResponse.text()).slice(0, 300));
    return answer(502, 'The AI could not answer. Try again.');
  }

  const text = geminiText(await geminiResponse.json().catch(() => null));
  if (!text.ok) {
    console.error('chat:', text.error);
    return answer(502, 'The AI could not answer. Try again.');
  }
  const reply = parseChatReply(text.value);
  if (!reply.ok) {
    console.error('chat: bad answer shape:', reply.error);
    return answer(502, 'The AI answered in the wrong shape. Try again.');
  }
  return json(200, { ok: true, reply: reply.value });
}

function answer(status: number, error: string, headers: Record<string, string> = {}): Response {
  return json(status, { ok: false, error }, headers);
}

function json(status: number, body: ChatResponseBody, headers: Record<string, string> = {}): Response {
  return new Response(JSON.stringify(body), {
    status,
    headers: { 'Content-Type': 'application/json; charset=utf-8', 'Cache-Control': 'no-store', ...headers },
  });
}
