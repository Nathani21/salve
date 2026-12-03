import { describe, expect, it } from 'vitest';
import { stripMacrons } from './latin';

describe('stripMacrons', () => {
  it.each([
    ['amīcus', 'amicus'],
    ['vēnī, vīdī, vīcī', 'veni, vidi, vici'],
    ['Ā Ē Ī Ō Ū Ȳ', 'A E I O U Y'],
    ['puella', 'puella'],
    ['', ''],
  ])('%s -> %s', (input, expected) => {
    expect(stripMacrons(input)).toBe(expected);
  });

  it('keeps other accents', () => {
    expect(stripMacrons('poëta')).toBe('poëta');
  });

  it('handles macrons typed as a separate combining mark', () => {
    expect(stripMacrons('ro\u0304ma')).toBe('roma');
  });
});