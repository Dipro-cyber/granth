import test from 'node:test';
import assert from 'node:assert/strict';
import { evaluateCardAnswer, extractRecallTokens } from './cardRecall';

test('extractRecallTokens keeps numbers and meaningful words while dropping stop words', () => {
  const tokens = extractRecallTokens('1.01^365 ≈ 37.78 — you end up nearly 37 times better through compounding.');
  assert.ok(tokens.includes('37'));
  assert.ok(tokens.includes('compounding'));
  assert.ok(!tokens.includes('the'));
  assert.ok(!tokens.includes('you'));
});

test('evaluateCardAnswer marks strong match and suggests Good/Easy', () => {
  const result = evaluateCardAnswer(
    'You end up 37.78 times better because of compounding (1.01^365).',
    '1.01^365 ≈ 37.78 — you end up nearly 37 times better through compounding.'
  );
  assert.equal(result.verdict, 'strong');
  assert.ok(result.scorePct >= 75);
  assert.ok(result.suggestedRating === 3 || result.suggestedRating === 4);
});

test('evaluateCardAnswer marks partial match and suggests Hard/Good', () => {
  const result = evaluateCardAnswer(
    'It grows through compounding over a year',
    '1.01^365 ≈ 37.78 — you end up nearly 37 times better through compounding.'
  );
  assert.ok(result.verdict === 'partial' || result.verdict === 'missed');
  assert.ok(result.missedTerms.length > 0);
});

test('evaluateCardAnswer handles empty attempt cleanly', () => {
  const result = evaluateCardAnswer('   ', 'Tiny daily improvements compound.');
  assert.equal(result.scorePct, 0);
  assert.equal(result.verdict, 'missed');
  assert.equal(result.suggestedRating, 1);
});

test('evaluateCardAnswer supports Indic Unicode tokens', () => {
  const result = evaluateCardAnswer(
    'हर दिन 1% सुधार से 37 गुना बेहतर परिणाम मिलते हैं',
    '1.01^365 लगभग 37.78 होता है — हर दिन 1% सुधार से लगभग 37 गुना बेहतर होते हैं।'
  );
  assert.ok(result.scorePct >= 50);
  assert.ok(result.matchedTerms.length >= 3);
});
