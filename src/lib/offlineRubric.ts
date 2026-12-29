import type {
  Chapter,
  ChapterTranslation,
  DojoScoreResult,
  KeyConcept,
  LanguageCode,
} from '../types';

function normalize(text: string): string {
  return text
    .toLowerCase()
    .replace(/[^\p{L}\p{N}\s'-]/gu, ' ')
    .replace(/\s+/g, ' ')
    .trim();
}

function softmax3(a: number, b: number, c: number): [number, number, number] {
  const max = Math.max(a, b, c);
  const ea = Math.exp(a - max);
  const eb = Math.exp(b - max);
  const ec = Math.exp(c - max);
  const sum = ea + eb + ec;
  const p1 = Number((ea / sum).toFixed(3));
  const p2 = Number((eb / sum).toFixed(3));
  const p3 = Number((1 - p1 - p2).toFixed(3));
  return [p1, p2, Math.max(0, p3)];
}

/**
 * Deterministic Feynman-technique rubric scorer that mirrors Sarvam Prism's
 * calibrated probability output shape when offline or before an API key is set.
 */
export function evaluateRecapOffline(
  transcript: string,
  concepts: KeyConcept[]
): DojoScoreResult {
  const clean = normalize(transcript);
  const words = clean ? clean.split(' ') : [];
  const wordCount = words.length;

  const coveredConcepts: string[] = [];
  const missedConcepts: string[] = [];

  for (const concept of concepts) {
    const termsToCheck = [concept.term, ...concept.keywords].map((t) => normalize(t)).filter(Boolean);
    const hit = termsToCheck.some((kw) => {
      if (kw.includes(' ')) return clean.includes(kw);
      return kw.length >= 3 && clean.includes(kw);
    });
    if (hit) {
      coveredConcepts.push(concept.term);
    } else {
      missedConcepts.push(concept.term);
    }
  }

  const totalConcepts = Math.max(1, concepts.length);
  const coverageRatio = coveredConcepts.length / totalConcepts;

  // Check Feynman clarity markers: plain-language connectors, examples, short-to-medium length
  const hasExampleCue = /\b(example|like|imagine|for instance|jaise|matlab|suppose|when i|when you|means)\b/i.test(
    transcript
  );
  const hasCausalCue = /\b(because|so that|therefore|leads to|causes|kyunki|isliye|result|compound|loop)\b/i.test(
    transcript
  );
  const lengthScore =
    wordCount >= 45 && wordCount <= 220
      ? 1
      : wordCount >= 25
      ? 0.78
      : wordCount >= 10
      ? 0.45
      : 0.15;

  const accuracyScore = Math.round(
    Math.min(100, coverageRatio * 78 + (hasCausalCue ? 14 : 0) + (wordCount >= 20 ? 8 : 0))
  );
  const completenessScore = Math.round(Math.min(100, coverageRatio * 100));
  const clarityScore = Math.round(
    Math.min(100, lengthScore * 64 + (hasExampleCue ? 22 : 0) + (hasCausalCue ? 14 : 0))
  );
  const retentionScore = Math.round(
    accuracyScore * 0.4 + completenessScore * 0.35 + clarityScore * 0.25
  );

  // Calibrated probability distribution mirroring Sarvam Prism Decisions API
  const [readyP, partialP, reviewP] = softmax3(
    (retentionScore - 76) / 14,
    (18 - Math.abs(retentionScore - 58)) / 14,
    (44 - retentionScore) / 14
  );

  const verdict: DojoScoreResult['verdict'] =
    readyP >= partialP && readyP >= reviewP
      ? 'Ready to teach'
      : partialP >= reviewP
      ? 'Partial recall'
      : 'Needs review';

  const coachingNote =
    missedConcepts.length === 0
      ? 'Strong Feynman recap. You connected every anchor concept cleanly — lock it in with one spaced-repetition card today.'
      : coveredConcepts.length === 0
      ? `Good start getting thoughts out. Anchor your next pass around ${missedConcepts.slice(0, 2).join(' and ')} using a concrete everyday example.`
      : `You nailed ${coveredConcepts.join(', ')}. To push retention above 85%, explain ${missedConcepts.join(', ')} in one plain sentence.`;

  const maxProb = Math.max(readyP, partialP, reviewP);

  return {
    overallScore: retentionScore,
    verdict,
    probabilities: [
      { label: 'Ready to teach', probability: readyP },
      { label: 'Partial recall', probability: partialP },
      { label: 'Needs review', probability: reviewP },
    ],
    dimensions: [
      {
        dimension: 'Concept Accuracy',
        score: accuracyScore,
        confidence: Number(Math.min(0.95, 0.62 + lengthScore * 0.26).toFixed(2)),
        rationale: hasCausalCue
          ? 'Causal reasoning links detected alongside anchor terms.'
          : 'Try explaining why the ideas cause their outcomes.',
      },
      {
        dimension: 'Completeness',
        score: completenessScore,
        confidence: Number(Math.min(0.96, 0.72 + (concepts.length / 10) * 0.2).toFixed(2)),
        rationale: `${coveredConcepts.length} of ${concepts.length} anchor concepts covered.`,
      },
      {
        dimension: 'Feynman Clarity',
        score: clarityScore,
        confidence: Number(Math.min(0.92, 0.58 + (hasExampleCue ? 0.2 : 0.08)).toFixed(2)),
        rationale: hasExampleCue
          ? 'Plain-language analogy or concrete example present.'
          : 'Adding one simple real-life analogy boosts recall sharply.',
      },
      {
        dimension: 'Retention Readiness',
        score: retentionScore,
        confidence: maxProb,
        rationale: `Predicted state: ${verdict} (${Math.round(maxProb * 100)}% probability).`,
      },
    ],
    coveredConcepts,
    missedConcepts,
    coachingNote,
    scoringEngine: 'offline-rubric',
  };
}

const STOP_WORDS = new Set([
  'the', 'and', 'for', 'that', 'with', 'this', 'from', 'your', 'about', 'have',
  'will', 'they', 'them', 'their', 'what', 'when', 'where', 'which', 'while',
  'into', 'more', 'most', 'some', 'such', 'than', 'then', 'there', 'these',
  'those', 'very', 'also', 'only', 'just', 'like', 'even', 'been', 'were',
  'because', 'through', 'every', 'other', 'another', 'would', 'could', 'should',
  'make', 'made', 'over', 'after', 'before', 'between', 'under', 'each', 'many',
  'people', 'does', 'doing', 'being', 'still', 'next', 'first', 'second', 'third',
  'immediately', 'significantly', 'remains', 'stuck', 'original', 'thinking',
  'worse', 'better', 'faster', 'builds', 'rare', 'long', 'follow', 'using',
]);

/**
 * Extracts structured concepts, takeaways, audio script, and draft flashcards
 * directly in the browser so ingestion works offline or without API keys.
 */
export function buildChapterPackLocally(params: {
  id: string;
  bookTitle: string;
  author: string;
  chapterTitle: string;
  sourceText: string;
  language: LanguageCode;
  sourceKind?: Chapter['sourceKind'];
}): { chapter: Chapter; draftCards: Array<{ front: string; back: string; conceptTerm: string }> } {
  const allSentences = params.sourceText
    .replace(/\r/g, '\n')
    .split(/(?<=[.!?।])\s+|\n{2,}/)
    .map((s) => s.replace(/\s+/g, ' ').trim())
    .filter((s) => s.length > 20);

  const nonBoilerplate = allSentences.filter(
    (s) =>
      !/(?:\b(?:shop at|visit\b.{0,40}\.(?:com|org|net)|find free worksheets|lesson plans,\s*guides|discover even more interactive|curricula and educational products|all rights reserved|p\.o\. box|isbn\b|this book belongs to)\b|copyright\s*(?:\u00a9|\d{4})|©\s*\d{4})/i.test(
        s
      )
  );
  const rawSentences = nonBoilerplate.length > 0 ? nonBoilerplate : allSentences;

  // Spread selection across the entire chapter rather than only the opening/cover lines
  const pickSpread = (items: string[], maxCount: number): string[] => {
    if (items.length <= maxCount) return items;
    const picked: string[] = [];
    for (let i = 0; i < maxCount; i += 1) {
      const idx = Math.round((i * (items.length - 1)) / (maxCount - 1));
      const candidate = items[idx];
      if (candidate && !picked.includes(candidate)) picked.push(candidate);
    }
    return picked;
  };

  const takeaways = (rawSentences.length > 0
    ? pickSpread(rawSentences, 4)
    : [params.sourceText.trim().slice(0, 180)]
  ).map((s) => (s.length > 200 ? `${s.slice(0, 197)}…` : s));

  const briefSentences =
    rawSentences.length > 0
      ? pickSpread(rawSentences, 6).map((s) => (s.length > 240 ? `${s.slice(0, 237)}…` : s))
      : takeaways;

  // Frequency-based keyword extraction for key concepts
  const cleanedForFreq = rawSentences.length > 0 ? rawSentences.join(' ') : params.sourceText;
  const freq = new Map<string, number>();
  const words = normalize(cleanedForFreq).split(' ');
  for (const w of words) {
    if (w.length < 5 || STOP_WORDS.has(w) || /^\d+$/.test(w)) continue;
    freq.set(w, (freq.get(w) ?? 0) + 1);
  }
  const topWords = Array.from(freq.entries())
    .sort((a, b) => b[1] - a[1])
    .slice(0, 4)
    .map(([w]) => w);

  const keyConcepts: KeyConcept[] = topWords.map((word, idx) => {
    const matchingSentence =
      rawSentences.find((s) => s.toLowerCase().includes(word)) ?? takeaways[idx % takeaways.length];
    const term = word.charAt(0).toUpperCase() + word.slice(1);
    return {
      id: `${params.id}-c${idx + 1}`,
      term,
      explanation: matchingSentence,
      keywords: [word, word.slice(0, Math.max(4, word.length - 1))],
    };
  });

  if (keyConcepts.length === 0) {
    keyConcepts.push({
      id: `${params.id}-c1`,
      term: params.chapterTitle,
      explanation: takeaways[0] ?? params.sourceText.slice(0, 160),
      keywords: normalize(params.chapterTitle).split(' ').filter((w) => w.length >= 3),
    });
  }

  const summary = takeaways.slice(0, 3).join(' ');
  const audioScript =
    params.language === 'hinglish'
      ? `Chaliye "${params.chapterTitle}" ko simple shabdon mein samajhte hain. ${briefSentences.join(' ')} Ab aap apne words mein 60 second ka recap record karein.`
      : `${params.chapterTitle}, from ${params.bookTitle}. Here is what matters most. ${briefSentences.join(' ')} Now try explaining this back in your own words in sixty seconds.`;

  const feynmanPrompt = `Imagine explaining "${params.chapterTitle}" to a curious friend in 60 seconds without looking at your notes. Cover ${keyConcepts
    .map((c) => c.term)
    .slice(0, 3)
    .join(', ')}.`;

  const translation: ChapterTranslation = {
    summary,
    audioScript,
    takeaways,
    feynmanPrompt,
    engine: 'offline-local',
    updatedAt: Date.now(),
  };

  const wordCount = normalize(params.sourceText).split(' ').filter(Boolean).length;
  const readingMinutes = Math.max(1, Math.round(wordCount / 180));

  const chapter: Chapter = {
    id: params.id,
    bookTitle: params.bookTitle.trim(),
    author: params.author.trim() || 'Imported Note',
    chapterTitle: params.chapterTitle.trim(),
    chapterNumber: 1,
    accentHex: '#3B4CC0',
    sourceText: params.sourceText.trim(),
    sourceKind: params.sourceKind ?? 'paste',
    readingMinutes,
    keyConcepts,
    translations: {
      [params.language]: translation,
    },
    bestMastery: 0,
    createdAt: Date.now(),
    offlineCachedAudioLangs: [],
  };

  const draftCards = keyConcepts.map((c) => ({
    front: `In "${params.chapterTitle}", what is the role of ${c.term}?`,
    back: c.explanation,
    conceptTerm: c.term,
  }));

  return { chapter, draftCards };
}
