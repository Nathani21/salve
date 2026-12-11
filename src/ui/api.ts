import { checkChatReply, type ChatReply, type ChatRequest } from '../lib/chat.js';
import { err, type Result } from '../lib/result.js';

/**
 * The browser's side of POST /api/chat. Always resolves to a Result with a message that can
 * be shown as it is: the server's own friendly error when it sent one, otherwise a plain
 * fallback. The server's answer is checked again here (it crossed the network).
 */
export async function sendChat(
  request: ChatRequest,
  fetchFn: typeof fetch = fetch,
  signal?: AbortSignal,
): Promise<Result<ChatReply>> {
  let response: Response;
  try {
    response = await fetchFn('/api/chat', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(request),
      signal,
    });
  } catch {
    return err('Could not reach salve. Check your connection and try again.');
  }

  let body: unknown;
  try {
    body = await response.json();
  } catch {
    return err(`Something went wrong (error ${response.status}). Try again.`);
  }

  if (typeof body === 'object' && body !== null) {
    const answer = body as { ok?: unknown; reply?: unknown; error?: unknown };
    if (answer.ok === true && response.ok) return checkChatReply(answer.reply);
    if (answer.ok === false && typeof answer.error === 'string' && answer.error.trim() !== '') {
      return err(answer.error.trim().slice(0, 300));
    }
  }
  return err(`Something went wrong (error ${response.status}). Try again.`);
}
