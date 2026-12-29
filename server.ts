import 'dotenv/config';
import express, { type Request, type Response } from 'express';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { evaluateRecapOffline } from './src/lib/offlineRubric';
import {
  buildCoworkMcpManifest,
  buildCoworkStudyPlan,
  buildSocraticHintLocally,
  buildSrtPreview,
  buildVoiceAgentTurns,
  cleanDictationLocally,
} from './src/lib/sarvamWorkflows';
import {
  dispatchCoworkWebhook,
  fetchVoiceAgentConfig,
  generateHintWithTokenFactory,
  isSarvamConfigured,
  parseDocumentWithSarvamVision,
  scoreRecapWithSarvamPrism,
  submitContentStudioJob,
  summarizeWithSarvam105B,
  synthesizeWithBulbul,
  transcribeWithDictate,
  transcribeWithSaaras,
  translateBundleWithSarvam105B,
  translateWithMayura,
} from './src/server/sarvamClient';
import type { KeyConcept, LanguageCode } from './src/types';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const ALLOWED_LANGS = new Set<LanguageCode>([
  'en-IN',
  'hinglish',
  'hi-IN',
  'ta-IN',
  'te-IN',
  'kn-IN',
  'bn-IN',
  'mr-IN',
  'gu-IN',
  'ml-IN',
  'pa-IN',
  'or-IN',
]);

const ALLOWED_UPLOAD_MIMES = new Set([
  'application/pdf',
  'image/png',
  'image/jpeg',
  'image/jpg',
  'image/webp',
  'text/plain',
  'text/markdown',
]);

function asLanguage(value: unknown): LanguageCode {
  if (typeof value === 'string' && ALLOWED_LANGS.has(value as LanguageCode)) {
    return value as LanguageCode;
  }
  return 'en-IN';
}

function asTrimmedString(value: unknown, maxLen: number): string {
  if (typeof value !== 'string') return '';
  return value.trim().slice(0, maxLen);
}

const app = express();
app.disable('x-powered-by');
app.use(express.json({ limit: '10mb' }));

// Health & capabilities (never exposes secrets)
app.get('/api/health', (_req: Request, res: Response) => {
  const configured = isSarvamConfigured();
  res.json({
    ok: true,
    sarvam: {
      configured,
      products: {
        documentAi: configured,
        sarvam105b: configured,
        mayuraTranslate: configured,
        bulbulTts: configured,
        saarasStt: configured,
        sarvamPrism: configured,
        tokenFactory: configured,
        dictate: configured,
        voiceAgents: configured,
        contentStudio: configured,
        cowork: true,
      },
    },
  });
});

// Document AI: parse uploaded PDF/image/text into chapter excerpt
app.post('/api/document/parse', async (req: Request, res: Response) => {
  const fileName = asTrimmedString(req.body?.fileName, 160) || 'chapter.txt';
  const mimeType = asTrimmedString(req.body?.mimeType, 100) || 'text/plain';
  const base64Data = typeof req.body?.base64Data === 'string' ? req.body.base64Data : '';

  if (!ALLOWED_UPLOAD_MIMES.has(mimeType)) {
    res.status(400).json({ error: 'Unsupported file type. Upload PDF, PNG, JPEG, WebP, TXT, or MD.' });
    return;
  }
  if (!base64Data || base64Data.length > 9_000_000) {
    res.status(400).json({ error: 'Missing or oversized file payload (max 6MB).' });
    return;
  }

  try {
    const buffer = Buffer.from(base64Data, 'base64');

    if (mimeType === 'text/plain' || mimeType === 'text/markdown') {
      const text = buffer.toString('utf8').trim();
      res.json({ text, engine: 'file-text' });
      return;
    }

    const parsed = await parseDocumentWithSarvamVision({ fileBuffer: buffer, fileName, mimeType });
    if (parsed) {
      res.json(parsed);
      return;
    }

    res.status(503).json({
      error: isSarvamConfigured()
        ? 'Document AI could not parse this file. You can paste the chapter excerpt directly.'
        : 'Sarvam API key is not configured on the server yet. Paste text or upload a .txt/.md chapter.',
      needsApiKey: !isSarvamConfigured(),
    });
  } catch {
    res.status(500).json({ error: 'Unable to process document upload.' });
  }
});

// Sarvam 105B: generate structured vernacular chapter pack
app.post('/api/chapter/summarize', async (req: Request, res: Response) => {
  const bookTitle = asTrimmedString(req.body?.bookTitle, 160);
  const author = asTrimmedString(req.body?.author, 120) || 'Unknown';
  const chapterTitle = asTrimmedString(req.body?.chapterTitle, 180);
  const sourceText = asTrimmedString(req.body?.sourceText, 12000);
  const language = asLanguage(req.body?.language);

  if (!bookTitle || !chapterTitle || sourceText.length < 30) {
    res.status(400).json({ error: 'Please provide book title, chapter title, and at least 30 characters of text.' });
    return;
  }

  const aiPack = await summarizeWithSarvam105B({
    bookTitle,
    author,
    chapterTitle,
    sourceText,
    language,
  });

  if (aiPack) {
    res.json({ engine: 'sarvam-105b', ...aiPack });
    return;
  }

  res.json({ engine: 'offline-local', fallback: true });
});

// Mayura / Sarvam Translate: translate summary, takeaways, audio script, and prompt
app.post('/api/translate', async (req: Request, res: Response) => {
  const sourceLang = asLanguage(req.body?.sourceLang);
  const targetLang = asLanguage(req.body?.targetLang);
  const summary = asTrimmedString(req.body?.summary, 2000);
  const audioScript = asTrimmedString(req.body?.audioScript, 2500);
  const feynmanPrompt = asTrimmedString(req.body?.feynmanPrompt, 600);
  const takeawaysRaw = Array.isArray(req.body?.takeaways) ? req.body.takeaways : [];
  const takeaways = takeawaysRaw.slice(0, 6).map((t: unknown) => asTrimmedString(t, 400)).filter(Boolean);

  if (!summary) {
    res.status(400).json({ error: 'Summary text is required for translation.' });
    return;
  }

  if (!isSarvamConfigured()) {
    res.json({ engine: 'offline-local', fallback: true });
    return;
  }

  if (sourceLang === 'hinglish' && targetLang !== 'hinglish') {
    const translated = await translateBundleWithSarvam105B({
      sourceLang,
      targetLang,
      summary,
      audioScript: audioScript || summary,
      feynmanPrompt,
      takeaways,
    });
    if (translated) {
      res.json({
        engine: 'mayura-translate',
        ...translated,
      });
      return;
    }
  }

  const [tSummary, tScript, tPrompt, ...tTakeaways] = await Promise.all([
    translateWithMayura({ text: summary, sourceLang, targetLang }),
    translateWithMayura({ text: audioScript || summary, sourceLang, targetLang }),
    translateWithMayura({ text: feynmanPrompt, sourceLang, targetLang }),
    ...takeaways.map((item: string) => translateWithMayura({ text: item, sourceLang, targetLang })),
  ]);

  if (!tSummary) {
    res.json({ engine: 'offline-local', fallback: true });
    return;
  }

  res.json({
    engine: 'mayura-translate',
    summary: tSummary,
    audioScript: tScript || tSummary,
    feynmanPrompt: tPrompt || feynmanPrompt,
    takeaways: tTakeaways.map((val, idx) => val || takeaways[idx]),
  });
});

// Bulbul TTS: synthesize expressive Indian-language chapter audio
app.post('/api/tts', async (req: Request, res: Response) => {
  const text = asTrimmedString(req.body?.text, 2800);
  const language = asLanguage(req.body?.language);
  const pace = typeof req.body?.pace === 'number' ? req.body.pace : 1.0;

  if (!text) {
    res.status(400).json({ error: 'Audio script text is required.' });
    return;
  }

  const audio = await synthesizeWithBulbul({ text, language, pace });
  if (audio) {
    res.json({ engine: 'bulbul-v3', ...audio });
    return;
  }

  res.json({ engine: 'browser-tts', fallback: true });
});

// Saaras STT: transcribe recorded voice recap
app.post('/api/stt', async (req: Request, res: Response) => {
  const audioBase64 = typeof req.body?.audioBase64 === 'string' ? req.body.audioBase64 : '';
  const mimeType = asTrimmedString(req.body?.mimeType, 100) || 'audio/webm';
  const language = asLanguage(req.body?.language);

  if (!audioBase64 || audioBase64.length > 8_000_000) {
    res.status(400).json({ error: 'Audio clip is missing or too large.' });
    return;
  }

  const buffer = Buffer.from(audioBase64, 'base64');
  const result = await transcribeWithSaaras({ audioBuffer: buffer, mimeType, language });
  if (result) {
    res.json({ engine: 'saaras', ...result });
    return;
  }

  res.status(503).json({
    error: isSarvamConfigured()
      ? 'Saaras speech transcription failed. Please retry or type your recap.'
      : 'Sarvam API key not set — use live browser dictation or type your recap.',
    needsApiKey: !isSarvamConfigured(),
  });
});

// Sarvam Prism: calibrated probability rubric scoring for Feynman recaps
app.post('/api/dojo/score', async (req: Request, res: Response) => {
  const chapterTitle = asTrimmedString(req.body?.chapterTitle, 200);
  const transcript = asTrimmedString(req.body?.transcript, 4000);
  const rawConcepts = Array.isArray(req.body?.concepts) ? req.body.concepts : [];

  if (transcript.length < 8) {
    res.status(400).json({ error: 'Please share at least a short sentence before scoring.' });
    return;
  }

  const concepts: KeyConcept[] = rawConcepts.slice(0, 8).map((c: unknown, i: number) => {
    const obj = (c && typeof c === 'object' ? c : {}) as Record<string, unknown>;
    return {
      id: asTrimmedString(obj.id, 60) || `c-${i}`,
      term: asTrimmedString(obj.term, 100) || `Concept ${i + 1}`,
      explanation: asTrimmedString(obj.explanation, 400),
      keywords: Array.isArray(obj.keywords)
        ? obj.keywords.slice(0, 12).map((k) => asTrimmedString(k, 60)).filter(Boolean)
        : [],
    };
  });

  const prismResult = await scoreRecapWithSarvamPrism({
    chapterTitle: chapterTitle || 'Chapter Recap',
    concepts,
    transcript,
  });

  if (prismResult) {
    res.json(prismResult);
    return;
  }

  const offlineResult = evaluateRecapOffline(transcript, concepts);
  res.json(offlineResult);
});

// Dictate API (/v2/dictate): clean spoken recaps with filler removal + custom vocabulary
app.post('/api/dictate', async (req: Request, res: Response) => {
  const rawText = asTrimmedString(req.body?.rawText, 4000);
  const audioBase64 = typeof req.body?.audioBase64 === 'string' ? req.body.audioBase64 : '';
  const mimeType = asTrimmedString(req.body?.mimeType, 100) || 'audio/webm';
  const language = asLanguage(req.body?.language);
  const rawConcepts = Array.isArray(req.body?.concepts) ? req.body.concepts : [];
  const concepts: KeyConcept[] = rawConcepts.slice(0, 12).map((c: unknown, i: number) => {
    const obj = (c && typeof c === 'object' ? c : {}) as Record<string, unknown>;
    return {
      id: asTrimmedString(obj.id, 60) || `c-${i}`,
      term: asTrimmedString(obj.term, 100),
      explanation: asTrimmedString(obj.explanation, 300),
      keywords: [],
    };
  }).filter((c: KeyConcept) => c.term.length > 0);

  if (audioBase64 && audioBase64.length <= 8_000_000) {
    const buffer = Buffer.from(audioBase64, 'base64');
    const dictated = await transcribeWithDictate({
      audioBuffer: buffer,
      mimeType,
      language,
      vocabulary: concepts.map((c) => c.term),
    });
    if (dictated) {
      res.json(dictated);
      return;
    }
  }

  if (!rawText) {
    res.status(400).json({ error: 'Provide spoken audio or draft transcript text to clean.' });
    return;
  }

  res.json({
    engine: 'dictate-local-fallback',
    text: cleanDictationLocally(rawText, concepts),
  });
});

// Token Factory (/v2/chat/completions): open-weight model Socratic hint generator
app.post('/api/token-factory/hint', async (req: Request, res: Response) => {
  const model = asTrimmedString(req.body?.model, 60) || 'sarvam-105b';
  const chapterTitle = asTrimmedString(req.body?.chapterTitle, 180) || 'Chapter';
  const transcript = asTrimmedString(req.body?.transcript, 3000);
  const rawConcepts = Array.isArray(req.body?.concepts) ? req.body.concepts : [];
  const concepts: KeyConcept[] = rawConcepts.slice(0, 8).map((c: unknown, i: number) => {
    const obj = (c && typeof c === 'object' ? c : {}) as Record<string, unknown>;
    return {
      id: asTrimmedString(obj.id, 60) || `c-${i}`,
      term: asTrimmedString(obj.term, 100) || `Concept ${i + 1}`,
      explanation: asTrimmedString(obj.explanation, 400),
      keywords: Array.isArray(obj.keywords)
        ? obj.keywords.slice(0, 10).map((k) => asTrimmedString(k, 60)).filter(Boolean)
        : [],
    };
  });

  const live = await generateHintWithTokenFactory({ model, chapterTitle, concepts, transcript });
  if (live) {
    res.json(live);
    return;
  }

  const local = buildSocraticHintLocally(chapterTitle, concepts, transcript);
  res.json({ engine: 'offline-socratic', model, ...local });
});

// Content Studio (bulbul:v4-flash): generate multi-language narration/dubbing bundle + SRT
app.post('/api/content-studio/export', async (req: Request, res: Response) => {
  const chapterId = asTrimmedString(req.body?.chapterId, 120) || 'chapter';
  const bookTitle = asTrimmedString(req.body?.bookTitle, 160) || 'Book';
  const chapterTitle = asTrimmedString(req.body?.chapterTitle, 180) || 'Chapter';
  const scriptText = asTrimmedString(req.body?.scriptText, 4000);
  const sourceLanguage = asLanguage(req.body?.sourceLanguage);
  const rawTargets = Array.isArray(req.body?.targetLanguages) ? req.body.targetLanguages : [];
  const targetLanguages = rawTargets.slice(0, 10).map((l: unknown) => asLanguage(l));

  if (!scriptText) {
    res.status(400).json({ error: 'Audio brief script is required for Content Studio export.' });
    return;
  }

  const studio = await submitContentStudioJob({
    text: scriptText,
    language: sourceLanguage,
    targetLanguages: targetLanguages.length > 0 ? targetLanguages : ['hi-IN', 'ta-IN', 'bn-IN'],
    voiceId: asTrimmedString(req.body?.voiceId, 120) || undefined,
  });

  res.json({
    product: 'content-studio',
    model: 'bulbul:v4-flash',
    endpoint: studio.endpoint,
    chapterId,
    bookTitle,
    chapterTitle,
    sourceLanguage,
    targetLanguages: targetLanguages.length > 0 ? targetLanguages : ['hi-IN', 'ta-IN', 'bn-IN'],
    scriptText,
    srtPreview: buildSrtPreview(scriptText),
    jobId: studio.jobId,
    engine: studio.engine,
    exportedAt: new Date().toISOString(),
  });
});

// Voice Agents (Samvaad): 3-turn Socratic voice tutor blueprint + analytics link
app.post('/api/voice-agents/session', async (req: Request, res: Response) => {
  const chapterTitle = asTrimmedString(req.body?.chapterTitle, 180) || 'Chapter';
  const language = asLanguage(req.body?.language);
  const rawConcepts = Array.isArray(req.body?.concepts) ? req.body.concepts : [];
  const concepts: KeyConcept[] = rawConcepts.slice(0, 6).map((c: unknown, i: number) => {
    const obj = (c && typeof c === 'object' ? c : {}) as Record<string, unknown>;
    return {
      id: asTrimmedString(obj.id, 60) || `c-${i}`,
      term: asTrimmedString(obj.term, 100) || `Concept ${i + 1}`,
      explanation: asTrimmedString(obj.explanation, 400),
      keywords: [],
    };
  });

  const config = await fetchVoiceAgentConfig({ chapterTitle, language, concepts });
  res.json({
    product: 'voice-agents',
    ...config,
    turns: buildVoiceAgentTurns({ chapterTitle, keyConcepts: concepts }),
  });
});

// Indus Cowork: package reading retention action items into an agentic task manifest
app.post('/api/cowork/handoff', async (req: Request, res: Response) => {
  const bookTitle = asTrimmedString(req.body?.bookTitle, 160) || 'Book';
  const chapterTitle = asTrimmedString(req.body?.chapterTitle, 180) || 'Chapter';
  const readingMinutes = Math.min(180, Math.max(1, Number(req.body?.readingMinutes) || 5));
  const summary = asTrimmedString(req.body?.summary, 1500);
  const missedConcepts = (Array.isArray(req.body?.missedConcepts) ? req.body.missedConcepts : [])
    .slice(0, 8)
    .map((m: unknown) => asTrimmedString(m, 100))
    .filter(Boolean);

  const payload = buildCoworkStudyPlan({
    bookTitle,
    chapterTitle,
    readingMinutes,
    missedConcepts,
    summary,
  });

  const delivery = await dispatchCoworkWebhook(payload);
  res.json({ ...payload, ...delivery });
});

// Indus Cowork / Composio MCP tool manifest
app.get('/api/cowork/mcp.json', (req: Request, res: Response) => {
  const configuredAppUrl = (process.env.APP_URL || '').trim();
  const baseUrl = configuredAppUrl || `${req.protocol}://${req.get('host')}`;
  res.json(buildCoworkMcpManifest(baseUrl));
});

async function startServer() {
  const port = Number(process.env.PORT || 3000);
  const isProd = process.env.NODE_ENV === 'production';

  if (!isProd) {
    const { createServer: createViteServer } = await import('vite');
    const vite = await createViteServer({
      server: {
        middlewareMode: true,
        hmr: false,
        ws: false,
        watch: process.env.DISABLE_HMR === 'true' ? null : {},
      },
      appType: 'spa',
    });

    // Vite 8 injects /@vite/client even when hmr/ws are false in middlewareMode,
    // which otherwise opens a failing WebSocket against port 24678 behind proxies.
    app.get('/@vite/client', async (_req: Request, res: Response, next) => {
      try {
        const result = await vite.transformRequest('/@vite/client');
        if (!result) {
          next();
          return;
        }
        const patched = result.code
          .replace('async connect(handlers) {', 'async connect() { return;')
          .replace('await wsTransport.disconnect();', 'return;')
          .replace('wsTransport.send(data);', 'return;');
        res.type('application/javascript').send(patched);
      } catch {
        next();
      }
    });

    app.use(vite.middlewares);
  } else {
    const distDir = path.resolve(__dirname, 'dist');
    if (fs.existsSync(distDir)) {
      app.use(express.static(distDir));
      app.get('*', (_req, res) => {
        res.sendFile(path.join(distDir, 'index.html'));
      });
    }
  }

  app.listen(port, '0.0.0.0', () => {
    console.log(`Granth server listening on http://localhost:${port}`);
  });
}

startServer().catch((err) => {
  console.error('Failed to start Granth server:', err);
  process.exit(1);
});
