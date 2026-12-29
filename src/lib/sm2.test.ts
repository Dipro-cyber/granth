import test from 'node:test';
import assert from 'node:assert/strict';
import {
  DAY_MS,
  computeCardMasteryPct,
  computeStudyStreak,
  createInitialFlashcard,
  getDueCards,
  previewIntervals,
  reviewCard,
} from './sm2';

test('reviewCard advances intervals across Good ratings using SM-2', () => {
  const baseTime = 1_700_000_000_000;
  let card = createInitialFlashcard({
    id: 'c1',
    chapterId: 'ch1',
    front: 'What is the 1% rule?',
    back: 'Tiny daily improvements compound geometrically.',
    conceptTerm: 'Compounding',
    now: baseTime,
  });

  card = reviewCard(card, 3, baseTime);
  assert.equal(card.repetitions, 1);
  assert.equal(card.intervalDays, 1);
  assert.equal(card.dueAt, baseTime + DAY_MS);

  card = reviewCard(card, 3, baseTime + DAY_MS);
  assert.equal(card.repetitions, 2);
  assert.equal(card.intervalDays, 6);

  card = reviewCard(card, 3, baseTime + 7 * DAY_MS);
  assert.equal(card.repetitions, 3);
  assert.equal(card.intervalDays, 15);
});

test('reviewCard resets repetitions and increments lapses on Again', () => {
  const now = 1_700_000_000_000;
  const mature = {
    ...createInitialFlashcard({
      id: 'c2',
      chapterId: 'ch1',
      front: 'Q',
      back: 'A',
      conceptTerm: 'Habit Loop',
      now,
    }),
    repetitions: 3,
    intervalDays: 14,
    easeFactor: 2.5,
  };

  const lapsed = reviewCard(mature, 1, now);
  assert.equal(lapsed.repetitions, 0);
  assert.equal(lapsed.intervalDays, 0);
  assert.equal(lapsed.lapses, 1);
  assert.equal(lapsed.easeFactor, 2.3);
  assert.ok(lapsed.dueAt > now && lapsed.dueAt < now + DAY_MS);
});

test('getDueCards returns only cards due now sorted oldest first', () => {
  const now = 1_700_000_000_000;
  const cards = [
    createInitialFlashcard({ id: 'future', chapterId: 'a', front: 'F', back: 'B', conceptTerm: 'T', now: now + DAY_MS }),
    createInitialFlashcard({ id: 'due2', chapterId: 'a', front: 'F', back: 'B', conceptTerm: 'T', now: now - 1000 }),
    createInitialFlashcard({ id: 'due1', chapterId: 'a', front: 'F', back: 'B', conceptTerm: 'T', now: now - 5000 }),
  ];

  const due = getDueCards(cards, 'a', now);
  assert.deepEqual(
    due.map((c) => c.id),
    ['due1', 'due2']
  );
});

test('computeCardMasteryPct and computeStudyStreak calculate accurately', () => {
  const now = new Date('2026-12-26T12:00:00Z').getTime();
  const cards = [
    { ...createInitialFlashcard({ id: '1', chapterId: 'a', front: 'Q', back: 'A', conceptTerm: 'T', now }), repetitions: 4, intervalDays: 21 },
    { ...createInitialFlashcard({ id: '2', chapterId: 'a', front: 'Q', back: 'A', conceptTerm: 'T', now }), repetitions: 0, intervalDays: 0 },
  ];
  assert.equal(computeCardMasteryPct(cards), 50);

  const streak = computeStudyStreak([now, now - DAY_MS, now - 2 * DAY_MS, now - 4 * DAY_MS], now);
  assert.equal(streak, 3);
});

test('previewIntervals produces four distinct intervals for a new card', () => {
  const card = createInitialFlashcard({
    id: 'new1',
    chapterId: 'ch1',
    front: 'Q',
    back: 'A',
    conceptTerm: 'Compounding',
    now: 1_700_000_000_000,
  });
  const preview = previewIntervals(card, 1_700_000_000_000);
  assert.deepEqual(preview, {
    1: '10 min',
    2: '12 hrs',
    3: '1 day',
    4: '4 days',
  });
});

