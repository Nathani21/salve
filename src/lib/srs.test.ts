import { describe, expect, it } from 'vitest';
import {
  DAY_MS,
  MIN_EASE,
  RELEARN_MS,
  START_EASE,
  isDue,
  newCard,
  review,
  type CardState,
  type Grade,
} from './srs';

const NOW = Date.UTC(2026, 11, 3, 12, 0); // 3 Dec 2026, 12:00 UTC

/** Review a new card with each grade in turn, one review per due date. */
function play(grades: Grade[]): CardState {
  let card = newCard(NOW);
  for (const grade of grades) card = review(card, grade, card.due);
  return card;
}

describe('newCard', () => {
  it('starts with no history and is due straight away', () => {
    expect(newCard(NOW)).toEqual({ reps: 0, interval: 0, ease: START_EASE, lapses: 0, due: NOW });
    expect(isDue(newCard(NOW), NOW)).toBe(true);
  });
});

describe('review: first two reviews', () => {
  it.each([
    ['hard', 1],
    ['good', 1],
    ['easy', 4],
  ] as const)('first review "%s" gives %i day(s)', (grade, days) => {
    const card = review(newCard(NOW), grade, NOW);
    expect(card.reps).toBe(1);
    expect(card.interval).toBe(days);
    expect(card.due).toBe(NOW + days * DAY_MS);
  });

  it.each([
    ['hard', 3],
    ['good', 6],
    ['easy', 8],
  ] as const)('second review "%s" gives %i days', (grade, days) => {
    expect(play(['good', grade]).interval).toBe(days);
  });
});

describe('review: later reviews', () => {
  it('"good" multiplies the gap by the ease (6 days x 2.5 = 15)', () => {
    expect(play(['good', 'good', 'good']).interval).toBe(15);
  });

  it('"hard" grows the gap slowly and lowers the ease', () => {
    const card = play(['good', 'good', 'hard']);
    expect(card.interval).toBe(7); // round(6 x 1.2)
    expect(card.ease).toBe(2.35);
  });

  it('"easy" grows the gap fastest and raises the ease', () => {
    const card = play(['good', 'good', 'easy']);
    expect(card.ease).toBe(2.65);
    expect(card.interval).toBe(21); // round(6 x 2.65 x 1.3)
  });

  it('always moves forward at least one day, even at the lowest ease', () => {
    const stuck: CardState = { reps: 5, interval: 2, ease: MIN_EASE, lapses: 0, due: NOW };
    expect(review(stuck, 'hard', NOW).interval).toBe(3); // round(2 x 1.2) = 2, bumped to 3
  });
});

describe('review: again', () => {
  it('sends a learned card back to the start in 10 minutes and counts a lapse', () => {
    const learned = play(['good', 'good', 'good']);
    const card = review(learned, 'again', NOW);
    expect(card).toEqual({ reps: 0, interval: 0, ease: 2.3, lapses: 1, due: NOW + RELEARN_MS });
  });

  it('does not count a lapse for a card that was never learned', () => {
    expect(review(newCard(NOW), 'again', NOW).lapses).toBe(0);
  });

  it('never lowers the ease below the minimum', () => {
    const card = play(['again', 'again', 'again', 'again', 'again', 'again', 'again', 'again']);
    expect(card.ease).toBe(MIN_EASE);
  });
});

describe('ease rounding', () => {
  it('does not drift after many ups and downs', () => {
    let card = play(['good', 'good']);
    for (let i = 0; i < 20; i++) {
      card = review(card, 'easy', card.due);
      card = review(card, 'hard', card.due);
    }
    expect(card.ease).toBe(START_EASE);
  });
});

describe('isDue', () => {
  it('is due at the due time, not one millisecond before', () => {
    const card = review(newCard(NOW), 'good', NOW);
    expect(isDue(card, card.due - 1)).toBe(false);
    expect(isDue(card, card.due)).toBe(true);
  });
});

describe('review does not change its input', () => {
  it('returns a new object', () => {
    const card = newCard(NOW);
    const copy = { ...card };
    review(card, 'good', NOW);
    expect(card).toEqual(copy);
  });
});

describe('programmer mistakes', () => {
  it('rejects an unknown grade', () => {
    expect(() => review(newCard(NOW), 'perfect' as Grade, NOW)).toThrow(RangeError);
  });

  it.each([Number.NaN, Number.POSITIVE_INFINITY])('rejects now = %s', (bad) => {
    expect(() => newCard(bad)).toThrow(RangeError);
    expect(() => review(newCard(NOW), 'good', bad)).toThrow(RangeError);
    expect(() => isDue(newCard(NOW), bad)).toThrow(RangeError);
  });
});