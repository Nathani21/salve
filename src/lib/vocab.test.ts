import { describe, expect, it } from 'vitest';
import { baseId, checkWords, type Adjective, type Noun, type Verb, type Word } from './vocab';

const noun: Noun = {
  id: 'puella', lemma: 'puella', pos: 'noun', genitive: 'puellae', gender: 'f', declension: 1, meanings: ['girl'],
};
const verb: Verb = {
  id: 'amo', lemma: 'amō', pos: 'verb', parts: ['amō', 'amāre', 'amāvī', 'amātum'], conjugation: 1, meanings: ['to love'],
};
const adjective: Adjective = { id: 'bonus', lemma: 'bonus', pos: 'adjective', forms: ['bonus', 'bona', 'bonum'], meanings: ['good'] };

/** Problems for one word, without the "word 1 (id): " prefix. */
function problemsFor(word: Word): string[] {
  return checkWords([word]).map((p) => p.replace(/^word \d+ \([^)]*\): /, ''));
}

describe('baseId', () => {
  it.each([
    ['amō', 'amo'],
    ['Rōma', 'roma'],
    ['puella', 'puella'],
  ])('%s -> %s', (lemma, id) => {
    expect(baseId(lemma)).toBe(id);
  });
});

describe('checkWords', () => {
  it('accepts good words', () => {
    expect(checkWords([noun, verb, adjective])).toEqual([]);
  });

  it('accepts an id with a suffix for homographs', () => {
    expect(problemsFor({ ...noun, id: 'puella-girl' })).toEqual([]);
  });

  it('accepts a verb with only 3 principal parts', () => {
    expect(problemsFor({ ...verb, parts: ['amō', 'amāre', 'amāvī'] })).toEqual([]);
  });

  it('reports duplicate ids with the word number', () => {
    expect(checkWords([noun, adjective, noun])).toEqual(['word 3 (puella): duplicate id']);
  });

  it.each([
    ['uppercase', 'Puella'],
    ['macron', 'puellā'],
    ['space', 'pu ella'],
    ['empty', ''],
  ])('rejects a bad id (%s)', (_, id) => {
    expect(problemsFor({ ...noun, id })).toContain('id must be lowercase letters, with optional -suffix');
  });

  it('rejects an id that does not match the lemma', () => {
    expect(problemsFor({ ...noun, id: 'girl' })).toEqual(['id should be "puella" (or "puella-something")']);
  });

  it('rejects a macron typed as a separate combining mark', () => {
    expect(problemsFor({ ...verb, lemma: 'amō', parts: ['amō', 'amāre', 'amāvī', 'amātum'] })).toContain(
      'lemma "amō" has characters that are not Latin letters',
    );
  });

  it.each<[string, string[]]>([
    ['no meanings', []],
    ['empty meaning', ['']],
    ['untrimmed meaning', [' girl']],
  ])('rejects bad meanings (%s)', (_, meanings) => {
    expect(problemsFor({ ...noun, meanings }).length).toBe(1);
  });

  it('rejects a bad genitive', () => {
    expect(problemsFor({ ...noun, genitive: 'puellae.' })).toEqual([
      'genitive "puellae." has characters that are not Latin letters',
    ]);
  });

  it('rejects verbs with the wrong principal parts', () => {
    expect(problemsFor({ ...verb, parts: ['amō', 'amāre'] })).toEqual(['verbs need 3 or 4 principal parts']);
    expect(problemsFor({ ...verb, parts: ['amo', 'amāre', 'amāvī', 'amātum'] })).toEqual([
      'first principal part must equal the lemma',
    ]);
    expect(problemsFor({ ...verb, parts: ['amō', 'amāre', 'amāvī', 'amātum,'] })).toEqual([
      'principal parts must be Latin letters',
    ]);
  });

  it('rejects adjectives with the wrong forms', () => {
    expect(problemsFor({ ...adjective, forms: ['bonus'] })).toEqual(['adjectives need 2 or 3 forms']);
    expect(problemsFor({ ...adjective, forms: ['bona', 'bonus', 'bonum'] })).toEqual(['first form must equal the lemma']);
    expect(problemsFor({ ...adjective, forms: ['bonus', 'bona.', 'bonum'] })).toEqual(['forms must be Latin letters']);
  });
});