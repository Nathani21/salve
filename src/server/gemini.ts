import { REPLY_SCHEMA, type ChatMessage } from '../lib/chat.js';
import { err, ok, type Result } from '../lib/result.js';

/**
 * Talking to the Gemini API: building the request body and reading the answer.
 * Pure (no network), so every case can be tested; `chat-handler.ts` does the fetch.
 */

/** Gemini 3.1 Flash-Lite: 500 free requests a day (AI Studio, 4 Dec 2026). Override with GEMINI_MODEL. */
export const DEFAULT_MODEL = 'gemini-3.1-flash-lite';

export function geminiUrl(model: string): string {
  if (!/^[a-z0-9.-]+$/.test(model)) throw new RangeError(`Odd model name: ${model}`);
  return `https://generativelanguage.googleapis.com/v1beta/models/${model}:generateContent`;
}

interface GeminiContent {
  role: 'user' | 'model';
  parts: { text: string }[];
}

/**
 * The generateContent body: the scene instructions, the conversation, and a JSON schema
 * for the answer. Gemini wants turns to start with the user and to alternate, so the
 * conversation starts with a stage direction and same-role neighbours are joined.
 */
export function geminiRequestBody(instructions: string, messages: readonly ChatMessage[]) {
  const contents: GeminiContent[] = [{ role: 'user', parts: [{ text: '(The scene begins.)' }] }];
  for (const message of messages) {
    const role = message.role === 'learner' ? 'user' : 'model';
    const last = contents[contents.length - 1]!;
    if (last.role === role) {
      last.parts[0]!.text += `\n${message.text}`;
    } else {
      contents.push({ role, parts: [{ text: message.text }] });
    }
  }
  return {
    systemInstruction: { parts: [{ text: instructions }] },
    contents,
    generationConfig: {
      responseMimeType: 'application/json',
      responseJsonSchema: REPLY_SCHEMA,
      temperature: 0.7,
      maxOutputTokens: 1024,
    },
  };
}

/**
 * The answer's text from a generateContent response (any JSON), or why there isn't one.
 * Every level is checked, because a broken answer must become a friendly error, not a crash.
 * The text is then checked with parseChatReply.
 */
export function geminiText(response: unknown): Result<string> {
  if (!isObject(response)) return err('Gemini sent an empty answer.');

  const feedback = response.promptFeedback;
  if (isObject(feedback) && typeof feedback.blockReason === 'string') {
    return err(`Gemini blocked the message (${feedback.blockReason}).`);
  }

  const candidates = response.candidates;
  if (candidates !== undefined && !Array.isArray(candidates)) return err('Gemini sent candidates in the wrong shape.');
  const candidate: unknown = candidates?.[0];
  const finishReason = isObject(candidate) && typeof candidate.finishReason === 'string' ? candidate.finishReason : 'unknown';

  const content = isObject(candidate) ? candidate.content : undefined;
  const parts = isObject(content) ? content.parts : undefined;
  if (parts !== undefined && !Array.isArray(parts)) return err('Gemini sent parts in the wrong shape.');

  const text = (parts ?? []).map((part: unknown) => (isObject(part) && typeof part.text === 'string' ? part.text : '')).join('');
  if (text.trim() === '') return err(`Gemini sent no text (finishReason: ${finishReason}).`);
  if (finishReason === 'MAX_TOKENS') return err('Gemini stopped before finishing the answer.');
  return ok(text);
}

function isObject(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}
