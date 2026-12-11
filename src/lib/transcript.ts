import type { Scene } from '../data/scenes.js';
import {
  LIMITS,
  cleanCorrections,
  cleanGlossary,
  cleanSuggestions,
  recentMessages,
  type ChatMessage,
  type ChatReply,
  type Correction,
  type GlossaryEntry,
  type Role,
  type Suggestion,
} from './chat.js';

/**
 * One conversation in one scene, as the page shows and saves it. Pure: every change
 * returns a new transcript, so the page can re-render from it and tests can check it.
 */

export interface Turn {
  role: Role;
  text: string;
  /** Character lines: the English, shown on request. */
  translation?: string;
  /** Character lines: meanings of the words in the line. */
  glossary?: GlossaryEntry[];
  /** Character lines: replies the learner could send next. */
  suggestions?: Suggestion[];
  /** Learner lines: mistakes, filled in when the character answers. */
  corrections?: Correction[];
}

export interface Transcript {
  sceneId: string;
  turns: Turn[];
  goalReached: boolean;
}

/**
 * How many turns a conversation keeps after each reply (older ones are dropped; requests only
 * send the last few anyway). A saved conversation may hold one more: a message still waiting
 * for its reply.
 */
export const MAX_SAVED_TURNS = 200;

/** A new conversation: the character's opening line, with the scene's starter replies as suggestions. */
export function startTranscript(scene: Scene): Transcript {
  return {
    sceneId: scene.id,
    turns: [
      {
        role: 'character',
        text: scene.opening.latin,
        translation: scene.opening.english,
        glossary: [],
        suggestions: scene.starters.map((p) => ({ latin: p.latin, english: p.english })),
      },
    ],
    goalReached: false,
  };
}

/**
 * Add what the learner wrote (trimmed, NFC). Nothing is dropped here: if the send fails, the
 * conversation must be exactly as before. Throws on empty or over-long text (the page checks
 * first; see `learnerTextProblem`).
 */
export function addLearnerTurn(transcript: Transcript, text: string): Transcript {
  const problem = learnerTextProblem(text);
  if (problem) throw new RangeError(`addLearnerTurn: ${problem}`);
  return { ...transcript, turns: [...transcript.turns, { role: 'learner', text: cleanText(text) }] };
}

/** Why this text can't be sent as a learner message, or null if it can. */
export function learnerTextProblem(text: string): string | null {
  const clean = cleanText(text);
  if (clean === '') return 'Write something first.';
  if (clean.length > LIMITS.maxMessageLength) {
    return `That message is too long (${clean.length} characters; at most ${LIMITS.maxMessageLength}).`;
  }
  return null;
}

/** Take back the last learner line (when sending it failed), returning the transcript and the text. */
export function removeLastLearnerTurn(transcript: Transcript): { transcript: Transcript; text: string } | null {
  const last = transcript.turns[transcript.turns.length - 1];
  if (last?.role !== 'learner') return null;
  return { transcript: { ...transcript, turns: transcript.turns.slice(0, -1) }, text: last.text };
}

/** Add the character's answer: its corrections go on the learner's last line, its reply becomes a new line. */
export function addReply(transcript: Transcript, reply: ChatReply): Transcript {
  const turns = transcript.turns.slice();
  const last = turns[turns.length - 1];
  if (last?.role === 'learner') turns[turns.length - 1] = { ...last, corrections: reply.corrections };
  turns.push({
    role: 'character',
    text: reply.reply,
    translation: reply.translation,
    glossary: reply.glossary,
    suggestions: reply.suggestions,
  });
  return { ...transcript, turns: keepRecent(turns), goalReached: transcript.goalReached || reply.goalReached };
}

/** What to send to /api/chat: the last turns as plain messages. */
export function requestMessages(transcript: Transcript): ChatMessage[] {
  return recentMessages(transcript.turns.map(({ role, text }) => ({ role, text })));
}

/** The suggestions to offer now: the last line's, if the character spoke last. */
export function currentSuggestions(transcript: Transcript): Suggestion[] {
  const last = transcript.turns[transcript.turns.length - 1];
  return last?.role === 'character' ? (last.suggestions ?? []) : [];
}

/**
 * A saved conversation read back from storage (any JSON), or null if it isn't a valid
 * one for this scene. Saved data is untrusted: anyone can edit localStorage.
 */
export function parseTranscript(data: unknown, sceneId: string): Transcript | null {
  if (!isObject(data) || data.sceneId !== sceneId || typeof data.goalReached !== 'boolean') return null;
  // One turn over the cap is allowed: a message still waiting for its reply.
  if (!Array.isArray(data.turns) || data.turns.length === 0 || data.turns.length > MAX_SAVED_TURNS + 1) return null;

  const turns: Turn[] = [];
  for (const item of data.turns) {
    const turn = parseTurn(item);
    if (!turn) return null;
    turns.push(turn);
  }
  return { sceneId, turns, goalReached: data.goalReached };
}

function parseTurn(item: unknown): Turn | null {
  if (!isObject(item) || typeof item.text !== 'string') return null;
  const text = cleanText(item.text);
  if (text === '') return null;

  if (item.role === 'learner') {
    if (text.length > LIMITS.maxMessageLength) return null;
    const corrections = item.corrections === undefined ? undefined : cleanCorrections(item.corrections);
    if (corrections === null) return null;
    return corrections ? { role: 'learner', text, corrections } : { role: 'learner', text };
  }
  if (item.role === 'character') {
    if (text.length > LIMITS.maxReplyLength) return null;
    const glossary = cleanGlossary(item.glossary);
    const suggestions = cleanSuggestions(item.suggestions);
    if (!glossary || !suggestions) return null;
    const translation = typeof item.translation === 'string' ? item.translation.trim() : '';
    return { role: 'character', text, translation, glossary, suggestions };
  }
  return null;
}

function cleanText(text: string): string {
  return text.normalize('NFC').trim();
}

function keepRecent(turns: Turn[]): Turn[] {
  return turns.length > MAX_SAVED_TURNS ? turns.slice(turns.length - MAX_SAVED_TURNS) : turns;
}

function isObject(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}
