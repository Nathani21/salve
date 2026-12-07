/**
 * Pure helpers for `scripts/make-audio.ts`, which asks Gemini to read a batch of words
 * in one request (the free tier allows only 10 requests a day) and then cuts the
 * recording into one file per word at the pauses.
 */

/** Gemini TTS returns raw 16-bit mono PCM at this rate. */
export const SAMPLE_RATE = 24_000;

/** Speech shorter than this is a click or breath, not a word. */
export const MIN_WORD_SECONDS = 0.15;

/**
 * The instructions from the 3 Dec spike (the only request that has produced audio).
 * On 4 Dec every word-list request with instructions failed (400 "Model tried to generate
 * text" or finishReason OTHER), so the default style sends no instructions at all.
 */
export const SPEECH_STYLE =
  'Read the following Latin in restored classical Latin pronunciation: ' +
  'c and g are always hard (Caesar = KYE-sar), v sounds like English w, ' +
  'ae sounds like "eye", and vowels with a macron are held longer. ' +
  'Pause for about one second after each word.';

/** A real Latin sentence (no commas, so it stays one piece) at the end of every request; its audio is dropped. */
export const CLOSING_SENTENCE = 'Puella in vīllā habitat.';

export interface Span {
  /** Seconds from the start of the recording. */
  start: number;
  end: number;
}

/** Split a list into groups of `size` (the last group may be smaller). */
export function batchesOf<T>(items: readonly T[], size: number): T[][] {
  if (!Number.isInteger(size) || size < 1) throw new RangeError(`size must be a positive whole number, got ${size}`);
  const batches: T[][] = [];
  for (let i = 0; i < items.length; i += size) batches.push(items.slice(i, i + size));
  return batches;
}

/**
 * How the request is worded:
 * - plain: only the transcript, no instructions, so there is nothing for Gemini to "answer"
 * - spike: the pronunciation instructions from the 3 Dec spike, then the transcript
 */
export type PromptStyle = 'plain' | 'spike';
export const PROMPT_STYLES: readonly PromptStyle[] = ['plain', 'spike'];

/**
 * The text sent to Gemini. The transcript is one word per paragraph, each ending in a full
 * stop (a pause), then the closing sentence.
 */
export function speechText(lemmas: readonly string[], style: PromptStyle = 'plain'): string {
  if (lemmas.length === 0) throw new RangeError('speechText needs at least one word');
  if (!PROMPT_STYLES.includes(style)) throw new RangeError(`Unknown prompt style: ${String(style)}`);
  const transcript = `${lemmas.map((lemma) => `${lemma}.`).join('\n\n')}\n\n${CLOSING_SENTENCE}`;
  return style === 'spike' ? `${SPEECH_STYLE}\n\n${transcript}` : transcript;
}

/**
 * The spans for the words, dropping the closing sentence at the end. Null unless there is
 * exactly one span per word plus one for the sentence, because any other count means
 * words were merged or split and the files would get the wrong audio.
 */
export function wordSpans(spans: readonly Span[], wordCount: number): Span[] | null {
  return spans.length === wordCount + 1 ? spans.slice(0, wordCount) : null;
}

/** Length in seconds of raw 16-bit mono PCM. */
export function pcmSeconds(byteLength: number, sampleRate = SAMPLE_RATE): number {
  return byteLength / (sampleRate * 2);
}

/**
 * Silences from ffmpeg's `silencedetect` log (its stderr). A silence still open when
 * the log ends runs to the end of the recording.
 */
export function parseSilences(log: string, totalSeconds: number): Span[] {
  const silences: Span[] = [];
  let start: number | null = null;
  for (const line of log.split(/\r?\n/)) {
    const opened = /silence_start: (-?\d+(?:\.\d+)?)/.exec(line);
    if (opened) {
      start = Math.max(0, Number(opened[1]));
      continue;
    }
    const closed = /silence_end: (\d+(?:\.\d+)?)/.exec(line);
    if (closed && start !== null) {
      silences.push({ start, end: Number(closed[1]) });
      start = null;
    }
  }
  if (start !== null) silences.push({ start, end: totalSeconds });
  return silences;
}

/**
 * The spoken parts between the silences, widened by `pad` seconds on each side so
 * the edges of words are not cut off. Bits shorter than MIN_WORD_SECONDS are dropped.
 */
export function speechSpans(silences: readonly Span[], totalSeconds: number, pad = 0.08): Span[] {
  const spoken: Span[] = [];
  let cursor = 0;
  for (const silence of silences) {
    if (silence.start > cursor) spoken.push({ start: cursor, end: silence.start });
    cursor = Math.max(cursor, silence.end);
  }
  if (cursor < totalSeconds) spoken.push({ start: cursor, end: totalSeconds });

  return spoken
    .filter((span) => span.end - span.start >= MIN_WORD_SECONDS)
    .map((span) => ({
      start: round3(Math.max(0, span.start - pad)),
      end: round3(Math.min(totalSeconds, span.end + pad)),
    }));
}

function round3(n: number): number {
  return Math.round(n * 1000) / 1000;
}