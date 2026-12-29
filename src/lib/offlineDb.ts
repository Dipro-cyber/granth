import type { Chapter, DojoAttempt, Flashcard, SyncQueueItem } from '../types';
import { SEED_CHAPTERS, buildSeedFlashcards } from '../data/seedLibrary';

const DB_NAME = 'granth_offline_db';
const DB_VERSION = 1;
const STORE_STATE = 'kv';
const STORE_AUDIO = 'audio';
const LS_FALLBACK_KEY = 'granth_offline_state_v1';

export interface PersistedState {
  chapters: Chapter[];
  flashcards: Flashcard[];
  attempts: DojoAttempt[];
  syncQueue: SyncQueueItem[];
  activityTimestamps: number[];
}

function getDefaultState(): PersistedState {
  const now = Date.now();
  return {
    chapters: SEED_CHAPTERS,
    flashcards: buildSeedFlashcards(now),
    attempts: [],
    syncQueue: [],
    activityTimestamps: [now - 24 * 60 * 60 * 1000, now],
  };
}

function openDatabase(): Promise<IDBDatabase> {
  return new Promise((resolve, reject) => {
    if (typeof indexedDB === 'undefined') {
      reject(new Error('IndexedDB unavailable'));
      return;
    }
    const request = indexedDB.open(DB_NAME, DB_VERSION);
    request.onupgradeneeded = () => {
      const db = request.result;
      if (!db.objectStoreNames.contains(STORE_STATE)) {
        db.createObjectStore(STORE_STATE);
      }
      if (!db.objectStoreNames.contains(STORE_AUDIO)) {
        db.createObjectStore(STORE_AUDIO);
      }
    };
    request.onsuccess = () => resolve(request.result);
    request.onerror = () => reject(request.error ?? new Error('Failed to open IndexedDB'));
  });
}

const STALE_TRANSLATION_BOILERPLATE_RE =
  /(?:store\.starfall\.com|teach\.starfall\.com|starfall\.com|find free worksheets|shop at\b|curricula and educational products)/i;

function sanitizePersistedState(state: PersistedState): PersistedState {
  const chapters = state.chapters.map((chapter) => {
    if (chapter.sourceKind === 'seed') return chapter;
    const entries = Object.entries(chapter.translations ?? {});
    const primaryAiEntry = entries.find(
      ([, tr]) =>
        tr &&
        tr.engine === 'sarvam-105b' &&
        !STALE_TRANSLATION_BOILERPLATE_RE.test(tr.audioScript) &&
        !STALE_TRANSLATION_BOILERPLATE_RE.test(tr.summary)
    );
    if (!primaryAiEntry) return chapter;
    const [primaryLang, primaryTr] = primaryAiEntry;
    if (!primaryTr) return chapter;

    const cleanedTranslations = { ...chapter.translations };
    const removedLangs = new Set<string>();

    for (const [lang, tr] of entries) {
      if (lang === primaryLang || !tr) continue;
      const isBoilerplate =
        STALE_TRANSLATION_BOILERPLATE_RE.test(tr.audioScript) ||
        STALE_TRANSLATION_BOILERPLATE_RE.test(tr.summary);
      const isExactDuplicate =
        tr.summary.trim() === primaryTr.summary.trim() &&
        tr.audioScript.trim() === primaryTr.audioScript.trim();
      const isStaleOffline = tr.engine === 'offline-local';

      if (isBoilerplate || isExactDuplicate || isStaleOffline) {
        delete cleanedTranslations[lang as keyof typeof cleanedTranslations];
        removedLangs.add(lang);
      }
    }

    if (removedLangs.size === 0) return chapter;
    return {
      ...chapter,
      translations: cleanedTranslations,
      offlineCachedAudioLangs: (chapter.offlineCachedAudioLangs ?? []).filter(
        (lang) => !removedLangs.has(lang)
      ),
    };
  });
  return { ...state, chapters };
}

export async function loadPersistedState(): Promise<PersistedState> {
  try {
    const db = await openDatabase();
    return await new Promise<PersistedState>((resolve, reject) => {
      const tx = db.transaction(STORE_STATE, 'readonly');
      const req = tx.objectStore(STORE_STATE).get('app_state');
      req.onsuccess = () => {
        if (req.result && Array.isArray(req.result.chapters)) {
          resolve(sanitizePersistedState(req.result as PersistedState));
        } else {
          const initial = getDefaultState();
          savePersistedState(initial).catch(() => {});
          resolve(initial);
        }
      };
      req.onerror = () => reject(req.error);
    });
  } catch {
    try {
      const raw = localStorage.getItem(LS_FALLBACK_KEY);
      if (raw) {
        const parsed = JSON.parse(raw) as PersistedState;
        if (Array.isArray(parsed.chapters)) return sanitizePersistedState(parsed);
      }
    } catch {
      // ignore storage errors
    }
    const initial = getDefaultState();
    try {
      localStorage.setItem(LS_FALLBACK_KEY, JSON.stringify(initial));
    } catch {
      // ignore
    }
    return initial;
  }
}

export async function savePersistedState(state: PersistedState): Promise<void> {
  try {
    localStorage.setItem(LS_FALLBACK_KEY, JSON.stringify(state));
  } catch {
    // ignore quota errors
  }
  try {
    const db = await openDatabase();
    await new Promise<void>((resolve, reject) => {
      const tx = db.transaction(STORE_STATE, 'readwrite');
      tx.objectStore(STORE_STATE).put(state, 'app_state');
      tx.oncomplete = () => resolve();
      tx.onerror = () => reject(tx.error);
    });
  } catch {
    // localStorage fallback already attempted
  }
}

export async function cacheAudioBlob(key: string, blob: Blob): Promise<void> {
  try {
    const db = await openDatabase();
    await new Promise<void>((resolve, reject) => {
      const tx = db.transaction(STORE_AUDIO, 'readwrite');
      tx.objectStore(STORE_AUDIO).put(blob, key);
      tx.oncomplete = () => resolve();
      tx.onerror = () => reject(tx.error);
    });
  } catch {
    // ignore if unavailable
  }
}

export async function getCachedAudioBlob(key: string): Promise<Blob | null> {
  try {
    const db = await openDatabase();
    return await new Promise<Blob | null>((resolve) => {
      const tx = db.transaction(STORE_AUDIO, 'readonly');
      const req = tx.objectStore(STORE_AUDIO).get(key);
      req.onsuccess = () => resolve((req.result as Blob) ?? null);
      req.onerror = () => resolve(null);
    });
  } catch {
    return null;
  }
}

export async function clearAllOfflineData(): Promise<PersistedState> {
  const fresh = getDefaultState();
  await savePersistedState(fresh);
  return fresh;
}
