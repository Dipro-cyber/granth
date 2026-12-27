import type { Chapter, KeyConcept, LanguageCode } from '../types';

export type TokenFactoryModel = 'sarvam-105b' | 'deepseek' | 'gemma-3-27b-it';

export interface VoiceTutorTurn {
  step: number;
  prompt: string;
  targetConcept: string;
  hint: string;
}

export interface ContentStudioBundle {
  product: 'content-studio';
  model: 'bulbul:v4-flash';
  chapterId: string;
  bookTitle: string;
  chapterTitle: string;
  sourceLanguage: LanguageCode;
  targetLanguages: LanguageCode[];
  scriptText: string;
  srtPreview: string;
  exportedAt: string;
}

export interface CoworkTaskPayload {
  product: 'indus-cowork';
  workflow: 'daily-reading-retention';
  bookTitle: string;
  chapterTitle: string;
  readingMinutes: number;
  connectors: string[];
  actionItems: Array<{ title: string; dueOffsetDays: number; priority: 'high' | 'normal' }>;
  summaryNote: string;
  createdAt: string;
}

const FILLER_REGEX = /\b(um+|uh+|er+|ah+|hmm+|you know|i mean|sort of|kind of|basically|actually|literally)\b[,.\s]*/gi;

/**
 * Deterministic cleanup mirroring Sarvam Dictate (/v2/dictate) filler removal,
 * punctuation polish, and custom chapter vocabulary casing when offline.
 */
export function cleanDictationLocally(rawText: string, concepts: KeyConcept[] = []): string {
  let cleaned = rawText
    .replace(FILLER_REGEX, ' ')
    .replace(/\s+/g, ' ')
    .replace(/\s+([,.;!?])/g, '$1')
    .trim();

  if (!cleaned) return '';

  // Restore exact capitalization for chapter vocabulary terms
  for (const concept of concepts) {
    const escaped = concept.term.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
    if (escaped.length >= 3) {
      cleaned = cleaned.replace(new RegExp(`\\b${escaped}\\b`, 'gi'), concept.term);
    }
  }

  // Capitalize first letter and ensure trailing punctuation
  cleaned = cleaned.charAt(0).toUpperCase() + cleaned.slice(1);
  if (!/[.!?।]$/.test(cleaned)) {
    cleaned = `${cleaned}.`;
  }
  return cleaned;
}

/**
 * Generates a concise Socratic hint locally when Token Factory (/v2) is offline.
 */
export function buildSocraticHintLocally(
  chapterTitle: string,
  concepts: KeyConcept[],
  currentTranscript: string
): { hint: string; focusConcept: string } {
  const lower = currentTranscript.toLowerCase();
  const nextMissed = concepts.find((c) => {
    const kws = [c.term, ...c.keywords].map((k) => k.toLowerCase()).filter(Boolean);
    return !kws.some((kw) => lower.includes(kw));
  });

  if (nextMissed) {
    const firstWord = nextMissed.explanation.split(/\s+/).slice(0, 7).join(' ');
    return {
      focusConcept: nextMissed.term,
      hint: `Connect "${nextMissed.term}" to your explanation — think about how ${firstWord.toLowerCase()}…`,
    };
  }

  return {
    focusConcept: chapterTitle,
    hint: 'You already hit every anchor concept! Add one concrete example from your own week to push Feynman clarity even higher.',
  };
}

/**
 * Builds a structured 3-turn Samvaad Voice Agents Socratic recall script.
 */
export function buildVoiceAgentTurns(chapter: Pick<Chapter, 'chapterTitle' | 'keyConcepts'>): VoiceTutorTurn[] {
  const concepts = chapter.keyConcepts.slice(0, 3);
  if (concepts.length === 0) {
    return [
      {
        step: 1,
        targetConcept: chapter.chapterTitle,
        prompt: `In one sentence, what is the single biggest idea from "${chapter.chapterTitle}"?`,
        hint: 'Focus on the cause-and-effect takeaway.',
      },
    ];
  }

  return concepts.map((c, idx) => ({
    step: idx + 1,
    targetConcept: c.term,
    prompt:
      idx === 0
        ? `Let's start with "${c.term}". How would you explain it to a friend in plain words?`
        : idx === 1
        ? `Great! Now give me a real-life example of "${c.term}" from your daily routine.`
        : `Final turn: why does "${c.term}" matter alongside ${concepts[0]!.term}?`,
    hint: c.explanation,
  }));
}

/**
 * Generates SRT subtitles from a narration script for Content Studio dubbing workflows.
 */
export function buildSrtPreview(scriptText: string, secondsPerCue = 5): string {
  const sentences = scriptText
    .split(/(?<=[.!?।])\s+/)
    .map((s) => s.trim())
    .filter(Boolean);

  const fmt = (sec: number) => {
    const h = String(Math.floor(sec / 3600)).padStart(2, '0');
    const m = String(Math.floor((sec % 3600) / 60)).padStart(2, '0');
    const s = String(sec % 60).padStart(2, '0');
    return `${h}:${m}:${s},000`;
  };

  return sentences
    .map((line, i) => {
      const start = i * secondsPerCue;
      const end = start + secondsPerCue;
      return `${i + 1}\n${fmt(start)} --> ${fmt(end)}\n${line}`;
    })
    .join('\n\n');
}

/**
 * Builds an Indus Cowork agentic reading study-plan payload ready for connectors
 * (Calendar, Notes, Gmail digest).
 */
export function buildCoworkStudyPlan(params: {
  bookTitle: string;
  chapterTitle: string;
  readingMinutes: number;
  missedConcepts: string[];
  summary: string;
}): CoworkTaskPayload {
  const focusList =
    params.missedConcepts.length > 0 ? params.missedConcepts : [params.chapterTitle];

  return {
    product: 'indus-cowork',
    workflow: 'daily-reading-retention',
    bookTitle: params.bookTitle,
    chapterTitle: params.chapterTitle,
    readingMinutes: params.readingMinutes,
    connectors: ['calendar', 'notes', 'gmail-digest'],
    actionItems: [
      {
        title: `Review ${params.bookTitle}: ${focusList.join(', ')}`,
        dueOffsetDays: 1,
        priority: 'high',
      },
      {
        title: `Complete 60s Feynman voice recap for "${params.chapterTitle}"`,
        dueOffsetDays: 3,
        priority: 'normal',
      },
      {
        title: `Weekly SM-2 spaced repetition check (${params.readingMinutes} min)`,
        dueOffsetDays: 7,
        priority: 'normal',
      },
    ],
    summaryNote: params.summary,
    createdAt: new Date().toISOString(),
  };
}

/**
 * Generates an MCP / Composio-compatible tool manifest so Indus Cowork agents
 * can query Granth's reading queue and retention tasks.
 */
export function buildCoworkMcpManifest(baseUrl: string) {
  const safeBase = baseUrl.replace(/\/+$/, '');
  return {
    schema_version: '1.0',
    name: 'granth-reading-cowork',
    platform: 'indus-cowork',
    connector_provider: 'composio',
    description:
      'Connects Granth vernacular book retention workflows to Indus Cowork agents (Calendar, Notes, Gmail digest).',
    endpoints: {
      handoff: `${safeBase}/api/cowork/handoff`,
      summarize: `${safeBase}/api/chapter/summarize`,
      voice_tutor: `${safeBase}/api/voice-agents/session`,
    },
    tools: [
      {
        name: 'export_reading_retention_plan',
        description: 'Packages missed book concepts and SM-2 intervals into Cowork action items.',
        method: 'POST',
        path: '/api/cowork/handoff',
      },
      {
        name: 'create_chapter_study_pack',
        description: 'Generates vernacular summaries, concepts, and flashcards using Sarvam 105B.',
        method: 'POST',
        path: '/api/chapter/summarize',
      },
      {
        name: 'start_samvaad_voice_tutor',
        description: 'Creates a 3-turn Socratic voice drill for active recall.',
        method: 'POST',
        path: '/api/voice-agents/session',
      },
    ],
  };
}

