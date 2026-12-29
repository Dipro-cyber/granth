import type { LanguageCode } from '../types';
import { SUPPORTED_LANGUAGES } from '../types';
import { cacheAudioBlob, getCachedAudioBlob } from './offlineDb';

export function hashScriptText(text: string): string {
  const normalized = text.replace(/\s+/g, ' ').trim();
  let hash = 2166136261;
  for (let i = 0; i < normalized.length; i += 1) {
    hash ^= normalized.charCodeAt(i);
    hash = Math.imul(hash, 16777619);
  }
  return (hash >>> 0).toString(16);
}

export function makeAudioCacheKey(
  chapterId: string,
  language: LanguageCode,
  text?: string
): string {
  if (!text) return `tts:${chapterId}:${language}`;
  return `tts:${chapterId}:${language}:${hashScriptText(text)}`;
}

export function base64ToBlob(base64: string, mimeType: string): Blob {
  const binary = atob(base64);
  const bytes = new Uint8Array(binary.length);
  for (let i = 0; i < binary.length; i += 1) {
    bytes[i] = binary.charCodeAt(i);
  }
  return new Blob([bytes], { type: mimeType });
}

export async function fetchAndCacheBulbulAudio(params: {
  chapterId: string;
  language: LanguageCode;
  text: string;
  pace?: number;
}): Promise<{ blob: Blob; engine: 'bulbul-v3' | 'cached' } | null> {
  const cacheKey = makeAudioCacheKey(params.chapterId, params.language, params.text);
  const cached = await getCachedAudioBlob(cacheKey);
  if (cached) {
    return { blob: cached, engine: 'cached' };
  }

  try {
    const res = await fetch('/api/tts', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        text: params.text,
        language: params.language,
        pace: params.pace ?? 1.0,
      }),
    });
    if (!res.ok) return null;
    const data = (await res.json()) as {
      engine?: string;
      audioBase64?: string;
      mimeType?: string;
      fallback?: boolean;
    };
    if (data.fallback || !data.audioBase64) return null;

    const blob = base64ToBlob(data.audioBase64, data.mimeType || 'audio/wav');
    await cacheAudioBlob(cacheKey, blob);
    return { blob, engine: 'bulbul-v3' };
  } catch {
    return null;
  }
}

export interface SentenceTiming {
  index: number;
  startFrac: number;
  endFrac: number;
  startChar: number;
}

/**
 * Estimates relative spoken duration per sentence using character weight + small
 * pause bias after each sentence so short and long lines stay synced with audio.
 */
export function computeSentenceTimings(sentences: string[]): SentenceTiming[] {
  if (sentences.length === 0) return [];
  const weights = sentences.map((s) => Math.max(8, s.replace(/\s+/g, ' ').trim().length + 6));
  const totalWeight = weights.reduce((acc, w) => acc + w, 0);

  let cursorWeight = 0;
  let cursorChar = 0;
  return sentences.map((s, index) => {
    const startFrac = cursorWeight / totalWeight;
    cursorWeight += weights[index];
    const endFrac = index === sentences.length - 1 ? 1 : cursorWeight / totalWeight;
    const startChar = cursorChar;
    cursorChar += s.length + 1;
    return { index, startFrac, endFrac, startChar };
  });
}

export function findSentenceAtFraction(timings: SentenceTiming[], fraction: number): number {
  if (timings.length === 0) return 0;
  const f = Math.max(0, Math.min(1, fraction));
  for (let i = timings.length - 1; i >= 0; i -= 1) {
    if (f >= timings[i].startFrac) return i;
  }
  return 0;
}

export function formatAudioTime(seconds: number): string {
  if (!Number.isFinite(seconds) || seconds < 0) return '0:00';
  const total = Math.floor(seconds);
  const mins = Math.floor(total / 60);
  const secs = total % 60;
  return `${mins}:${String(secs).padStart(2, '0')}`;
}

export function speakWithBrowserTTS(params: {
  text: string;
  language: LanguageCode;
  rate: number;
  onStart?: () => void;
  onEnd?: () => void;
  onBoundary?: (charIndex: number) => void;
}): boolean {
  if (typeof window === 'undefined' || !('speechSynthesis' in window)) {
    return false;
  }
  window.speechSynthesis.cancel();
  const utterance = new SpeechSynthesisUtterance(params.text);
  const langMeta = SUPPORTED_LANGUAGES.find((l) => l.code === params.language);
  utterance.lang = langMeta?.speechLang ?? 'en-IN';
  utterance.rate = params.rate;

  utterance.onstart = () => params.onStart?.();
  utterance.onboundary = (event) => {
    if (typeof event.charIndex === 'number') {
      params.onBoundary?.(event.charIndex);
    }
  };
  utterance.onend = () => params.onEnd?.();
  utterance.onerror = () => params.onEnd?.();

  window.speechSynthesis.speak(utterance);
  return true;
}

export function pauseBrowserTTS(): void {
  if (typeof window !== 'undefined' && 'speechSynthesis' in window) {
    window.speechSynthesis.pause();
  }
}

export function resumeBrowserTTS(): void {
  if (typeof window !== 'undefined' && 'speechSynthesis' in window) {
    window.speechSynthesis.resume();
  }
}

export function stopBrowserTTS(): void {
  if (typeof window !== 'undefined' && 'speechSynthesis' in window) {
    window.speechSynthesis.cancel();
  }
}
