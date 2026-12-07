import { describe, expect, it } from 'vitest';
import {
  CLOSING_SENTENCE,
  SPEECH_STYLE,
  batchesOf,
  parseSilences,
  pcmSeconds,
  speechSpans,
  speechText,
  wordSpans,
  type PromptStyle,
} from './audio';

describe('batchesOf', () => {
  it('splits into groups, last one smaller', () => {
    expect(batchesOf([1, 2, 3, 4, 5, 6, 7, 8, 9, 10], 4)).toEqual([[1, 2, 3, 4], [5, 6, 7, 8], [9, 10]]);
  });

  it('returns no groups for an empty list', () => {
    expect(batchesOf([], 10)).toEqual([]);
  });

  it.each([0, -1, 2.5, Number.NaN])('rejects size %s', (size) => {
    expect(() => batchesOf([1], size)).toThrow(RangeError);
  });
});

describe('speechText', () => {
  const transcript = `salvē.\n\npuella.\n\n${CLOSING_SENTENCE}`;

  it('plain (default): only the words, one per paragraph, then the closing sentence', () => {
    expect(speechText(['salvē', 'puella'])).toBe(transcript);
  });

  it('spike: the instructions, then the same transcript', () => {
    expect(speechText(['salvē', 'puella'], 'spike')).toBe(`${SPEECH_STYLE}\n\n${transcript}`);
  });

  it('rejects an empty list', () => {
    expect(() => speechText([])).toThrow(RangeError);
  });

  it('rejects an unknown style', () => {
    expect(() => speechText(['salvē'], 'loud' as PromptStyle)).toThrow(RangeError);
  });
});

describe('pcmSeconds', () => {
  it('converts 16-bit mono bytes to seconds', () => {
    expect(pcmSeconds(48_000)).toBe(1);
    expect(pcmSeconds(120_000)).toBe(2.5);
  });
});

// Shortened from a real `ffmpeg -af silencedetect` log (Windows line endings).
const LOG = [
  'Input #0, wav, from \'batch.wav\':',
  '[silencedetect @ 000001] silence_start: 0',
  '[silencedetect @ 000001] silence_end: 0.42 | silence_duration: 0.42',
  '[silencedetect @ 000001] silence_start: 1.1',
  '[silencedetect @ 000001] silence_end: 2.9 | silence_duration: 1.8',
  '[silencedetect @ 000001] silence_start: 3.75',
  '[out#0/null @ 000002] video:0KiB audio:0KiB',
].join('\r\n');

describe('parseSilences', () => {
  it('reads each silence, and runs an open one to the end', () => {
    expect(parseSilences(LOG, 5)).toEqual([
      { start: 0, end: 0.42 },
      { start: 1.1, end: 2.9 },
      { start: 3.75, end: 5 },
    ]);
  });

  it('treats a slightly negative start as 0', () => {
    expect(parseSilences('silence_start: -0.002\nsilence_end: 0.5 | x', 3)).toEqual([{ start: 0, end: 0.5 }]);
  });

  it('returns nothing when there are no silences', () => {
    expect(parseSilences('Input #0, wav', 3)).toEqual([]);
  });
});

describe('speechSpans', () => {
  it('finds the words between silences, padded', () => {
    const spans = speechSpans(parseSilences(LOG, 5), 5);
    expect(spans).toEqual([
      { start: 0.34, end: 1.18 },
      { start: 2.82, end: 3.83 },
    ]);
  });

  it('keeps speech at the very start and end, clipped to the recording', () => {
    expect(speechSpans([{ start: 1, end: 2 }], 3)).toEqual([
      { start: 0, end: 1.08 },
      { start: 1.92, end: 3 },
    ]);
  });

  it('drops clicks shorter than a word', () => {
    const silences = [
      { start: 0, end: 1 },
      { start: 1.1, end: 2 },
    ];
    expect(speechSpans(silences, 3)).toEqual([{ start: 1.92, end: 3 }]);
  });

  it('is the whole recording when there is no silence', () => {
    expect(speechSpans([], 2)).toEqual([{ start: 0, end: 2 }]);
  });
});

describe('wordSpans', () => {
  const spans = [
    { start: 0, end: 1 },
    { start: 2, end: 3 },
    { start: 4, end: 6 },
  ];

  it('drops the closing sentence when the count is right', () => {
    expect(wordSpans(spans, 2)).toEqual([
      { start: 0, end: 1 },
      { start: 2, end: 3 },
    ]);
  });

  it.each([1, 3])('refuses %i words for 3 spans (merged or split words)', (count) => {
    expect(wordSpans(spans, count)).toBe(null);
  });
});