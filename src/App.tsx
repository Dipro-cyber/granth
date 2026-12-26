import { useEffect, useMemo, useState } from 'react';
import { FlashcardsView } from './components/FlashcardsView';
import { HeroSection } from './components/HeroSection';
import { IngestView } from './components/IngestView';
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
  const [selectedChapterId, setSelectedChapterId] = useState<string>('');
  const [flashcardChapterFilter, setFlashcardChapterFilter] = useState<string | undefined>(undefined);
  const [notice, setNotice] = useState<string>('');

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
  const avgMastery = useMemo(() => {
    if (state.chapters.length === 0) return 0;
    const sum = state.chapters.reduce((acc, c) => acc + c.bestMastery, 0);
    return Math.round(sum / state.chapters.length);
  }, [state.chapters]);

  const handleOpenChapter = (chapterId: string) => {
    setSelectedChapterId(chapterId);
    setActiveView('reader');
    window.scrollTo({ top: 0, behavior: 'smooth' });
  };

  const handleOpenFlashcards = (chapterId?: string) => {
    setFlashcardChapterFilter(chapterId);
    setActiveView('flashcards');
    window.scrollTo({ top: 0, behavior: 'smooth' });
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
      <div className="flex min-h-screen items-center justify-center bg-canvas text-ink">
        <p className="font-pixel text-sm">Loading Granth…</p>
      </div>
    );
  }

  return (
    <div className="flex min-h-screen flex-col bg-canvas text-ink">
      <TopBar
        activeView={activeView}
        dueCount={dueCount}
        onNavigate={(view) => {
          if (view === 'flashcards') setFlashcardChapterFilter(undefined);
          setActiveView(view);
          window.scrollTo({ top: 0, behavior: 'smooth' });
        }}
      />

      <main className="flex-1">
        {activeView === 'library' && (
          <>
            <HeroSection
              streakDays={streakDays}
              chaptersCount={state.chapters.length}
              dueCardsCount={dueCount}
              avgMastery={avgMastery}
              onStartDojo={() => {
                if (activeChapter) handleOpenChapter(activeChapter.id);
              }}
              onAddChapter={() => setActiveView('ingest')}
            />
            <LibraryView
              chapters={state.chapters}
              flashcards={state.flashcards}
              pendingSyncCount={state.syncQueue.length}
              isOnline={isOnline}
              onOpenChapter={handleOpenChapter}
              onOpenFlashcards={handleOpenFlashcards}
              onGoIngest={() => setActiveView('ingest')}
              onExportBackup={handleExportBackup}
              onImportBackup={handleImportBackup}
            />
          </>
        )}

        {activeView === 'ingest' && (
          <IngestView
            isOnline={isOnline}
            onChapterCreated={handleChapterCreated}
            onBack={() => setActiveView('library')}
          />
        )}

        {activeView === 'reader' && activeChapter && (
          <ReaderDojoView
            chapter={activeChapter}
            attempts={state.attempts.filter((a) => a.chapterId === activeChapter.id)}
            isOnline={isOnline}
            onBack={() => setActiveView('library')}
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
            onRateCard={handleRateCard}
            onBackLibrary={() => setActiveView('library')}
          />
        )}
      </main>

      <footer className="mt-12 border-t-2 border-ink bg-indigo-deep text-[#D7DAF2]">
        <div className="mx-auto flex max-w-6xl flex-col items-start justify-between gap-4 px-4 py-8 text-xs sm:flex-row sm:items-center sm:px-6">
          <div>
            <span className="text-base font-bold text-[#FBFAFA]">Granth</span>
            <p className="mt-1 text-[#B6BBE0]">
              Resolution 01: Read More Books · Built for the Sarvam Year-End Hackathon
            </p>
          </div>
          <p className="text-[#B6BBE0]">
            Offline-first PWA · All data stored privately on your device
          </p>
        </div>
      </footer>

      {notice && (
        <div
          role="status"
          aria-live="polite"
          className="fixed bottom-5 left-5 z-50 max-w-sm rounded-[6px] border-2 border-ink bg-saffron px-4 py-2.5 text-xs font-bold text-ink shadow-[3px_3px_0px_#131313]"
        >
          {notice}
        </div>
      )}
    </div>
  );
}
