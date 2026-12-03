/**
 * Spaced repetition, based on SM-2 (the algorithm behind early Anki).
 *
 * Each card remembers how many times in a row it was recalled (`reps`), how long the
 * last gap was (`interval`, in days), how easy it is for you (`ease`), and when it is
 * next due (`due`, a timestamp in milliseconds). After each review you grade yourself:
 *
 * - again: forgot it. Seen again in 10 minutes, back to the start, a bit less easy
 * - hard:  recalled with effort. Shorter gap, a bit less easy
 * - good:  recalled. Normal gap
 * - easy:  instant. Longer gap, a bit easier
 */

export type Grade = 'again' | 'hard' | 'good' | 'easy';

export const GRADES: readonly Grade[] = ['again', 'hard', 'good', 'easy'];

export interface CardState {
  /** Correct reviews in a row (reset to 0 by "again"). */
  reps: number;
  /** Days between the last review and the next one (0 while new or relearning). */
  interval: number;
  /** Ease factor: how much the gap grows after "good". Starts at 2.5, never below 1.3. */
  ease: number;
  /** Times the card was forgotten after being learned at least once. */
  lapses: number;
  /** When the card is next due, in milliseconds since 1970 (UTC). */
  due: number;
}

export const DAY_MS = 86_400_000;
export const RELEARN_MS = 10 * 60_000;
export const START_EASE = 2.5;
export const MIN_EASE = 1.3;

const EASE_CHANGE: Record<Grade, number> = { again: -0.2, hard: -0.15, good: 0, easy: 0.15 };

/** Gaps in days for the first two successful reviews (SM-2 uses 1 day, then 6 days). */
const FIRST_INTERVAL: Record<Exclude<Grade, 'again'>, number> = { hard: 1, good: 1, easy: 4 };
const SECOND_INTERVAL: Record<Exclude<Grade, 'again'>, number> = { hard: 3, good: 6, easy: 8 };

function checkTime(now: number): void {
  if (!Number.isFinite(now)) throw new RangeError(`now must be a finite timestamp, got ${now}`);
}

/** A card that has never been reviewed; due straight away. */
export function newCard(now: number): CardState {
  checkTime(now);
  return { reps: 0, interval: 0, ease: START_EASE, lapses: 0, due: now };
}

/** True when the card should be shown at time `now` (pass the end of today to include later today). */
export function isDue(card: CardState, now: number): boolean {
  checkTime(now);
  return card.due <= now;
}

/** The card's next state after grading it at time `now`. Never changes `card` itself. */
export function review(card: CardState, grade: Grade, now: number): CardState {
  checkTime(now);
  if (!GRADES.includes(grade)) throw new RangeError(`Unknown grade: ${String(grade)}`);

  const ease = Math.max(MIN_EASE, round2(card.ease + EASE_CHANGE[grade]));

  if (grade === 'again') {
    return {
      reps: 0,
      interval: 0,
      ease,
      lapses: card.reps > 0 ? card.lapses + 1 : card.lapses,
      due: now + RELEARN_MS,
    };
  }

  let interval: number;
  if (card.reps === 0) {
    interval = FIRST_INTERVAL[grade];
  } else if (card.reps === 1) {
    interval = SECOND_INTERVAL[grade];
  } else {
    const factor = grade === 'hard' ? 1.2 : grade === 'good' ? ease : ease * 1.3;
    // Always move forward at least one day, so a card can never get stuck.
    interval = Math.max(card.interval + 1, Math.round(card.interval * factor));
  }

  return { reps: card.reps + 1, interval, ease, lapses: card.lapses, due: now + interval * DAY_MS };
}

/** Round to 2 decimal places, so repeated +0.15 / -0.15 doesn't drift (2.5 + 0.15 - 0.15). */
function round2(n: number): number {
  return Math.round(n * 100) / 100;
}