import { useEffect, useMemo, useState } from 'react';
import { FlashcardsView } from './components/FlashcardsView';
import { InteractiveStudioHero } from './components/InteractiveStudioHero';
import { IngestView } from './components/IngestView';
import { KineticPixelGlyphs } from './components/KineticPixelGlyphs';
import { ScrollProgressBar } from './components/KineticPrimitives';
import { LibraryView } from './components/LibraryView';
import { ReaderDojoView } from './components/ReaderDojoView';
import { TopBar } from './components/TopBar';
import { useOnlineStatus } from './hooks/useOnlineStatus';
import {
  loadPersistedState,
  savePersistedState,
  type PersistedState,
} from './lib/offlineDb';
import {
  computeStudyStreak,
  createInitialFlashcard,
  getDueCards,
  reviewCard,
} from './lib/sm2';
import type {
  ActiveView,
  Chapter,
  ChapterTranslation,
  DojoAttempt,
  Flashcard,
  LanguageCode,
  ReviewRating,
  SyncQueueItem,
} from './types';

export default function App() {
  const isOnline = useOnlineStatus();
  const [hydrated, setHydrated] = useState(false);
  const [state, setState] = useState<PersistedState>({
    chapters: [],
    flashcards: [],
    attempts: [],
    syncQueue: [],
    activityTimestamps: [],
  });
  const [activeView, setActiveView] = useState<ActiveView>('library');
  const [wipeTick, setWipeTick] = useState(0);
  const [selectedChapterId, setSelectedChapterId] = useState<string>('');
  const [flashcardChapterFilter, setFlashcardChapterFilter] = useState<string | undefined>(undefined);
  const [notice, setNotice] = useState<string>('');
  const [motionEnabled, setMotionEnabled] = useState<boolean>(() => {
    try {
      const saved = window.localStorage.getItem('granth_motion_enabled');
      if (saved === '0') return false;
      if (saved === '1') return true;
      return !window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    } catch {
      return true;
    }
  });

  const handleToggleMotion = () => {
    setMotionEnabled((prev) => {
      const next = !prev;
      try {
        window.localStorage.setItem('granth_motion_enabled', next ? '1' : '0');
      } catch {
        // ignore storage restrictions
      }
      return next;
    });
  };

  const showNotice = (msg: string) => {
    setNotice(msg);
    window.setTimeout(() => {
      setNotice((prev) => (prev === msg ? '' : prev));
    }, 3600);
  };

  useEffect(() => {
    void (async () => {
      const loaded = await loadPersistedState();
      setState(loaded);
      setSelectedChapterId(loaded.chapters[0]?.id ?? '');
      setHydrated(true);

      const params = new URLSearchParams(window.location.search);
      if (params.get('autostart') === '1') {
        setActiveView('reader');
      }
    })();
  }, []);

  useEffect(() => {
    if (!hydrated) return;
    void savePersistedState(state);
  }, [state, hydrated]);

  // Flush offline-queued Feynman recaps to Sarvam Prism when back online
  useEffect(() => {
    if (!hydrated || !isOnline || state.syncQueue.length === 0) return;

    let cancelled = false;
    void (async () => {
      const remainingQueue: SyncQueueItem[] = [];
      let upgradedCount = 0;

      for (const item of state.syncQueue) {
        if (item.kind !== 'rescore-dojo') continue;
        const attempt = state.attempts.find((a) => a.id === item.payloadId);
        const chapter = attempt ? state.chapters.find((c) => c.id === attempt.chapterId) : undefined;
        if (!attempt || !chapter) continue;

        try {
          const res = await fetch('/api/dojo/score', {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({
              chapterTitle: chapter.chapterTitle,
              transcript: attempt.transcript,
              concepts: chapter.keyConcepts,
            }),
          });
          if (res.ok) {
            const scored = (await res.json()) as DojoAttempt['result'];
            if (scored.scoringEngine === 'sarvam-prism' && !cancelled) {
              upgradedCount += 1;
              setState((prev) => ({
                ...prev,
                attempts: prev.attempts.map((a) =>
                  a.id === attempt.id ? { ...a, result: scored, needsPrismSync: false } : a
                ),
                chapters: prev.chapters.map((c) =>
                  c.id === chapter.id
                    ? { ...c, bestMastery: Math.max(c.bestMastery, scored.overallScore) }
                    : c
                ),
              }));
              continue;
            }
          }
          remainingQueue.push(item);
        } catch {
          remainingQueue.push(item);
        }
      }

      if (!cancelled && remainingQueue.length !== state.syncQueue.length) {
        setState((prev) => ({ ...prev, syncQueue: remainingQueue }));
        if (upgradedCount > 0) {
          showNotice(`Synced ${upgradedCount} queued recap${upgradedCount === 1 ? '' : 's'} with Sarvam Prism.`);
        }
      }
    })();

    return () => {
      cancelled = true;
    };
  }, [hydrated, isOnline, state.syncQueue.length]);

  const activeChapter = useMemo(
    () => state.chapters.find((c) => c.id === selectedChapterId) ?? state.chapters[0],
    [state.chapters, selectedChapterId]
  );

  const dueCount = useMemo(() => getDueCards(state.flashcards).length, [state.flashcards]);
  const streakDays = useMemo(
    () => computeStudyStreak(state.activityTimestamps),
    [state.activityTimestamps]
  );

  const navigateWithWipe = (view: ActiveView) => {
    setActiveView(view);
    if (motionEnabled) setWipeTick((t) => t + 1);
    window.scrollTo({ top: 0, behavior: motionEnabled ? 'smooth' : 'auto' });
  };

  const handleOpenChapter = (chapterId: string) => {
    setSelectedChapterId(chapterId);
    navigateWithWipe('reader');
  };

  const handleOpenFlashcards = (chapterId?: string) => {
    setFlashcardChapterFilter(chapterId);
    navigateWithWipe('flashcards');
  };

  const handleChapterCreated = (chapter: Chapter, cards: Flashcard[], engineLabel: string) => {
    const now = Date.now();
    setState((prev) => ({
      ...prev,
      chapters: [chapter, ...prev.chapters],
      flashcards: [...cards, ...prev.flashcards],
      activityTimestamps: [...prev.activityTimestamps, now],
    }));
    setSelectedChapterId(chapter.id);
    setActiveView('reader');
    showNotice(`Created "${chapter.chapterTitle}" with ${cards.length} flashcards via ${engineLabel}.`);
  };

  const handleSaveTranslation = (
    chapterId: string,
    lang: LanguageCode,
    translation: ChapterTranslation
  ) => {
    setState((prev) => ({
      ...prev,
      chapters: prev.chapters.map((c) =>
        c.id === chapterId
          ? { ...c, translations: { ...c.translations, [lang]: translation } }
          : c
      ),
    }));
  };

  const handleMarkAudioCached = (chapterId: string, lang: LanguageCode) => {
    setState((prev) => ({
      ...prev,
      chapters: prev.chapters.map((c) =>
        c.id === chapterId && !c.offlineCachedAudioLangs.includes(lang)
          ? { ...c, offlineCachedAudioLangs: [...c.offlineCachedAudioLangs, lang] }
          : c
      ),
    }));
  };

  const handleSaveAttempt = (attempt: DojoAttempt) => {
    const now = Date.now();
    setState((prev) => ({
      ...prev,
      attempts: [attempt, ...prev.attempts],
      chapters: prev.chapters.map((c) =>
        c.id === attempt.chapterId
          ? {
              ...c,
              bestMastery: Math.max(c.bestMastery, attempt.result.overallScore),
              lastPracticedAt: now,
            }
          : c
      ),
      syncQueue: attempt.needsPrismSync
        ? [
            ...prev.syncQueue,
            {
              id: `sync-${now}`,
              kind: 'rescore-dojo',
              payloadId: attempt.id,
              createdAt: now,
            },
          ]
        : prev.syncQueue,
      activityTimestamps: [...prev.activityTimestamps, now],
    }));
    showNotice(
      attempt.needsPrismSync
        ? `Scored offline (${attempt.result.overallScore}%) — queued for Sarvam Prism sync.`
        : `Scored ${attempt.result.overallScore}% via Sarvam Prism.`
    );
  };

  const handleAddMissedConceptsToCards = (chapter: Chapter, terms: string[]) => {
    const now = Date.now();
    const newCards = terms
      .map((term, idx) => {
        const concept = chapter.keyConcepts.find((c) => c.term === term);
        if (!concept) return null;
        return createInitialFlashcard({
          id: `fc-miss-${chapter.id}-${now}-${idx}`,
          chapterId: chapter.id,
          front: `Explain "${concept.term}" from ${chapter.bookTitle} in plain words.`,
          back: concept.explanation,
          conceptTerm: concept.term,
          now,
        });
      })
      .filter((x): x is Flashcard => x !== null);

    if (newCards.length > 0) {
      setState((prev) => ({
        ...prev,
        flashcards: [...newCards, ...prev.flashcards],
      }));
      showNotice(`Added ${newCards.length} missed concept card${newCards.length === 1 ? '' : 's'} to your deck.`);
    }
  };

  const handleRateCard = (cardId: string, rating: ReviewRating) => {
    const now = Date.now();
    setState((prev) => ({
      ...prev,
      flashcards: prev.flashcards.map((card) =>
        card.id === cardId ? reviewCard(card, rating, now) : card
      ),
      activityTimestamps: [...prev.activityTimestamps, now],
    }));
  };

  const handleExportBackup = () => {
    const blob = new Blob([JSON.stringify(state, null, 2)], { type: 'application/json' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `granth-backup-${new Date().toISOString().slice(0, 10)}.json`;
    a.click();
    URL.revokeObjectURL(url);
    showNotice('Exported local Granth library backup.');
  };

  const handleImportBackup = (jsonText: string) => {
    try {
      const parsed = JSON.parse(jsonText) as PersistedState;
      if (!Array.isArray(parsed.chapters) || !Array.isArray(parsed.flashcards)) {
        showNotice('Invalid backup file format.');
        return;
      }
      setState({
        chapters: parsed.chapters,
        flashcards: parsed.flashcards,
        attempts: Array.isArray(parsed.attempts) ? parsed.attempts : [],
        syncQueue: Array.isArray(parsed.syncQueue) ? parsed.syncQueue : [],
        activityTimestamps: Array.isArray(parsed.activityTimestamps) ? parsed.activityTimestamps : [],
      });
      setSelectedChapterId(parsed.chapters[0]?.id ?? '');
      showNotice(`Restored ${parsed.chapters.length} chapters from backup.`);
    } catch {
      showNotice('Could not read backup JSON file.');
    }
  };

  if (!hydrated) {
    return (
      <div className="flex min-h-screen items-center justify-center bg-poster text-ink">
        <p className="font-pixel text-lg font-bold">LOADING GRANTH/01…</p>
      </div>
    );
  }

  return (
    <div
      data-motion={motionEnabled ? 'on' : 'off'}
      className="flex min-h-screen flex-col bg-bone text-ink"
    >
      <TopBar
        activeView={activeView}
        dueCount={dueCount}
        motionEnabled={motionEnabled}
        onToggleMotion={handleToggleMotion}
        onNavigate={(view) => {
          if (view === 'flashcards') setFlashcardChapterFilter(undefined);
          navigateWithWipe(view);
        }}
      />
      <ScrollProgressBar motionEnabled={motionEnabled} />

      {/* Snappy horizontal shutter wipe on view switch */}
      {motionEnabled && wipeTick > 0 && (
        <div
          key={wipeTick}
          aria-hidden="true"
          className="kinetic-wipe pointer-events-none fixed inset-0 z-50 bg-ink"
        />
      )}

      <main className="flex-1">
        {activeView === 'library' && (
          <>
            <InteractiveStudioHero
              chapters={state.chapters}
              flashcards={state.flashcards}
              streakDays={streakDays}
              dueCardsCount={dueCount}
              motionEnabled={motionEnabled}
              onToggleMotion={handleToggleMotion}
              onOpenDojo={handleOpenChapter}
              onGoIngest={() => navigateWithWipe('ingest')}
            />
            <LibraryView
              chapters={state.chapters}
              flashcards={state.flashcards}
              pendingSyncCount={state.syncQueue.length}
              isOnline={isOnline}
              motionEnabled={motionEnabled}
              onOpenChapter={handleOpenChapter}
              onOpenFlashcards={handleOpenFlashcards}
              onGoIngest={() => navigateWithWipe('ingest')}
              onExportBackup={handleExportBackup}
              onImportBackup={handleImportBackup}
            />
          </>
        )}

        {activeView === 'ingest' && (
          <IngestView
            isOnline={isOnline}
            motionEnabled={motionEnabled}
            onChapterCreated={handleChapterCreated}
            onBack={() => navigateWithWipe('library')}
          />
        )}

        {activeView === 'reader' && activeChapter && (
          <ReaderDojoView
            chapter={activeChapter}
            attempts={state.attempts.filter((a) => a.chapterId === activeChapter.id)}
            isOnline={isOnline}
            motionEnabled={motionEnabled}
            onBack={() => navigateWithWipe('library')}
            onSaveTranslation={handleSaveTranslation}
            onMarkAudioCached={handleMarkAudioCached}
            onSaveAttempt={handleSaveAttempt}
            onAddMissedConceptsToCards={handleAddMissedConceptsToCards}
          />
        )}

        {activeView === 'flashcards' && (
          <FlashcardsView
            chapters={state.chapters}
            flashcards={state.flashcards}
            initialChapterId={flashcardChapterFilter}
            motionEnabled={motionEnabled}
            onRateCard={handleRateCard}
            onBackLibrary={() => navigateWithWipe('library')}
          />
        )}
      </main>

      <footer className="mt-auto border-t border-ink bg-ink text-poster">
        <div className="mx-auto max-w-[1440px] px-4 pt-8 pb-6 sm:px-6">
          <div className="flex flex-wrap items-center justify-between gap-3 font-mono text-[11px] uppercase tracking-wider text-bone/75">
            <span>(Resolution 01 · Read More Books)</span>
            <button
              type="button"
              onClick={() => window.scrollTo({ top: 0, behavior: motionEnabled ? 'smooth' : 'auto' })}
              className="border border-poster/40 px-3 py-1 text-poster hover:bg-poster hover:text-ink transition-colors cursor-pointer"
            >
              (Back to top ↑)
            </button>
          </div>

          <div className="my-4">
            <KineticPixelGlyphs
              text="GRANTH"
              fillColor="#FFD29D"
              motionEnabled={motionEnabled}
              caption="Interactive footer wordmark"
            />
          </div>

          <div className="flex flex-col items-start justify-between gap-2 border-t border-poster/25 pt-4 font-mono text-xs sm:flex-row sm:items-center">
            <p className="text-bone/80">
              11/11 Sarvam AI · 10 Indian Languages + Hinglish & English
            </p>
            <p className="text-bone/65 uppercase">
              Offline-first PWA · Private IndexedDB storage
            </p>
          </div>
        </div>
      </footer>

      {notice && (
        <div
          role="status"
          aria-live="polite"
          className="fixed bottom-5 left-5 z-50 max-w-sm border border-poster bg-ink px-4 py-2.5 font-mono text-xs font-semibold text-poster"
        >
          {notice}
        </div>
      )}
    </div>
  );
}
