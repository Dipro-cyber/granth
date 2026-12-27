import assert from 'node:assert/strict';
import test from 'node:test';
import {
  buildCoworkMcpManifest,
  buildCoworkStudyPlan,
  buildSocraticHintLocally,
  buildSrtPreview,
  buildVoiceAgentTurns,
  cleanDictationLocally,
} from './sarvamWorkflows';

const SAMPLE_CONCEPTS = [
  {
    id: 'c1',
    term: 'Habit Loop',
    explanation: 'Every habit follows four stages: Cue, Craving, Response, and Reward.',
    keywords: ['loop', 'cue', 'craving', 'reward'],
  },
  {
    id: 'c2',
    term: '1% Compounding',
    explanation: 'Tiny daily improvements accumulate exponentially across the year.',
    keywords: ['compound', '1%', 'tiny'],
  },
];

test('cleanDictationLocally strips fillers, restores concept casing, and punctuates', () => {
  const out = cleanDictationLocally(
    'um so like the habit loop basically helps us you know build better habits',
    SAMPLE_CONCEPTS
  );
  assert.ok(!/\b(um|you know|basically)\b/i.test(out));
  assert.ok(out.includes('Habit Loop'));
  assert.ok(out.endsWith('.'));
});

test('buildSocraticHintLocally prioritizes uncovered concepts', () => {
  const hint = buildSocraticHintLocally('Atomic Habits', SAMPLE_CONCEPTS, 'I remember the habit loop cue and reward.');
  assert.equal(hint.focusConcept, '1% Compounding');
  assert.ok(hint.hint.includes('1% Compounding'));
});

test('buildVoiceAgentTurns builds structured 3-step or concept-matched drill', () => {
  const turns = buildVoiceAgentTurns({ chapterTitle: 'Atomic Habits', keyConcepts: SAMPLE_CONCEPTS });
  assert.equal(turns.length, 2);
  assert.equal(turns[0]!.step, 1);
  assert.equal(turns[0]!.targetConcept, 'Habit Loop');
});

test('buildSrtPreview emits valid SRT timestamps for Content Studio dubbing', () => {
  const srt = buildSrtPreview('First sentence. Second sentence.', 5);
  assert.ok(srt.includes('00:00:00,000 --> 00:00:05,000'));
  assert.ok(srt.includes('00:00:05,000 --> 00:00:10,000'));
});

test('buildCoworkStudyPlan packages action items and connectors', () => {
  const plan = buildCoworkStudyPlan({
    bookTitle: 'Atomic Habits',
    chapterTitle: 'The 1% System',
    readingMinutes: 6,
    missedConcepts: ['1% Compounding'],
    summary: 'Small habits compound daily.',
  });
  assert.equal(plan.product, 'indus-cowork');
  assert.equal(plan.actionItems.length, 3);
  assert.ok(plan.connectors.includes('calendar'));
});

test('buildCoworkMcpManifest returns Composio-ready tool descriptors', () => {
  const manifest = buildCoworkMcpManifest('https://example.com/');
  assert.equal(manifest.platform, 'indus-cowork');
  assert.equal(manifest.connector_provider, 'composio');
  assert.equal(manifest.endpoints.handoff, 'https://example.com/api/cowork/handoff');
  assert.equal(manifest.tools.length, 3);
});
