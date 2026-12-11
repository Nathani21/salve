import type { GlossaryEntry } from './chat.js';
import { stripMacrons } from './latin.js';
import type { Word } from './vocab.js';

/**
 * Tap-a-word: split a Latin line into words and the bits between them, and find a word's
 * meaning, first in the reply's own glossary, then in the beginner word list.
 */

export interface Token {
  text: string;
  /** True for a word that can be tapped; false for spaces and punctuation. */
  isWord: boolean;
}

/** The line split into words (letters, including ā, ē, …) and the text between them. Joining the tokens gives the line back. */
export function tokenize(line: string): Token[] {
  return line
    .normalize('NFC')
    .split(/(\p{L}+)/u)
    .filter((part) => part !== '')
    .map((part) => ({ text: part, isWord: /^\p{L}+$/u.test(part) }));
}

/** How words are compared: no macrons, lowercase ("Salvē" matches "salve"). */
export function wordKey(word: string): string {
  return stripMacrons(word.normalize('NFC')).toLowerCase();
}

/** The meaning of a tapped word, or null if neither the reply's glossary nor the word list knows it. */
export function lookupWord(
  word: string,
  glossary: readonly GlossaryEntry[],
  words: readonly Word[],
): GlossaryEntry | null {
  const key = wordKey(word);
  const fromReply = glossary.find((entry) => wordKey(entry.word) === key);
  if (fromReply) return fromReply;
  const known = words.find((w) => wordKey(w.lemma) === key);
  return known ? { word, lemma: known.lemma, meaning: known.meanings.join(', ') } : null;
}
