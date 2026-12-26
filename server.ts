import 'dotenv/config';
import express, { type Request, type Response } from 'express';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { evaluateRecapOffline } from './src/lib/offlineRubric';
import {
  isSarvamConfigured,
  parseDocumentWithSarvamVision,
  scoreRecapWithSarvamPrism,
  summarizeWithSarvam105B,
  synthesizeWithBulbul,
  transcribeWithSaaras,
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
  const text = asTrimmedString(req.body?.text, 2000);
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
