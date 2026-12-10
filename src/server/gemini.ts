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
 * The text is then checked with parseChatReply.
 */
export function geminiText(response: unknown): Result<string> {
  const data = response as {
    candidates?: { finishReason?: string; content?: { parts?: { text?: unknown }[] } }[];
    promptFeedback?: { blockReason?: string };
  } | null;
  if (typeof data !== 'object' || data === null) return err('Gemini sent an empty answer.');
  if (data.promptFeedback?.blockReason) return err(`Gemini blocked the message (${data.promptFeedback.blockReason}).`);

  const candidate = data.candidates?.[0];
  const text = (candidate?.content?.parts ?? [])
    .map((part) => (typeof part.text === 'string' ? part.text : ''))
    .join('');
  if (text.trim() === '') return err(`Gemini sent no text (finishReason: ${candidate?.finishReason ?? 'unknown'}).`);
  if (candidate?.finishReason === 'MAX_TOKENS') return err('Gemini stopped before finishing the answer.');
  return ok(text);
}
