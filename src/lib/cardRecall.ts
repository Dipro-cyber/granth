import type { ReviewRating } from '../types';

export interface CardAnswerEvaluation {
  scorePct: number;
  verdict: 'strong' | 'partial' | 'missed';
  label: string;
  suggestedRating: ReviewRating;
  matchedTerms: string[];
  missedTerms: string[];
}

const STOP_WORDS = new Set([
  'the', 'and', 'for', 'are', 'but', 'not', 'you', 'all', 'can', 'had', 'her',
  'was', 'one', 'our', 'out', 'day', 'get', 'has', 'him', 'his', 'how', 'man',
  'new', 'now', 'old', 'see', 'two', 'way', 'who', 'boy', 'did', 'its', 'let',
  'put', 'say', 'she', 'too', 'use', 'that', 'with', 'have', 'this', 'will',
  'your', 'from', 'they', 'know', 'want', 'been', 'good', 'much', 'some', 'time',
  'very', 'when', 'come', 'here', 'just', 'like', 'long', 'make', 'many', 'more',
  'only', 'over', 'such', 'take', 'than', 'them', 'well', 'were', 'what', 'into',
  'most', 'also', 'back', 'both', 'each', 'even', 'give', 'keep', 'made', 'must',
  'same', 'then', 'about', 'after', 'could', 'first', 'other', 'their', 'there',
  'these', 'thing', 'think', 'those', 'which', 'while', 'would', 'because', 'through',
  'end', 'nearly', 'really', 'actually', 'almost', 'around', 'means',
  'hai', 'hain', 'aur', 'mein', 'ko', 'ka', 'ki', 'ke', 'se', 'par', 'bhi', 'nahi',
  'ek', 'ye', 'yeh', 'wo', 'woh', 'kar', 'ho', 'hota', 'hoti', 'jab', 'toh', 'ya',
]);

function normalizeToken(raw: string): string {
  return raw
    .toLowerCase()
    .replace(/[^\p{L}\p{M}\p{N}.^≈%]+/gu, '')
    .replace(/^[.^≈]+|[.^≈]+$/g, '')
    .trim();
}

export function extractRecallTokens(text: string): string[] {
  const parts = text.split(/[\s,;:!?()[\]{}"'—–-]+/);
  const seen = new Set<string>();
  const tokens: string[] = [];

  for (const part of parts) {
    const cleaned = normalizeToken(part);
    if (!cleaned) continue;
    const isNumeric = /\d/.test(cleaned);
    if (!isNumeric && (cleaned.length < 3 || STOP_WORDS.has(cleaned))) continue;
    if (seen.has(cleaned)) continue;
    seen.add(cleaned);
    tokens.push(cleaned);
  }
  return tokens;
}

function tokenMatches(target: string, userTokens: string[], rawUserLower: string): boolean {
  if (rawUserLower.includes(target)) return true;
  if (target.length >= 5) {
    const stem = target.slice(0, target.length - 1);
    return userTokens.some((u) => u.startsWith(stem) || stem.startsWith(u) && u.length >= 4);
  }
  return userTokens.includes(target);
}

/**
 * Evaluates a learner's typed flashcard attempt against the book's answer text.
 * Supports Latin/Indic scripts and numeric facts (e.g. "37", "37.78", "1%").
 */
export function evaluateCardAnswer(
  userAnswer: string,
  expectedAnswer: string
): CardAnswerEvaluation {
  const trimmedUser = userAnswer.trim();
  const trimmedExpected = expectedAnswer.trim();

  if (!trimmedUser) {
    return {
      scorePct: 0,
      verdict: 'missed',
      label: 'No attempt entered',
      suggestedRating: 1,
      matchedTerms: [],
      missedTerms: extractRecallTokens(trimmedExpected).slice(0, 6),
    };
  }

  const rawUserLower = trimmedUser.toLowerCase();
  if (rawUserLower === trimmedExpected.toLowerCase()) {
    return {
      scorePct: 100,
      verdict: 'strong',
      label: 'Spot on',
      suggestedRating: 4,
      matchedTerms: extractRecallTokens(trimmedExpected).slice(0, 6),
      missedTerms: [],
    };
  }

  const expectedTokens = extractRecallTokens(trimmedExpected);
  const userTokens = extractRecallTokens(trimmedUser);

  if (expectedTokens.length === 0) {
    return {
      scorePct: 50,
      verdict: 'partial',
      label: 'Compare with the answer',
      suggestedRating: 3,
      matchedTerms: [],
      missedTerms: [],
    };
  }

  const matchedTerms: string[] = [];
  const missedTerms: string[] = [];
  for (const token of expectedTokens) {
    if (tokenMatches(token, userTokens, rawUserLower)) {
      matchedTerms.push(token);
    } else {
      missedTerms.push(token);
    }
  }

  const scorePct = Math.round((matchedTerms.length / expectedTokens.length) * 100);

  if (scorePct >= 75) {
    return {
      scorePct,
      verdict: 'strong',
      label: 'Strong match',
      suggestedRating: scorePct >= 90 ? 4 : 3,
      matchedTerms: matchedTerms.slice(0, 6),
      missedTerms: missedTerms.slice(0, 4),
    };
  }
  if (scorePct >= 35) {
    return {
      scorePct,
      verdict: 'partial',
      label: 'Partial match',
      suggestedRating: scorePct >= 55 ? 3 : 2,
      matchedTerms: matchedTerms.slice(0, 6),
      missedTerms: missedTerms.slice(0, 4),
    };
  }
  return {
    scorePct,
    verdict: 'missed',
    label: 'Missed key ideas',
    suggestedRating: 1,
    matchedTerms: matchedTerms.slice(0, 6),
    missedTerms: missedTerms.slice(0, 4),
  };
}
