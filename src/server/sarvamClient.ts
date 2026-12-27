import { evaluateRecapOffline } from '../lib/offlineRubric';
import type { DojoScoreResult, KeyConcept, LanguageCode } from '../types';

const DEFAULT_BASE_URL = 'https://api.sarvam.ai';

function getApiKey(): string {
  return (process.env.SARVAM_API_KEY || '').trim();
}

function getBaseUrl(): string {
  const configured = (process.env.SARVAM_API_BASE_URL || DEFAULT_BASE_URL).trim().replace(/\/+$/, '');
  try {
    const parsed = new URL(configured);
    if (parsed.protocol !== 'https:' && parsed.hostname !== 'localhost') {
      return DEFAULT_BASE_URL;
    }
    return parsed.origin;
  } catch {
    return DEFAULT_BASE_URL;
  }
}

export function isSarvamConfigured(): boolean {
  return getApiKey().length > 0;
}

function getAuthHeaders(extra?: Record<string, string>): Record<string, string> {
  return {
    'api-subscription-key': getApiKey(),
    ...extra,
  };
}

const LANGUAGE_TO_BCP47: Record<LanguageCode, string> = {
  'en-IN': 'en-IN',
  hinglish: 'hi-IN',
  'hi-IN': 'hi-IN',
  'ta-IN': 'ta-IN',
  'te-IN': 'te-IN',
  'kn-IN': 'kn-IN',
  'bn-IN': 'bn-IN',
  'mr-IN': 'mr-IN',
  'gu-IN': 'gu-IN',
  'ml-IN': 'ml-IN',
  'pa-IN': 'pa-IN',
  'or-IN': 'or-IN',
};

export function toSarvamLangCode(lang: string): string {
  return LANGUAGE_TO_BCP47[lang as LanguageCode] ?? 'en-IN';
}

/**
 * Sarvam 105B (sarvam-105b) — Structured chapter summary, audio script, concepts & flashcards.
 */
export async function summarizeWithSarvam105B(params: {
  bookTitle: string;
  author: string;
  chapterTitle: string;
  sourceText: string;
  language: LanguageCode;
}): Promise<{
  summary: string;
  audioScript: string;
  takeaways: string[];
  feynmanPrompt: string;
  keyConcepts: KeyConcept[];
  draftCards: Array<{ front: string; back: string; conceptTerm: string }>;
} | null> {
  if (!isSarvamConfigured()) return null;

  const langLabel = params.language === 'hinglish' ? 'conversational Hinglish (Roman script mixing Hindi & English)' : toSarvamLangCode(params.language);
  const systemPrompt = [
    'You are Granth, an expert vernacular reading coach.',
    'Convert the given book chapter excerpt into a concise JSON study pack.',
    'Return ONLY valid JSON with keys:',
    'summary (string, 2-3 sentences),',
    'audioScript (string, warm spoken monologue 80-130 words ready for TTS),',
    'takeaways (array of 3-4 crisp bullet strings),',
    'feynmanPrompt (string, 1 challenge asking the learner to explain back in 60 seconds),',
    'keyConcepts (array of 3-4 objects with {term, explanation, keywords}),',
    'draftCards (array of 3-4 objects with {front, back, conceptTerm}).',
  ].join(' ');

  const userPrompt = `Book: ${params.bookTitle} by ${params.author}\nChapter: ${params.chapterTitle}\nTarget Language: ${langLabel}\n\nExcerpt:\n${params.sourceText.slice(0, 6000)}`;

  try {
    const res = await fetch(`${getBaseUrl()}/v1/chat/completions`, {
      method: 'POST',
      headers: getAuthHeaders({ 'Content-Type': 'application/json' }),
      body: JSON.stringify({
        model: 'sarvam-105b',
        temperature: 0.35,
        max_tokens: 1400,
        messages: [
          { role: 'system', content: systemPrompt },
          { role: 'user', content: userPrompt },
        ],
      }),
    });
    if (!res.ok) return null;

    const data = (await res.json()) as {
      choices?: Array<{ message?: { content?: string } }>;
    };
    const raw = data.choices?.[0]?.message?.content?.trim();
    if (!raw) return null;

    const jsonMatch = raw.match(/\{[\s\S]*\}/);
    if (!jsonMatch) return null;
    const parsed = JSON.parse(jsonMatch[0]);
    if (!parsed.summary || !Array.isArray(parsed.takeaways)) return null;

    const keyConcepts: KeyConcept[] = Array.isArray(parsed.keyConcepts)
      ? parsed.keyConcepts.slice(0, 5).map((c: { term?: string; explanation?: string; keywords?: string[] }, idx: number) => ({
          id: `c-${Date.now()}-${idx}`,
          term: String(c.term ?? `Concept ${idx + 1}`),
          explanation: String(c.explanation ?? ''),
          keywords: Array.isArray(c.keywords) ? c.keywords.map(String) : [String(c.term ?? '')],
        }))
      : [];

    const draftCards = Array.isArray(parsed.draftCards)
      ? parsed.draftCards.slice(0, 5).map((c: { front?: string; back?: string; conceptTerm?: string }) => ({
          front: String(c.front ?? ''),
          back: String(c.back ?? ''),
          conceptTerm: String(c.conceptTerm ?? ''),
        }))
      : [];

    return {
      summary: String(parsed.summary),
      audioScript: String(parsed.audioScript ?? parsed.summary),
      takeaways: parsed.takeaways.slice(0, 5).map(String),
      feynmanPrompt: String(parsed.feynmanPrompt ?? `Explain "${params.chapterTitle}" in 60 seconds.`),
      keyConcepts,
      draftCards,
    };
  } catch {
    return null;
  }
}

/**
 * Mayura / Sarvam Translate (/translate) — Translate chapter summaries into Indian languages.
 */
export async function translateWithMayura(params: {
  text: string;
  sourceLang: LanguageCode;
  targetLang: LanguageCode;
}): Promise<string | null> {
  if (!isSarvamConfigured()) return null;
  const target = toSarvamLangCode(params.targetLang);
  const source = toSarvamLangCode(params.sourceLang);
  if (target === source) return params.text;

  try {
    const res = await fetch(`${getBaseUrl()}/translate`, {
      method: 'POST',
      headers: getAuthHeaders({ 'Content-Type': 'application/json' }),
      body: JSON.stringify({
        input: params.text.slice(0, 1900),
        source_language_code: source,
        target_language_code: target,
        model: 'mayura:v1',
        mode: params.targetLang === 'hinglish' ? 'code-mixed' : 'formal',
        enable_preprocessing: true,
      }),
    });
    if (!res.ok) return null;
    const data = (await res.json()) as { translated_text?: string };
    return data.translated_text ? String(data.translated_text) : null;
  } catch {
    return null;
  }
}

/**
 * Bulbul TTS (bulbul:v3 at /text-to-speech) — Natural Indian-language speech synthesis.
 */
export async function synthesizeWithBulbul(params: {
  text: string;
  language: LanguageCode;
  speaker?: string;
  pace?: number;
}): Promise<{ audioBase64: string; mimeType: string } | null> {
  if (!isSarvamConfigured()) return null;
  const targetLang = toSarvamLangCode(params.language);

  try {
    const res = await fetch(`${getBaseUrl()}/text-to-speech`, {
      method: 'POST',
      headers: getAuthHeaders({ 'Content-Type': 'application/json' }),
      body: JSON.stringify({
        inputs: [params.text.slice(0, 1400)],
        target_language_code: targetLang,
        speaker: params.speaker || 'anushka',
        pace: Math.min(1.6, Math.max(0.7, params.pace ?? 1.0)),
        model: 'bulbul:v3',
        enable_preprocessing: true,
      }),
    });
    if (!res.ok) return null;
    const data = (await res.json()) as { audios?: string[] };
    const first = data.audios?.[0];
    if (!first) return null;
    return { audioBase64: first, mimeType: 'audio/wav' };
  } catch {
    return null;
  }
}

/**
 * Saaras STT (saaras:v3 at /speech-to-text) — Transcribes spoken Feynman recaps.
 */
export async function transcribeWithSaaras(params: {
  audioBuffer: Buffer;
  mimeType: string;
  language: LanguageCode;
}): Promise<{ transcript: string; detectedLanguage?: string } | null> {
  if (!isSarvamConfigured()) return null;

  try {
    const ext = params.mimeType.includes('wav') ? 'wav' : params.mimeType.includes('mp4') ? 'm4a' : 'webm';
    const form = new FormData();
    const blob = new Blob([new Uint8Array(params.audioBuffer)], { type: params.mimeType || 'audio/webm' });
    form.append('file', blob, `recap.${ext}`);
    form.append('model', 'saaras:v3');
    form.append('language_code', params.language === 'hinglish' ? 'unknown' : toSarvamLangCode(params.language));

    const res = await fetch(`${getBaseUrl()}/speech-to-text`, {
      method: 'POST',
      headers: getAuthHeaders(),
      body: form,
    });
    if (!res.ok) return null;
    const data = (await res.json()) as { transcript?: string; language_code?: string };
    if (!data.transcript) return null;
    return { transcript: String(data.transcript), detectedLanguage: data.language_code };
  } catch {
    return null;
  }
}

/**
 * Document AI (sarvam-vision / doc-digitization) — Extract text from uploaded book page image or PDF.
 */
export async function parseDocumentWithSarvamVision(params: {
  fileBuffer: Buffer;
  fileName: string;
  mimeType: string;
}): Promise<{ text: string; engine: 'document-ai' } | null> {
  if (!isSarvamConfigured()) return null;

  try {
    const form = new FormData();
    const blob = new Blob([new Uint8Array(params.fileBuffer)], { type: params.mimeType || 'application/pdf' });
    form.append('file', blob, params.fileName || 'chapter.pdf');
    form.append('model', 'sarvam-vision');

    const res = await fetch(`${getBaseUrl()}/doc-digitization/parse`, {
      method: 'POST',
      headers: getAuthHeaders(),
      body: form,
    });
    if (!res.ok) return null;
    const data = (await res.json()) as { text?: string; markdown?: string; content?: string };
    const text = (data.text || data.markdown || data.content || '').trim();
    if (!text) return null;
    return { text, engine: 'document-ai' };
  } catch {
    return null;
  }
}

/**
 * Sarvam Prism Decisions API (sarvam-prism / decisions.create) — Calibrated probability scoring
 * of a learner's Feynman recap across Accuracy, Completeness, Clarity, and Retention Readiness.
 */
export async function scoreRecapWithSarvamPrism(params: {
  chapterTitle: string;
  concepts: KeyConcept[];
  transcript: string;
}): Promise<DojoScoreResult | null> {
  if (!isSarvamConfigured()) return null;

  const baseOffline = evaluateRecapOffline(params.transcript, params.concepts);
  const conceptList = params.concepts.map((c) => `${c.term}: ${c.explanation}`).join('\n');

  try {
    // Primary call: Sarvam Prism Decisions API (decisions.create)
    const res = await fetch(`${getBaseUrl()}/v1/decisions`, {
      method: 'POST',
      headers: getAuthHeaders({ 'Content-Type': 'application/json' }),
      body: JSON.stringify({
        model: 'sarvam-prism',
        input: `Chapter: ${params.chapterTitle}\nAnchor concepts:\n${conceptList}\n\nLearner Feynman Recap:\n${params.transcript}`,
        questions: [
          {
            id: 'verdict',
            type: 'choice',
            prompt: 'How ready is the learner to teach this chapter accurately?',
            options: ['Ready to teach', 'Partial recall', 'Needs review'],
          },
          {
            id: 'accuracy',
            type: 'score',
            prompt: 'Score factual & conceptual accuracy from 0 to 10.',
            scale: 10,
          },
          {
            id: 'clarity',
            type: 'score',
            prompt: 'Score plain-language Feynman clarity & analogy use from 0 to 10.',
            scale: 10,
          },
        ],
      }),
    });

    if (!res.ok) return null;

    const data = (await res.json()) as {
      decisions?: {
        verdict?: { choice?: string; probabilities?: Record<string, number> };
        accuracy?: { score?: number; confidence?: number };
        clarity?: { score?: number; confidence?: number };
      };
    };

    const verdictData = data.decisions?.verdict;
    const probs = verdictData?.probabilities;
    if (!probs) return null;

    const readyP = Number((probs['Ready to teach'] ?? baseOffline.probabilities[0].probability).toFixed(3));
    const partialP = Number((probs['Partial recall'] ?? baseOffline.probabilities[1].probability).toFixed(3));
    const reviewP = Number(Math.max(0, 1 - readyP - partialP).toFixed(3));
    const verdict: DojoScoreResult['verdict'] =
      readyP >= partialP && readyP >= reviewP
        ? 'Ready to teach'
        : partialP >= reviewP
        ? 'Partial recall'
        : 'Needs review';

    const accuracyScore = Math.round(Math.min(100, Math.max(0, (data.decisions?.accuracy?.score ?? baseOffline.dimensions[0].score / 10) * 10)));
    const clarityScore = Math.round(Math.min(100, Math.max(0, (data.decisions?.clarity?.score ?? baseOffline.dimensions[2].score / 10) * 10)));
    const completenessScore = baseOffline.dimensions[1].score;
    const overallScore = Math.round(accuracyScore * 0.4 + completenessScore * 0.35 + clarityScore * 0.25);

    return {
      ...baseOffline,
      overallScore,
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
          confidence: Number((data.decisions?.accuracy?.confidence ?? 0.86).toFixed(2)),
          rationale: 'Calibrated by Sarvam Prism against chapter concept definitions.',
        },
        baseOffline.dimensions[1],
        {
          dimension: 'Feynman Clarity',
          score: clarityScore,
          confidence: Number((data.decisions?.clarity?.confidence ?? 0.84).toFixed(2)),
          rationale: 'Evaluated by Sarvam Prism for plain-language clarity and analogies.',
        },
        {
          dimension: 'Retention Readiness',
          score: overallScore,
          confidence: Math.max(readyP, partialP, reviewP),
          rationale: `Prism verdict: ${verdict} (${Math.round(Math.max(readyP, partialP, reviewP) * 100)}% probability).`,
        },
      ],
      scoringEngine: 'sarvam-prism',
    };
  } catch {
    return null;
  }
}
