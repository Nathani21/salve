import { stripMacrons } from './latin.js';

/**
 * Vocabulary types and the rules every word in the word list must follow.
 * The list itself is in `src/data/words.ts`; a test runs `checkWords` on it,
 * so a typo in the data fails CI instead of reaching the site.
 */

/** Masculine, feminine, neuter, or common (either m or f, like `cīvis`: dictionaries mark it "c."). */
export type Gender = 'm' | 'f' | 'n' | 'c';
export type Declension = 1 | 2 | 3 | 4 | 5;
/** '3io' is the third conjugation with -iō verbs (capiō, capere). */
export type Conjugation = 1 | 2 | 3 | '3io' | 4 | 'irregular';

interface BaseWord {
  /** Lowercase, no macrons; also the audio file name. Homographs get a suffix: `liber-book`. */
  id: string;
  /** Dictionary headword with macrons: `puella`, `amō`, `bonus`. */
  lemma: string;
  /** English meanings, most common first. */
  meanings: string[];
}

export interface Noun extends BaseWord {
  pos: 'noun';
  /** Genitive singular (gives the stem): `puellae`, `rēgis`. */
  genitive: string;
  gender: Gender;
  declension: Declension;
}

export interface Verb extends BaseWord {
  pos: 'verb';
  /** Principal parts, first one = lemma: `amō, amāre, amāvī, amātum` (3 parts if there is no supine). */
  parts: string[];
  conjugation: Conjugation;
}

export interface Adjective extends BaseWord {
  pos: 'adjective';
  /** Masculine, feminine, neuter (`bonus, bona, bonum`) or two forms (`fortis, forte`). */
  forms: string[];
}

export interface OtherWord extends BaseWord {
  pos: 'adverb' | 'preposition' | 'conjunction' | 'pronoun' | 'interjection';
}

export type Word = Noun | Verb | Adjective | OtherWord;

/** Latin letters, with macrons as single precomposed characters (NFC). */
const LATIN_WORD = /^[a-zA-ZāēīōūȳĀĒĪŌŪȲ]+$/;
const ID = /^[a-z]+(-[a-z]+)*$/;

/** The id a lemma should have: `amō` -> `amo`. */
export function baseId(lemma: string): string {
  return stripMacrons(lemma).toLowerCase();
}

/**
 * Every problem found in a word list, as readable messages (empty = all good).
 * Checks ids, Latin spelling, meanings, and the forms each part of speech needs.
 */
export function checkWords(words: readonly Word[]): string[] {
  const problems: string[] = [];
  const seen = new Set<string>();

  words.forEach((word, index) => {
    const where = `word ${index + 1} (${word.id || '?'})`;
    const add = (message: string) => problems.push(`${where}: ${message}`);

    if (!ID.test(word.id)) add('id must be lowercase letters, with optional -suffix');
    if (seen.has(word.id)) add('duplicate id');
    seen.add(word.id);

    if (!LATIN_WORD.test(word.lemma)) add(`lemma "${word.lemma}" has characters that are not Latin letters`);
    const base = baseId(word.lemma);
    if (word.id !== base && !word.id.startsWith(`${base}-`)) add(`id should be "${base}" (or "${base}-something")`);

    if (word.meanings.length === 0) add('needs at least one meaning');
    if (word.meanings.some((m) => m.trim() === '' || m !== m.trim())) add('meanings must be non-empty and trimmed');

    switch (word.pos) {
      case 'noun':
        if (!LATIN_WORD.test(word.genitive)) add(`genitive "${word.genitive}" has characters that are not Latin letters`);
        break;
      case 'verb':
        if (word.parts.length < 3 || word.parts.length > 4) add('verbs need 3 or 4 principal parts');
        if (word.parts[0] !== word.lemma) add('first principal part must equal the lemma');
        if (word.parts.some((p) => !LATIN_WORD.test(p))) add('principal parts must be Latin letters');
        break;
      case 'adjective':
        if (word.forms.length < 2 || word.forms.length > 3) add('adjectives need 2 or 3 forms');
        if (word.forms[0] !== word.lemma) add('first form must equal the lemma');
        if (word.forms.some((f) => !LATIN_WORD.test(f))) add('forms must be Latin letters');
        break;
      default:
        break;
    }
  });

  return problems;
}