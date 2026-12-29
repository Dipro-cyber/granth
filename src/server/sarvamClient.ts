import { extractBookMetadata, extractCleanDocumentText, type DocAiPage } from '../lib/documentCleanup';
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
    'Convert the given book chapter into a concise, accurate JSON study pack.',
    'Ignore publisher ads, website URLs, store links, membership promos, copyright notices, ISBNs, page headers/footers, and cover boilerplate — focus strictly on the actual story, lessons, or content.',
    'Return ONLY valid JSON with keys:',
    'summary (string, 3-4 sentences covering the full chapter arc),',
    'audioScript (string, warm engaging spoken monologue of 140-220 words covering the beginning, key events/ideas, and ending/takeaway, ready for TTS),',
    'takeaways (array of 3-4 crisp bullet strings),',
    'feynmanPrompt (string, 1 challenge asking the learner to explain back in 60 seconds),',
    'keyConcepts (array of 3-4 objects with {term, explanation, keywords}),',
    'draftCards (array of 3-4 objects with {front, back, conceptTerm}).',
  ].join(' ');

  const userPrompt = `Book: ${params.bookTitle} by ${params.author}\nChapter: ${params.chapterTitle}\nTarget Language: ${langLabel}\n\nChapter Text:\n${params.sourceText.slice(0, 12000)}`;

  try {
    const res = await fetch(`${getBaseUrl()}/v1/chat/completions`, {
      method: 'POST',
      headers: getAuthHeaders({ 'Content-Type': 'application/json' }),
      body: JSON.stringify({
        model: 'sarvam-105b',
        temperature: 0.3,
        max_tokens: 8192,
        reasoning_effort: 'low',
        response_format: { type: 'json_object' },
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

    const unfenced = raw.replace(/^```(?:json)?\s*/i, '').replace(/\s*```$/i, '').trim();
    const jsonMatch = unfenced.match(/\{[\s\S]*\}/);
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
  if (params.sourceLang === params.targetLang) return params.text;
  const target = toSarvamLangCode(params.targetLang);
  const source = params.sourceLang === 'hinglish' ? 'auto' : toSarvamLangCode(params.sourceLang);
  if (source !== 'auto' && target === source) return params.text;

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
 * Translates a full Roman-script Hinglish chapter pack cleanly into natural English or
 * Indic scripts without mangling technical terms or phonics patterns.
 */
export async function translateBundleWithSarvam105B(params: {
  sourceLang: LanguageCode;
  targetLang: LanguageCode;
  summary: string;
  audioScript: string;
  feynmanPrompt: string;
  takeaways: string[];
}): Promise<{
  summary: string;
  audioScript: string;
  feynmanPrompt: string;
  takeaways: string[];
} | null> {
  if (!isSarvamConfigured()) return null;
  const SCRIPT_TARGETS: Record<LanguageCode, string> = {
    'en-IN': 'natural, clear English',
    hinglish: 'conversational Hinglish (Roman script mixing Hindi and English)',
    'hi-IN': 'Hindi written in Devanagari script',
    'ta-IN': 'Tamil written in Tamil script',
    'te-IN': 'Telugu written in Telugu script',
    'kn-IN': 'Kannada written in Kannada script',
    'bn-IN': 'Bengali written in Bengali script',
    'mr-IN': 'Marathi written in Devanagari script',
    'gu-IN': 'Gujarati written in Gujarati script',
    'ml-IN': 'Malayalam written in Malayalam script',
    'pa-IN': 'Punjabi written in Gurmukhi script',
    'or-IN': 'Odia written in Odia script',
  };
  const targetLabel = SCRIPT_TARGETS[params.targetLang] ?? 'natural, clear English';

  const takeawaysBlock = params.takeaways.map((t) => `- ${t}`).join('\n');
  const userContent = [
    `SUMMARY: ${params.summary}`,
    `AUDIO SCRIPT: ${params.audioScript}`,
    `FEYNMAN PROMPT: ${params.feynmanPrompt}`,
    `TAKEAWAYS:\n${takeawaysBlock}`,
  ].join('\n\n');

  try {
    const res = await fetch(`${getBaseUrl()}/v1/chat/completions`, {
      method: 'POST',
      headers: getAuthHeaders({ 'Content-Type': 'application/json' }),
      body: JSON.stringify({
        model: 'sarvam-105b',
        temperature: 0.2,
        max_tokens: 4096,
        reasoning_effort: 'low',
        response_format: { type: 'json_object' },
        messages: [
          {
            role: 'system',
            content:
              `Translate the ${params.sourceLang} reading notes into ${targetLabel}. Do not leave untranslated source words (except proper nouns and quoted phonics sounds like at, an, am, ap). Return ONLY a JSON object with keys: summary (string), audioScript (string), feynmanPrompt (string), takeaways (array of strings matching the input count).`,
          },
          {
            role: 'user',
            content: userContent,
          },
        ],
      }),
    });
    if (!res.ok) return null;
    const data = (await res.json()) as {
      choices?: Array<{ message?: { content?: string } }>;
    };
    const raw = data.choices?.[0]?.message?.content?.trim();
    if (!raw) return null;
    const parsed = JSON.parse(raw) as {
      summary?: unknown;
      audioScript?: unknown;
      feynmanPrompt?: unknown;
      takeaways?: unknown;
    };
    const nextSummary = String(parsed.summary || '').trim();
    if (!nextSummary || nextSummary.toLowerCase() === params.summary.trim().toLowerCase()) {
      return null;
    }
    return {
      summary: nextSummary,
      audioScript: String(parsed.audioScript || nextSummary),
      feynmanPrompt: String(parsed.feynmanPrompt || params.feynmanPrompt),
      takeaways: Array.isArray(parsed.takeaways)
        ? parsed.takeaways.map(String)
        : params.takeaways,
    };
  } catch {
    return null;
  }
}

/**
 * Translates Anchor Concept terms and explanations into the target language so
 * Dojo cards and Live Concept Detector chips localize alongside the chapter brief.
 */
export async function translateConceptsList(params: {
  concepts: Array<{ id: string; term: string; explanation: string }>;
  sourceLang: LanguageCode;
  targetLang: LanguageCode;
}): Promise<Array<{ id: string; term: string; explanation: string }>> {
  if (!isSarvamConfigured() || params.concepts.length === 0) return params.concepts;
  if (params.sourceLang === params.targetLang) return params.concepts;

  // Use Mayura in parallel for direct native-script translation
  if (params.sourceLang !== 'hinglish' && params.targetLang !== 'hinglish') {
    const results = await Promise.all(
      params.concepts.map(async (c) => {
        const [tTerm, tExp] = await Promise.all([
          translateWithMayura({ text: c.term, sourceLang: params.sourceLang, targetLang: params.targetLang }),
          translateWithMayura({ text: c.explanation, sourceLang: params.sourceLang, targetLang: params.targetLang }),
        ]);
        return {
          id: c.id,
          term: tTerm || c.term,
          explanation: tExp || c.explanation,
        };
      })
    );
    return results;
  }

  // Use a single Sarvam 105B JSON call for Hinglish directions so terms stay concise (1-4 words)
  // rather than expanding into full flashcard sentences.
  try {
    const targetLabel =
      params.targetLang === 'hinglish'
        ? 'natural conversational Hinglish in Roman script (mixing Hindi and English)'
        : 'natural, clear English (no Hindi words)';
    const res = await fetch(`${getBaseUrl()}/v1/chat/completions`, {
      method: 'POST',
      headers: getAuthHeaders({ 'Content-Type': 'application/json' }),
      body: JSON.stringify({
        model: 'sarvam-105b',
        temperature: 0.2,
        max_tokens: 4096,
        reasoning_effort: 'low',
        response_format: { type: 'json_object' },
        messages: [
          {
            role: 'system',
            content:
              `You translate study-card concepts from ${params.sourceLang} into ${targetLabel}. ` +
              `Every "term" MUST be a short 1 to 4 word label (never a sentence or definition). ` +
              `Every "explanation" MUST be rewritten in ${targetLabel} (do NOT copy the input English text verbatim). ` +
              `Return ONLY a JSON object: {"concepts":[{"id":"...","term":"...","explanation":"..."}]} preserving exact IDs and order.`,
          },
          {
            role: 'user',
            content: JSON.stringify({
              concepts: [
                params.targetLang === 'hinglish'
                  ? {
                      id: 'ex1',
                      term: 'Compound Effect',
                      explanation: 'Small daily improvements add up to massive results over time.',
                    }
                  : {
                      id: 'ex1',
                      term: 'Chhote Badlav ka Asar',
                      explanation: 'Roz ke chhote-chhote improvements samay ke saath bahut bade results ban jaate hain.',
                    },
              ],
            }),
          },
          {
            role: 'assistant',
            content: JSON.stringify({
              concepts: [
                params.targetLang === 'hinglish'
                  ? {
                      id: 'ex1',
                      term: 'Chhote Badlav ka Asar',
                      explanation: 'Roz ke chhote-chhote improvements samay ke saath bahut bade results ban jaate hain.',
                    }
                  : {
                      id: 'ex1',
                      term: 'Compound Effect',
                      explanation: 'Small daily improvements add up to massive results over time.',
                    },
              ],
            }),
          },
          {
            role: 'user',
            content: JSON.stringify({
              concepts: params.concepts.map(({ id, term, explanation }) => ({ id, term, explanation })),
            }),
          },
        ],
      }),
    });
    if (!res.ok) return params.concepts;
    const data = (await res.json()) as {
      choices?: Array<{ message?: { content?: string } }>;
    };
    const raw = data.choices?.[0]?.message?.content?.trim();
    if (!raw) return params.concepts;
    const parsed = JSON.parse(raw) as {
      concepts?: Array<{ id?: unknown; term?: unknown; explanation?: unknown }>;
    };
    if (!Array.isArray(parsed.concepts)) return params.concepts;
    return params.concepts.map((orig) => {
      const hit = parsed.concepts?.find((item) => String(item.id || '') === orig.id);
      const nextTerm = typeof hit?.term === 'string' ? hit.term.trim() : '';
      const nextExp = typeof hit?.explanation === 'string' ? hit.explanation.trim() : '';
      // Guard against bloated sentence-length concept labels
      const useTerm = nextTerm && nextTerm.split(/\s+/).length <= Math.max(6, orig.term.split(/\s+/).length + 3)
        ? nextTerm
        : orig.term;
      return {
        id: orig.id,
        term: useTerm,
        explanation: nextExp || orig.explanation,
      };
    });
  } catch {
    return params.concepts;
  }
}

/**
 * Translates a single flashcard {front, back} pair into any supported language.
 * Uses Sarvam 105B for Hinglish conversion (clean Roman Hindi+English) and Mayura
 * Translate for native Indic scripts with a Sarvam 105B fallback.
 */
export async function translateFlashcardPair(params: {
  front: string;
  back: string;
  sourceLang: LanguageCode;
  targetLang: LanguageCode;
}): Promise<{ front: string; back: string; engine: 'mayura-translate' | 'sarvam-105b' } | null> {
  if (!isSarvamConfigured()) return null;
  if (params.sourceLang === params.targetLang) {
    return { front: params.front, back: params.back, engine: 'mayura-translate' };
  }

  // Try Mayura first when translating to/from native scripts (non-hinglish source)
  if (params.sourceLang !== 'hinglish' && params.targetLang !== 'hinglish') {
    const [tFront, tBack] = await Promise.all([
      translateWithMayura({ text: params.front, sourceLang: params.sourceLang, targetLang: params.targetLang }),
      translateWithMayura({ text: params.back, sourceLang: params.sourceLang, targetLang: params.targetLang }),
    ]);
    if (tFront && tBack) {
      return { front: tFront, back: tBack, engine: 'mayura-translate' };
    }
  }

  // Use Sarvam 105B for Hinglish (both directions) or as fallback when Mayura fails.
  // Translating front and back independently in plain text prevents JSON merge/leak bugs.
  const SCRIPT_TARGETS: Record<LanguageCode, string> = {
    'en-IN': 'natural, clear English (no Hindi words)',
    hinglish:
      'natural conversational Hinglish in Roman script (mixing Hindi grammar/words with key English terms)',
    'hi-IN': 'Hindi written in Devanagari script',
    'ta-IN': 'Tamil written in Tamil script',
    'te-IN': 'Telugu written in Telugu script',
    'kn-IN': 'Kannada written in Kannada script',
    'bn-IN': 'Bengali written in Bengali script',
    'mr-IN': 'Marathi written in Devanagari script',
    'gu-IN': 'Gujarati written in Gujarati script',
    'ml-IN': 'Malayalam written in Malayalam script',
    'pa-IN': 'Punjabi written in Gurmukhi script',
    'or-IN': 'Odia written in Odia script',
  };
  const targetLabel = SCRIPT_TARGETS[params.targetLang] ?? 'natural, clear English';

  const stripArtifacts = (text: string) =>
    text
      .replace(/^```[\s\S]*?```$/g, (m) => m.replace(/```/g, ''))
      .replace(/^["'`]+|["'`]+$/g, '')
      .replace(/^(?:QUESTION|ANSWER|FRONT|BACK|Q|A|TRANSLATION)\s*:\s*/i, '')
      .trim();

  const normalizeCompare = (text: string) =>
    text.toLowerCase().replace(/[^\p{L}\p{N}]+/gu, ' ').trim();

  const translateOneLine = async (text: string, attempt = 0): Promise<string | null> => {
    const messages: Array<{ role: 'system' | 'user' | 'assistant'; content: string }> = [
      {
        role: 'system',
        content: `Translate the user's single flashcard sentence into ${targetLabel}. Keep numbers, formulas, and core terms intact. Output ONLY the translated sentence—no quotes, no labels, no explanations.`,
      },
    ];

    if (params.targetLang === 'hinglish') {
      messages.push(
        { role: 'user', content: 'Why do tiny daily habits beat massive one-time efforts?' },
        { role: 'assistant', content: 'Chhoti roz ki habits bade one-time efforts se better kyun hoti hain?' },
        { role: 'user', content: 'You end up nearly 37 times better through compounding.' },
        { role: 'assistant', content: 'Compounding ki wajah se aap lagbhag 37 guna better ho jaate hain.' }
      );
    }

    messages.push({ role: 'user', content: text });

    try {
      const res = await fetch(`${getBaseUrl()}/v1/chat/completions`, {
        method: 'POST',
        headers: getAuthHeaders({ 'Content-Type': 'application/json' }),
        body: JSON.stringify({
          model: 'sarvam-105b',
          temperature: attempt === 0 ? 0.25 : 0.45,
          max_tokens: 4096,
          reasoning_effort: 'low',
          messages,
        }),
      });
      if (!res.ok) return null;
      const data = (await res.json()) as {
        choices?: Array<{ message?: { content?: string } }>;
      };
      const raw = data.choices?.[0]?.message?.content?.trim();
      if (!raw) return null;
      const cleaned = stripArtifacts(raw);
      if (!cleaned) return null;
      if (normalizeCompare(cleaned) === normalizeCompare(text)) {
        return attempt === 0 ? translateOneLine(text, 1) : null;
      }
      return cleaned;
    } catch {
      return null;
    }
  };

  const [nextFront, nextBack] = await Promise.all([
    translateOneLine(params.front),
    translateOneLine(params.back),
  ]);

  if (!nextFront || !nextBack) return null;
  return { front: nextFront, back: nextBack, engine: 'sarvam-105b' };
}

/**
 * Bulbul TTS (bulbul:v3 at /text-to-speech) — Natural Indian-language speech synthesis.
 */
function splitTextForBulbul(text: string, maxChars = 460): string[] {
  const cleaned = text.replace(/\s+/g, ' ').trim();
  if (!cleaned) return [];
  if (cleaned.length <= maxChars) return [cleaned];

  const sentences = cleaned.split(/(?<=[.!?।])\s+/);
  const chunks: string[] = [];
  let current = '';

  for (const rawSentence of sentences) {
    const sentence = rawSentence.trim();
    if (!sentence) continue;
    if (sentence.length > maxChars) {
      if (current) {
        chunks.push(current);
        current = '';
      }
      const words = sentence.split(/\s+/);
      let part = '';
      for (const word of words) {
        const candidate = part ? `${part} ${word}` : word;
        if (candidate.length > maxChars && part) {
          chunks.push(part);
          part = word.slice(0, maxChars);
        } else {
          part = candidate;
        }
      }
      if (part) chunks.push(part);
      continue;
    }

    const candidate = current ? `${current} ${sentence}` : sentence;
    if (candidate.length > maxChars && current) {
      chunks.push(current);
      current = sentence;
    } else {
      current = candidate;
    }
  }
  if (current) chunks.push(current);
  return chunks.slice(0, 6);
}

function findWavDataChunk(buf: Buffer): { headerEnd: number; dataStart: number; dataSize: number } | null {
  if (buf.length < 44 || buf.toString('ascii', 0, 4) !== 'RIFF' || buf.toString('ascii', 8, 12) !== 'WAVE') {
    return null;
  }
  let offset = 12;
  while (offset + 8 <= buf.length) {
    const id = buf.toString('ascii', offset, offset + 4);
    const size = buf.readUInt32LE(offset + 4);
    const chunkDataStart = offset + 8;
    if (id === 'data') {
      const clampedSize = Math.min(size, buf.length - chunkDataStart);
      return { headerEnd: chunkDataStart, dataStart: chunkDataStart, dataSize: clampedSize };
    }
    offset = chunkDataStart + size + (size % 2);
  }
  return null;
}

function concatWavBuffers(buffers: Buffer[]): Buffer {
  if (buffers.length === 1) return buffers[0];
  const parsed = buffers.map((b) => ({ buf: b, info: findWavDataChunk(b) }));
  if (parsed.some((p) => !p.info)) return buffers[0];

  const first = parsed[0];
  const header = Buffer.from(first.buf.subarray(0, first.info!.headerEnd));
  const pcmParts = parsed.map((p) => p.buf.subarray(p.info!.dataStart, p.info!.dataStart + p.info!.dataSize));
  const totalPcmBytes = pcmParts.reduce((acc, part) => acc + part.length, 0);

  // Rewrite RIFF chunk size and data subchunk size
  header.writeUInt32LE(header.length - 8 + totalPcmBytes, 4);
  header.writeUInt32LE(totalPcmBytes, header.length - 4);
  return Buffer.concat([header, ...pcmParts]);
}

export async function synthesizeWithBulbul(params: {
  text: string;
  language: LanguageCode;
  speaker?: string;
  pace?: number;
}): Promise<{ audioBase64: string; mimeType: string } | null> {
  if (!isSarvamConfigured()) return null;
  const targetLang = toSarvamLangCode(params.language);
  const chunks = splitTextForBulbul(params.text, 460);
  if (chunks.length === 0) return null;

  try {
    const wavBuffers: Buffer[] = [];
    for (const chunk of chunks) {
      const res = await fetch(`${getBaseUrl()}/text-to-speech`, {
        method: 'POST',
        headers: getAuthHeaders({ 'Content-Type': 'application/json' }),
        body: JSON.stringify({
          inputs: [chunk],
          target_language_code: targetLang,
          ...(params.speaker ? { speaker: params.speaker } : { speaker: 'ritu' }),
          pace: Math.min(1.6, Math.max(0.7, params.pace ?? 1.0)),
          model: 'bulbul:v3',
          enable_preprocessing: true,
        }),
      });
      if (!res.ok) return null;
      const data = (await res.json()) as { audios?: string[] };
      const first = data.audios?.[0];
      if (!first) return null;
      wavBuffers.push(Buffer.from(first, 'base64'));
    }

    const combined = concatWavBuffers(wavBuffers);
    return { audioBase64: combined.toString('base64'), mimeType: 'audio/wav' };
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
}): Promise<{
  transcript: string;
  detectedLanguage?: string;
  empty?: boolean;
  error?: string;
}> {
  if (!isSarvamConfigured()) {
    return { transcript: '', error: 'Sarvam API key not set — use live browser dictation or type your recap.' };
  }

  try {
    const baseMime = (params.mimeType || 'audio/webm').split(';')[0].trim().toLowerCase();
    const ext = baseMime.includes('wav')
      ? 'wav'
      : baseMime.includes('mp4') || baseMime.includes('m4a')
      ? 'm4a'
      : baseMime.includes('ogg')
      ? 'ogg'
      : 'webm';
    const form = new FormData();
    const blob = new Blob([new Uint8Array(params.audioBuffer)], { type: baseMime || 'audio/webm' });
    form.append('file', blob, `recap.${ext}`);
    form.append('model', 'saaras:v3');
    form.append('language_code', params.language === 'hinglish' ? 'unknown' : toSarvamLangCode(params.language));

    const res = await fetch(`${getBaseUrl()}/speech-to-text`, {
      method: 'POST',
      headers: getAuthHeaders(),
      body: form,
    });
    if (!res.ok) {
      let message = 'Saaras speech transcription failed. Please retry or type your recap.';
      try {
        const errBody = (await res.json()) as { error?: { message?: string }; detail?: string; message?: string };
        const detail = errBody.error?.message || errBody.detail || errBody.message;
        if (detail) message = detail;
      } catch {
        // keep default message
      }
      return { transcript: '', error: message };
    }
    const data = (await res.json()) as { transcript?: string; language_code?: string };
    const text = String(data.transcript ?? '').trim();
    if (!text) {
      return { transcript: '', detectedLanguage: data.language_code, empty: true };
    }
    return { transcript: text, detectedLanguage: data.language_code };
  } catch {
    return { transcript: '', error: 'Network error reaching Saaras STT. Please retry or type your recap.' };
  }
}

/**
 * Document AI (/doc-ai/v1/job/parse) — Async parse of PDFs & book page images
 * with status polling and reading-order text extraction.
 */
export async function parseDocumentWithSarvamVision(params: {
  fileBuffer: Buffer;
  fileName: string;
  mimeType: string;
}): Promise<{
  text: string;
  engine: 'document-ai';
  pagesProcessed?: number;
  bookTitle?: string;
  author?: string;
} | null> {
  if (!isSarvamConfigured()) return null;

  try {
    const form = new FormData();
    const blob = new Blob([new Uint8Array(params.fileBuffer)], { type: params.mimeType || 'application/pdf' });
    form.append('file', blob, params.fileName || 'chapter.pdf');
    form.append('output_format', 'md');
    form.append('digital_text', 'true');

    const startRes = await fetch(`${getBaseUrl()}/doc-ai/v1/job/parse`, {
      method: 'POST',
      headers: getAuthHeaders(),
      body: form,
    });
    if (!startRes.ok) return null;

    const startData = (await startRes.json()) as { job_id?: string };
    const jobId = startData.job_id;
    if (!jobId) return null;

    let finalStatus = 'pending';
    let pagesProcessed = 0;

    // Poll up to ~40s (20 × 2s) for multi-page PDFs / scans
    for (let attempt = 0; attempt < 20; attempt += 1) {
      await new Promise((resolve) => setTimeout(resolve, attempt === 0 ? 1200 : 2000));
      const statusRes = await fetch(`${getBaseUrl()}/doc-ai/v1/job/${encodeURIComponent(jobId)}/status`, {
        headers: getAuthHeaders(),
      });
      if (!statusRes.ok) continue;

      const statusData = (await statusRes.json()) as {
        status?: string;
        usage?: { pages_succeeded?: number; pages_processed?: number };
      };
      finalStatus = statusData.status || finalStatus;
      pagesProcessed = statusData.usage?.pages_succeeded ?? statusData.usage?.pages_processed ?? pagesProcessed;

      if (finalStatus === 'completed' || finalStatus === 'partially_completed') break;
      if (finalStatus === 'failed' || finalStatus === 'rejected') return null;
    }

    if (finalStatus !== 'completed' && finalStatus !== 'partially_completed') return null;

    const resultsRes = await fetch(`${getBaseUrl()}/doc-ai/v1/job/${encodeURIComponent(jobId)}/results`, {
      headers: getAuthHeaders(),
    });
    if (!resultsRes.ok) return null;

    const resultsData = (await resultsRes.json()) as {
      documents?: Array<{
        pages?: DocAiPage[];
      }>;
    };

    const allPages = (resultsData.documents ?? []).flatMap((doc) => doc.pages ?? []);
    const cleaned = extractCleanDocumentText(allPages);
    if (!cleaned.text) return null;
    const meta = extractBookMetadata(allPages, params.fileName);
    return {
      text: cleaned.text,
      engine: 'document-ai',
      pagesProcessed: Math.max(pagesProcessed, cleaned.pagesProcessed),
      ...(meta.bookTitle ? { bookTitle: meta.bookTitle } : {}),
      ...(meta.author ? { author: meta.author } : {}),
    };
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

/**
 * Dictate API (/v2/dictate) — Cleans messy spoken Feynman recaps (strips fillers,
 * punctuates, and preserves custom book/chapter vocabulary across Indian languages).
 */
export async function transcribeWithDictate(params: {
  audioBuffer?: Buffer;
  mimeType?: string;
  rawText?: string;
  language: LanguageCode;
  vocabulary?: string[];
}): Promise<{ text: string; engine: 'dictate' } | null> {
  if (!isSarvamConfigured() || !params.audioBuffer) return null;

  try {
    const ext = params.mimeType?.includes('wav') ? 'wav' : params.mimeType?.includes('mp4') ? 'm4a' : 'webm';
    const form = new FormData();
    const blob = new Blob([new Uint8Array(params.audioBuffer)], {
      type: params.mimeType || 'audio/webm',
    });
    form.append('file', blob, `dictate.${ext}`);
    form.append('language_code', toSarvamLangCode(params.language));
    if (params.vocabulary && params.vocabulary.length > 0) {
      form.append('vocabulary', JSON.stringify(params.vocabulary.slice(0, 20)));
    }

    const res = await fetch(`${getBaseUrl()}/v2/dictate`, {
      method: 'POST',
      headers: getAuthHeaders(),
      body: form,
    });
    if (!res.ok) return null;
    const data = (await res.json()) as { text?: string; transcript?: string };
    const cleaned = (data.text || data.transcript || '').trim();
    if (!cleaned) return null;
    return { text: cleaned, engine: 'dictate' };
  } catch {
    return null;
  }
}

/**
 * Token Factory (/v2/chat/completions) — OpenAI-compatible open-weight LLM gateway
 * hosting Sarvam 105B, DeepSeek, and Gemma models for Socratic Feynman hints.
 */
export async function generateHintWithTokenFactory(params: {
  model: string;
  chapterTitle: string;
  concepts: KeyConcept[];
  transcript: string;
  targetLang?: LanguageCode;
}): Promise<{ hint: string; focusConcept: string; model: string; engine: 'token-factory' } | null> {
  if (!isSarvamConfigured()) return null;

  const lang = params.targetLang || 'en-IN';
  const LANG_NAMES: Record<LanguageCode, string> = {
    'en-IN': 'clear English',
    hinglish: 'natural conversational Hinglish in Roman script (mixing Hindi and English)',
    'hi-IN': 'Hindi written in Devanagari script',
    'ta-IN': 'Tamil written in Tamil script',
    'te-IN': 'Telugu written in Telugu script',
    'kn-IN': 'Kannada written in Kannada script',
    'bn-IN': 'Bengali written in Bengali script',
    'mr-IN': 'Marathi written in Devanagari script',
    'gu-IN': 'Gujarati written in Gujarati script',
    'ml-IN': 'Malayalam written in Malayalam script',
    'pa-IN': 'Punjabi written in Gurmukhi script',
    'or-IN': 'Odia written in Odia script',
  };
  const langLabel = LANG_NAMES[lang] ?? 'clear English';

  const allowedModels = new Set(['sarvam-105b', 'deepseek', 'gemma-3-27b-it']);
  const safeModel = allowedModels.has(params.model) ? params.model : 'sarvam-105b';
  const conceptSummary = params.concepts.map((c) => `${c.term}: ${c.explanation}`).join('\n');

  try {
    const res = await fetch(`${getBaseUrl()}/v2/chat/completions`, {
      method: 'POST',
      headers: getAuthHeaders({ 'Content-Type': 'application/json' }),
      body: JSON.stringify({
        model: safeModel,
        temperature: 0.4,
        max_tokens: 1600,
        reasoning_effort: 'low',
        messages: [
          {
            role: 'system',
            content:
              `You are a warm Socratic reading tutor inside Granth. Return ONE short hint sentence strictly in ${langLabel} guiding the learner to recall a missing concept without giving away the entire answer. Do not reply in English unless the requested language is English.`,
          },
          {
            role: 'user',
            content: `Chapter: ${params.chapterTitle}\nConcepts:\n${conceptSummary}\n\nLearner draft so far:\n${params.transcript.slice(0, 1500)}`,
          },
        ],
      }),
    });
    if (!res.ok) return null;
    const data = (await res.json()) as {
      choices?: Array<{ message?: { content?: string } }>;
    };
    let hint = data.choices?.[0]?.message?.content?.trim();
    if (!hint) return null;
    if (lang !== 'en-IN' && lang !== 'hinglish' && /^[A-Za-z0-9\s.,?!'"\-:;()]+$/.test(hint)) {
      const translated = await translateWithMayura({ text: hint, sourceLang: 'en-IN', targetLang: lang });
      if (translated) hint = translated;
    }
    return {
      hint,
      focusConcept: params.concepts[0]?.term ?? params.chapterTitle,
      model: safeModel,
      engine: 'token-factory',
    };
  } catch {
    return null;
  }
}

/**
 * Content Studio (Instant Voice Cloning /voices/clone & Dubbing pipeline) — Calls
 * POST /voices/clone when a saved voice_id is provided, otherwise synthesizes a
 * studio narration preview with bulbul:v4-flash and returns an SRT dubbing bundle.
 */
export async function submitContentStudioJob(params: {
  text: string;
  language: LanguageCode;
  targetLanguages: LanguageCode[];
  voiceId?: string;
}): Promise<{ jobId?: string; audioBase64?: string; endpoint: string; engine: 'content-studio' | 'offline-studio' }> {
  const voiceId = (params.voiceId || process.env.SARVAM_CONTENT_STUDIO_VOICE_ID || '').trim();
  if (!isSarvamConfigured()) {
    return { endpoint: '/voices/clone', engine: 'offline-studio' };
  }

  try {
    if (voiceId) {
      const cloneRes = await fetch(`${getBaseUrl()}/voices/clone`, {
        method: 'POST',
        headers: getAuthHeaders({ 'Content-Type': 'application/json' }),
        body: JSON.stringify({
          voice_id: voiceId,
          text: params.text.slice(0, 1200),
          language_code: toSarvamLangCode(params.language),
        }),
      });
      if (cloneRes.ok) {
        const cloneData = (await cloneRes.json()) as {
          audio?: string;
          audios?: string[];
          request_id?: string;
        };
        return {
          jobId: cloneData.request_id,
          audioBase64: cloneData.audio || cloneData.audios?.[0],
          endpoint: '/voices/clone',
          engine: 'content-studio',
        };
      }
    }

    const res = await fetch(`${getBaseUrl()}/text-to-speech`, {
      method: 'POST',
      headers: getAuthHeaders({ 'Content-Type': 'application/json' }),
      body: JSON.stringify({
        inputs: [params.text.slice(0, 1200)],
        target_language_code: toSarvamLangCode(params.language),
        model: 'bulbul:v4-flash',
        enable_preprocessing: true,
      }),
    });
    if (!res.ok) return { endpoint: '/voices/clone', engine: 'offline-studio' };
    const data = (await res.json()) as { audios?: string[]; request_id?: string };
    return {
      jobId: data.request_id,
      audioBase64: data.audios?.[0],
      endpoint: '/voices/clone',
      engine: 'content-studio',
    };
  } catch {
    return { endpoint: '/voices/clone', engine: 'offline-studio' };
  }
}

/**
 * Voice Agents (Samvaad) — Builds a live Socratic tutor agent configuration and,
 * when SAMVAAD_AGENT_ID + SARVAM_API_KEY are set, fetches recent analytics summary.
 */
export async function fetchVoiceAgentConfig(params: {
  chapterTitle: string;
  language: LanguageCode;
  concepts: KeyConcept[];
}): Promise<{
  agentId: string | null;
  endpoint: string;
  languageCode: string;
  systemInstructions: string;
  recentInteractionsCount?: number;
  latestOutcome?: string;
  engine: 'voice-agents' | 'offline-samvaad';
}> {
  const orgId = (process.env.SARVAM_VOICE_AGENT_ORG_ID || '').trim();
  const workspaceId = (process.env.SARVAM_VOICE_AGENT_WORKSPACE_ID || '').trim();
  const agentId = (process.env.SARVAM_VOICE_AGENT_ID || '').trim() || null;
  const agentApiKey = (process.env.SARVAM_VOICE_AGENT_API_KEY || getApiKey()).trim();
  const languageCode = toSarvamLangCode(params.language);
  const endpoint =
    orgId && workspaceId && agentId
      ? `https://apps.sarvam.ai/api/analytics/v1/${encodeURIComponent(orgId)}/${encodeURIComponent(workspaceId)}/${encodeURIComponent(agentId)}/interactions`
      : 'https://apps.sarvam.ai/api/analytics/v1';

  const systemInstructions = [
    `You are Granth's Samvaad voice reading coach for "${params.chapterTitle}".`,
    `Conduct a concise 3-turn Socratic recall drill in ${languageCode}.`,
    `Anchor concepts to probe: ${params.concepts.map((c) => c.term).join(', ')}.`,
  ].join(' ');

  if (agentApiKey && orgId && workspaceId && agentId) {
    try {
      const end = new Date().toISOString();
      const start = new Date(Date.now() - 30 * 24 * 3600 * 1000).toISOString();
      const url = `${endpoint}?start_datetime=${encodeURIComponent(start)}&end_datetime=${encodeURIComponent(end)}&limit=10&offset=0`;
      const analyticsRes = await fetch(url, {
        headers: { 'X-API-Key': agentApiKey },
      });
      if (analyticsRes.ok) {
        const data = (await analyticsRes.json()) as {
          interactions?: Array<{ outcome?: string; drill_outcome?: string }>;
          items?: Array<{ outcome?: string; drill_outcome?: string }>;
          total?: number;
        };
        const list = Array.isArray(data.interactions)
          ? data.interactions
          : Array.isArray(data.items)
          ? data.items
          : [];
        const latest = list[0];
        return {
          agentId,
          endpoint,
          languageCode,
          systemInstructions,
          recentInteractionsCount: typeof data.total === 'number' ? data.total : list.length,
          latestOutcome: latest?.drill_outcome || latest?.outcome,
          engine: 'voice-agents',
        };
      }
    } catch {
      // Fallback below
    }
  }

  return {
    agentId,
    endpoint,
    languageCode,
    systemInstructions,
    engine: 'offline-samvaad',
  };
}

/**
 * Indus Cowork — Optional webhook dispatch for agentic reading study plans
 * (Calendar blocks, Notes archive, Gmail weekly digest).
 */
export async function dispatchCoworkWebhook(payload: unknown): Promise<{
  delivered: boolean;
  engine: 'cowork-webhook' | 'cowork-manifest';
}> {
  const webhookUrl = (process.env.SARVAM_COWORK_WEBHOOK_URL || '').trim();
  if (!webhookUrl) return { delivered: false, engine: 'cowork-manifest' };

  try {
    const parsed = new URL(webhookUrl);
    if (parsed.protocol !== 'https:') return { delivered: false, engine: 'cowork-manifest' };
    const res = await fetch(parsed.toString(), {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(payload),
    });
    return { delivered: res.ok, engine: res.ok ? 'cowork-webhook' : 'cowork-manifest' };
  } catch {
    return { delivered: false, engine: 'cowork-manifest' };
  }
}

