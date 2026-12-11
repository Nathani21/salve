import { SCENES, findScene } from '../data/scenes.js';
import { WORDS } from '../data/words.js';
import { parseChatReply, parseChatRequest, sceneInstructions, type ChatReply } from '../lib/chat.js';
import { geminiRequestBody, geminiText, geminiUrl } from './gemini.js';
import { checkLimits, limitMessage, visitorId, type LimitCheck } from './limits.js';

/**
 * POST /api/chat: check the request, ask Gemini, check the answer, send it back.
 * Everything it needs from outside (the key, the model, fetch) is passed in, so tests
 * can run it with a fake Gemini. It never logs what anyone wrote.
 */

export interface ChatDeps {
  apiKey: string | undefined;
  model: string;
  fetch: typeof fetch;
  /** How long to wait for Gemini (the whole call, including reading its answer) before giving up. */
  timeoutMs?: number;
  /**
   * Rate limit checks, run before every Gemini call: the Upstash checks in production,
   * `[]` only when limits are switched off (local development), or 'missing' when they
   * should be on but aren't set up, in which case the chat refuses to run unprotected.
   */
  limits: readonly LimitCheck[] | 'missing';
  /** The current time in ms (for "try again in …"); defaults to Date.now. */
  now?: () => number;
}

/** What the browser gets: a reply, or a message it can show as it is. */
export type ChatResponseBody = { ok: true; reply: ChatReply } | { ok: false; error: string };

export const MAX_BODY_BYTES = 32_000;
const SCENE_IDS: ReadonlySet<string> = new Set(SCENES.map((s) => s.id));

export async function handleChat(request: Request, deps: ChatDeps): Promise<Response> {
  if (request.method !== 'POST') return answer(405, 'Use POST.', { Allow: 'POST' });
  if (!deps.apiKey) return answer(503, 'The chat is not set up yet (no API key on the server).');
  if (deps.limits === 'missing') return answer(503, 'The chat is not set up yet (no rate limiting on the server).');
  if (!isJsonContentType(request.headers.get('content-type'))) return answer(415, 'Send JSON.');

  const raw = await readLimitedText(request.body, MAX_BODY_BYTES);
  if (raw === null) return answer(413, 'The conversation is too large.');
  let body: unknown;
  try {
    body = JSON.parse(raw);
  } catch {
    return answer(400, 'The request was not valid JSON.');
  }

  const parsed = parseChatRequest(body, SCENE_IDS);
  if (!parsed.ok) return answer(400, parsed.error);
  const scene = findScene(parsed.value.sceneId)!;

  // Only valid requests count against the limits, so a broken page can't use up anyone's allowance.
  const limited = await checkLimits(deps.limits, await visitorId(request.headers), (deps.now ?? Date.now)());
  if (!limited.ok) {
    return answer(429, limitMessage(limited), { 'Retry-After': String(limited.retryAfterSeconds) });
  }

  const gemini = await callGemini(deps, geminiRequestBody(sceneInstructions(scene, WORDS), parsed.value.messages));
  switch (gemini.kind) {
    case 'timeout':
      return answer(504, 'The AI took too long. Try again.');
    case 'unreachable':
      return answer(504, 'Could not reach the AI. Try again.');
    case 'busy':
      return answer(503, 'The AI is busy or out of free messages for today. Try again later.');
    case 'failed':
      return answer(502, 'The AI could not answer. Try again.');
    case 'answered':
      break;
  }

  const text = geminiText(gemini.json);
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

/** True for `application/json`, in any case, with or without parameters such as `; charset=utf-8`. */
export function isJsonContentType(header: string | null): boolean {
  const mediaType = (header ?? '').split(';')[0]!.trim().toLowerCase();
  return mediaType === 'application/json';
}

/**
 * The body as text, or null as soon as it passes `maxBytes`: reading stops and the stream
 * is cancelled, so a huge upload is never held in memory.
 */
export async function readLimitedText(
  body: ReadableStream<Uint8Array> | null,
  maxBytes: number,
): Promise<string | null> {
  if (!body) return '';
  const reader = body.getReader();
  const decoder = new TextDecoder();
  let total = 0;
  let text = '';
  for (;;) {
    const { done, value } = await reader.read();
    if (done) break;
    total += value.byteLength;
    if (total > maxBytes) {
      await reader.cancel();
      return null;
    }
    text += decoder.decode(value, { stream: true });
  }
  return text + decoder.decode();
}

type GeminiOutcome =
  | { kind: 'answered'; json: unknown }
  | { kind: 'busy' | 'failed' | 'timeout' | 'unreachable' };

/**
 * One call to Gemini, from sending to reading the whole answer, inside one error boundary.
 * The timeout covers reading the body too, and the signal tells a timeout apart from other failures.
 */
async function callGemini(deps: ChatDeps, requestBody: unknown): Promise<GeminiOutcome> {
  const signal = AbortSignal.timeout(deps.timeoutMs ?? 25_000);
  try {
    const response = await deps.fetch(geminiUrl(deps.model), {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', 'x-goog-api-key': deps.apiKey! },
      body: JSON.stringify(requestBody),
      signal,
    });

    if (response.status === 429 || response.status === 503) {
      console.error(`chat: Gemini busy or out of quota (${response.status})`);
      await response.body?.cancel();
      return { kind: 'busy' };
    }
    if (!response.ok) {
      // The status and Gemini's own message help debugging; they hold no user text.
      console.error('chat: Gemini error', response.status, (await response.text()).slice(0, 300));
      return { kind: 'failed' };
    }
    return { kind: 'answered', json: await response.json() };
  } catch (error) {
    if (signal.aborted) {
      console.error('chat: Gemini timed out');
      return { kind: 'timeout' };
    }
    const reaching = error instanceof TypeError && error.message === 'fetch failed';
    console.error('chat: Gemini request failed', String(error).slice(0, 200));
    return { kind: reaching ? 'unreachable' : 'failed' };
  }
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
