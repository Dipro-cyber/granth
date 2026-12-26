import test from 'node:test';
import assert from 'node:assert/strict';
import { buildChapterPackLocally, evaluateRecapOffline } from './offlineRubric';
import type { KeyConcept } from '../types';

const sampleConcepts: KeyConcept[] = [
  { id: '1', term: 'Habit Loop', explanation: 'Cue triggers craving, response, and reward.', keywords: ['cue', 'craving', 'response', 'reward'] },
  { id: '2', term: 'Compounding', explanation: 'Small 1% gains multiply over time.', keywords: ['1%', 'compound', 'small gains', 'tiny'] },
  { id: '3', term: 'Identity Shift', explanation: 'Focus on who you wish to become.', keywords: ['identity', 'become', 'person'] },
];

test('evaluateRecapOffline scores strong Feynman recap high with calibrated probabilities', () => {
  const transcript =
    'Imagine you improve just 1% every day — because tiny habits compound over a year, small gains lead to massive results. Every habit follows a habit loop of cue, craving, response, and reward. For example, reading one page daily creates an identity shift where you actually become a reader.';
  const result = evaluateRecapOffline(transcript, sampleConcepts);

  assert.equal(result.verdict, 'Ready to teach');
  assert.ok(result.overallScore >= 80, `expected >= 80, got ${result.overallScore}`);
  assert.equal(result.coveredConcepts.length, 3);
  assert.equal(result.missedConcepts.length, 0);

  const probSum = result.probabilities.reduce((acc, p) => acc + p.probability, 0);
  assert.ok(Math.abs(probSum - 1) < 0.01, `probability sum should be ~1, got ${probSum}`);
});

test('evaluateRecapOffline identifies missed concepts for thin recap', () => {
  const result = evaluateRecapOffline('It is about being disciplined every day.', sampleConcepts);
  assert.equal(result.verdict, 'Needs review');
  assert.equal(result.missedConcepts.length, 3);
  assert.ok(result.overallScore < 50);
});

test('buildChapterPackLocally generates structured concepts, summary, and cards', () => {
  const pack = buildChapterPackLocally({
    id: 'test-ch',
    bookTitle: 'Deep Work',
    author: 'Cal Newport',
    chapterTitle: 'Attention Residue',
    sourceText:
      'Switching tasks frequently leaves attention residue behind. Even a brief check of messages fragments focus and reduces cognitive capacity. Scheduling unbroken focus blocks protects deep thinking and accelerates mastery of hard skills.',
    language: 'hinglish',
  });

  assert.equal(pack.chapter.bookTitle, 'Deep Work');
  assert.ok(pack.chapter.keyConcepts.length >= 2);
  assert.ok(pack.chapter.translations.hinglish?.audioScript.includes('Attention Residue'));
  assert.ok(pack.draftCards.length >= 2);
});
