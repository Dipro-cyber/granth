import type { Flashcard, ReviewRating } from '../types';

export const DAY_MS = 24 * 60 * 60 * 1000;
const MINUTE_MS = 60 * 1000;

export function createInitialFlashcard(params: {
  id: string;
  chapterId: string;
  front: string;
  back: string;
  conceptTerm: string;
  language?: Flashcard['language'];
  now?: number;
}): Flashcard {
  return {
    id: params.id,
    chapterId: params.chapterId,
    front: params.front,
    back: params.back,
    conceptTerm: params.conceptTerm,
    language: params.language ?? 'en-IN',
    repetitions: 0,
    intervalDays: 0,
    easeFactor: 2.5,
    lapses: 0,
    dueAt: params.now ?? Date.now(),
  };
}

/**
 * Pure SM-2 spaced repetition update.
 * Rating mapping: 1=Again, 2=Hard, 3=Good, 4=Easy
 */
export function reviewCard(
  card: Flashcard,
  rating: ReviewRating,
  now: number = Date.now()
): Flashcard {
  let { repetitions, intervalDays, easeFactor, lapses } = card;

  if (rating === 1) {
    repetitions = 0;
    lapses += 1;
    intervalDays = 0;
    easeFactor = Math.max(1.3, Number((easeFactor - 0.2).toFixed(2)));
    return {
      ...card,
      repetitions,
      intervalDays,
      easeFactor,
      lapses,
      lastReviewedAt: now,
      dueAt: now + 10 * MINUTE_MS,
    };
  }

  if (rating === 2) {
    easeFactor = Math.max(1.3, Number((easeFactor - 0.14).toFixed(2)));
    if (repetitions === 0) {
      intervalDays = 0.5;
    } else {
      intervalDays = Math.max(1, Math.round(intervalDays * 1.2));
    }
    repetitions += 1;
  } else if (rating === 3) {
    if (repetitions === 0) {
      intervalDays = 1;
    } else if (repetitions === 1) {
      intervalDays = 6;
    } else {
      intervalDays = Math.max(2, Math.round(intervalDays * easeFactor));
    }
    repetitions += 1;
  } else {
    easeFactor = Number(Math.min(3.2, easeFactor + 0.15).toFixed(2));
    if (repetitions === 0) {
      intervalDays = 4;
    } else if (repetitions === 1) {
      intervalDays = 10;
    } else {
      intervalDays = Math.max(4, Math.round(intervalDays * easeFactor * 1.3));
    }
    repetitions += 1;
  }

  return {
    ...card,
    repetitions,
    intervalDays,
    easeFactor,
    lapses,
    lastReviewedAt: now,
    dueAt: now + intervalDays * DAY_MS,
  };
}

export function formatIntervalLabel(days: number, isAgain = false): string {
  if (isAgain || days === 0) return '10 min';
  if (days < 1) {
    const hours = Math.max(1, Math.round(days * 24));
    return `${hours} ${hours === 1 ? 'hr' : 'hrs'}`;
  }
  if (days === 1) return '1 day';
  if (days < 30) return `${days} days`;
  const months = Math.round(days / 30);
  return months === 1 ? '1 mo' : `${months} mos`;
}

export function previewIntervals(
  card: Flashcard,
  now: number = Date.now()
): Record<ReviewRating, string> {
  return {
    1: formatIntervalLabel(reviewCard(card, 1, now).intervalDays, true),
    2: formatIntervalLabel(reviewCard(card, 2, now).intervalDays),
    3: formatIntervalLabel(reviewCard(card, 3, now).intervalDays),
    4: formatIntervalLabel(reviewCard(card, 4, now).intervalDays),
  };
}

export function isCardDue(card: Flashcard, now: number = Date.now()): boolean {
  return card.dueAt <= now;
}

export function getDueCards(
  cards: Flashcard[],
  chapterId?: string,
  now: number = Date.now()
): Flashcard[] {
  return cards
    .filter((card) => (!chapterId || card.chapterId === chapterId) && isCardDue(card, now))
    .sort((a, b) => a.dueAt - b.dueAt);
}

export function computeCardMasteryPct(cards: Flashcard[]): number {
  if (cards.length === 0) return 0;
  const scoreSum = cards.reduce((sum, card) => {
    if (card.repetitions === 0) return sum;
    if (card.intervalDays >= 14) return sum + 1;
    if (card.intervalDays >= 6) return sum + 0.8;
    if (card.intervalDays >= 1) return sum + 0.5;
    return sum + 0.25;
  }, 0);
  return Math.round((scoreSum / cards.length) * 100);
}

function toDayKey(ts: number): string {
  const d = new Date(ts);
  const y = d.getFullYear();
  const m = String(d.getMonth() + 1).padStart(2, '0');
  const day = String(d.getDate()).padStart(2, '0');
  return `${y}-${m}-${day}`;
}

/**
 * Counts consecutive active study days ending today (or yesterday).
 */
export function computeStudyStreak(
  activityTimestamps: number[],
  now: number = Date.now()
): number {
  if (activityTimestamps.length === 0) return 0;
  const daySet = new Set(activityTimestamps.map(toDayKey));

  let streak = 0;
  let cursor = now;

  if (!daySet.has(toDayKey(cursor))) {
    cursor = now - DAY_MS;
    if (!daySet.has(toDayKey(cursor))) {
      return 0;
    }
  }

  while (daySet.has(toDayKey(cursor))) {
    streak += 1;
    cursor -= DAY_MS;
  }

  return streak;
}
