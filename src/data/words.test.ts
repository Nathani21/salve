import { describe, expect, it } from 'vitest';
import { checkWords } from '../lib/vocab';
import { WORDS } from './words';

describe('the word list', () => {
  it('has no problems', () => {
    expect(checkWords(WORDS)).toEqual([]);
  });

  it('starts with "salvē"', () => {
    expect(WORDS[0]?.lemma).toBe('salvē');
  });

  it('has a reasonable size for a starter list', () => {
    expect(WORDS.length).toBeGreaterThanOrEqual(50);
  });
});