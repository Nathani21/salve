import { describe, expect, it } from 'vitest';
import { WORDS } from '../data/words.js';
import { lookupWord, tokenize, wordKey } from './gloss.js';

describe('tokenize', () => {
  it('splits words from spaces and punctuation', () => {
    expect(tokenize('Salvē, Nathaniel!')).toEqual([
      { text: 'Salvē', isWord: true },
      { text: ', ', isWord: false },
      { text: 'Nathaniel', isWord: true },
      { text: '!', isWord: false },
    ]);
  });

  it('gives the line back when the tokens are joined', () => {
    const line = 'Quid est nōmen tibi? Ego sum Mārcus.';
    expect(tokenize(line).map((t) => t.text).join('')).toBe(line);
  });

  it('keeps a macron typed as a separate mark inside its word (NFC)', () => {
    expect(tokenize('salvē')).toEqual([{ text: 'salvē', isWord: true }]);
  });

  it('returns nothing for an empty line', () => {
    expect(tokenize('')).toEqual([]);
  });
});

describe('wordKey', () => {
  it('ignores macrons and case', () => {
    expect(wordKey('Salvē')).toBe('salve');
    expect(wordKey('MĀRCUS')).toBe('marcus');
  });
});

describe('lookupWord', () => {
  const glossary = [{ word: 'valēs', lemma: 'valeō', meaning: 'to be well' }];

  it("uses the reply's glossary first, ignoring macrons and case", () => {
    expect(lookupWord('Vales', glossary, WORDS)).toEqual(glossary[0]);
  });

  it('falls back to the beginner word list', () => {
    expect(lookupWord('Puella', [], WORDS)).toEqual({ word: 'Puella', lemma: 'puella', meaning: 'girl' });
  });

  it('joins all meanings from the word list', () => {
    expect(lookupWord('via', [], WORDS)?.meaning).toBe('road, way');
  });

  it('returns null for an unknown word', () => {
    expect(lookupWord('Nathaniel', glossary, WORDS)).toBe(null);
  });
});
