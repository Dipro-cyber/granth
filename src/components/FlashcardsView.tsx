import { CheckCircle2, RotateCw, Volume2 } from 'lucide-react';
import { useCallback, useEffect, useMemo, useState } from 'react';
import { speakWithBrowserTTS, stopBrowserTTS } from '../lib/audioService';
import { getDueCards, previewIntervals } from '../lib/sm2';
import type { Chapter, Flashcard, ReviewRating } from '../types';
import { KineticPixelGlyphs } from './KineticPixelGlyphs';
import { KineticMarquee } from './KineticPrimitives';

interface FlashcardsViewProps {
  chapters: Chapter[];
  flashcards: Flashcard[];
  initialChapterId?: string;
  motionEnabled?: boolean;
  onRateCard: (cardId: string, rating: ReviewRating) => void;
  onBackLibrary: () => void;
}

export function FlashcardsView({
  chapters,
  flashcards,
  initialChapterId,
  motionEnabled = true,
  onRateCard,
  onBackLibrary,
}: FlashcardsViewProps) {
  const [filterChapterId, setFilterChapterId] = useState<string>(initialChapterId || 'all');
  const [isFlipped, setIsFlipped] = useState(false);
  const [reviewedInSession, setReviewedInSession] = useState(0);

  const dueCards = useMemo(
    () => getDueCards(flashcards, filterChapterId === 'all' ? undefined : filterChapterId),
    [flashcards, filterChapterId]
  );

  const totalSessionCards = reviewedInSession + dueCards.length;
  const sessionProgressPct =
    totalSessionCards > 0 ? Math.round((reviewedInSession / totalSessionCards) * 100) : 100;

  const currentCard = dueCards[0];
  const currentChapter = currentCard
    ? chapters.find((c) => c.id === currentCard.chapterId)
    : undefined;
  const intervals = currentCard ? previewIntervals(currentCard) : null;

  const handleRate = useCallback(
    (rating: ReviewRating) => {
      if (!currentCard) return;
      stopBrowserTTS();
      setIsFlipped(false);
      setReviewedInSession((c) => c + 1);
      onRateCard(currentCard.id, rating);
    },
    [currentCard, onRateCard]
  );

  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (!currentCard) return;
      const tag = (e.target as HTMLElement | null)?.tagName;
      if (tag === 'INPUT' || tag === 'TEXTAREA' || tag === 'SELECT') return;

      if (e.code === 'Space') {
        e.preventDefault();
        setIsFlipped((f) => !f);
      } else if (isFlipped && ['1', '2', '3', '4'].includes(e.key)) {
        handleRate(Number(e.key) as ReviewRating);
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [currentCard, isFlipped, handleRate]);

  return (
    <div className="kinetic-enter">
      <div className="border-b border-ink bg-poster">
        <div className="mx-auto flex max-w-4xl flex-col gap-4 px-4 py-7 sm:flex-row sm:items-end sm:justify-between sm:px-6">
          <div>
            <p className="font-mono text-[11px] font-semibold uppercase tracking-wider text-ink-muted">
              (SM-2 Spaced Repetition · Offline Ready)
            </p>
            <h1 className="mt-1 font-display text-3xl sm:text-5xl font-bold tracking-tight text-ink">
              Active Recall Deck
            </h1>
            <p className="mt-1.5 font-mono text-xs text-ink">
              [SPACE] flip · [1–4] rate & reschedule
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-4 shrink-0">
            <div className="hidden w-24 sm:block">
              <KineticPixelGlyphs
                text={String(dueCards.length).padStart(2, '0')}
                motionEnabled={motionEnabled}
                compact
                caption="Cards due"
              />
            </div>
            <div className="flex items-center gap-2">
              <label htmlFor="deck-filter" className="font-mono text-xs font-bold uppercase text-ink">
                Book
              </label>
              <select
                id="deck-filter"
                value={filterChapterId}
                onChange={(e) => {
                  setFilterChapterId(e.target.value);
                  setIsFlipped(false);
                  setReviewedInSession(0);
                }}
                className="border border-ink bg-surface px-3 py-1.5 font-mono text-xs font-semibold text-ink"
              >
                <option value="all">All due ({getDueCards(flashcards).length})</option>
                {chapters.map((ch) => (
                  <option key={ch.id} value={ch.id}>
                    {ch.bookTitle} ({getDueCards(flashcards, ch.id).length})
                  </option>
                ))}
              </select>
            </div>
          </div>
        </div>
      </div>

      <KineticMarquee
        direction="right"
        variant="ink"
        items={['SM-2 SPACED REPETITION', 'SPACE TO FLIP', '1 AGAIN', '2 HARD', '3 GOOD', '4 EASY', 'OFFLINE READY']}
      />

      <div className="mx-auto max-w-4xl px-4 py-10 sm:px-6">
        {totalSessionCards > 0 && (
          <div className="mb-6 flex items-center gap-3">
            <div className="h-3 flex-1 border border-ink bg-surface">
              <div
                className="h-full bg-sage transition-all duration-300"
                style={{ width: `${Math.max(dueCards.length > 0 ? 4 : 100, sessionProgressPct)}%` }}
              />
            </div>
            <span className="font-mono text-xs font-semibold text-ink tabular-nums whitespace-nowrap">
              {reviewedInSession} done / {dueCards.length} left
            </span>
          </div>
        )}

        {!currentCard ? (
          <div className="border border-ink bg-surface p-12 text-center">
            <CheckCircle2 className="mx-auto h-12 w-12 text-sage" aria-hidden="true" />
            <h2 className="mt-4 font-display text-2xl font-bold text-ink">All caught up</h2>
            <p className="mx-auto mt-2 max-w-md text-sm text-ink-muted">
              Every card in this deck is scheduled safely ahead. Run a Feynman recap or import
              another chapter to keep compounding.
            </p>
            <button
              type="button"
              onClick={onBackLibrary}
              className="poster-btn-ink mt-6 px-6 py-2.5 font-mono text-xs uppercase cursor-pointer"
            >
              Back to Studio
            </button>
          </div>
        ) : (
          <div>
            <div className="mb-3 flex items-center justify-between font-mono text-xs uppercase text-ink-muted">
              <span className="truncate pr-3">
                {currentChapter?.bookTitle} · {currentCard.conceptTerm}
              </span>
              <span className="tabular-nums shrink-0">{dueCards.length} due</span>
            </div>

            {/* Flat offset brutalist stack behind 3D flip card */}
            <div className="relative pt-1 pb-5 pr-2">
              {dueCards.length > 2 && (
                <div
                  aria-hidden="true"
                  className="pointer-events-none absolute inset-0 translate-x-3 translate-y-3 border border-ink bg-poster"
                />
              )}
              {dueCards.length > 1 && (
                <div
                  aria-hidden="true"
                  className="pointer-events-none absolute inset-0 translate-x-1.5 translate-y-1.5 border border-ink bg-stone-soft"
                />
              )}

              <div
                key={currentCard.id}
                className={`perspective-1200 relative z-10 ${motionEnabled ? 'card-deal-in' : ''}`}
              >
                <div
                  className={`transform-style-3d relative min-h-[300px] w-full ${
                    isFlipped ? 'rotate-y-180' : ''
                  }`}
                >
                  {/* Front */}
                  <div className="backface-hidden swiss-grid-bg flex min-h-[300px] w-full flex-col justify-between border border-ink bg-surface p-7 sm:p-9">
                    <div className="flex items-center justify-between">
                      <span className="font-mono text-xs font-bold uppercase text-vermilion">
                        (Question)
                      </span>
                      <button
                        type="button"
                        aria-label="Read question aloud"
                        onClick={() =>
                          speakWithBrowserTTS({
                            text: currentCard.front,
                            language: currentCard.language,
                            rate: 1.0,
                          })
                        }
                        className="flex h-9 w-9 items-center justify-center border border-ink bg-bone text-ink hover:bg-ink hover:text-poster cursor-pointer"
                      >
                        <Volume2 className="h-4 w-4" aria-hidden="true" />
                      </button>
                    </div>

                    <p className="my-6 text-center font-display text-2xl sm:text-3xl font-bold leading-snug text-ink">
                      {currentCard.front}
                    </p>

                    <button
                      type="button"
                      onClick={() => setIsFlipped(true)}
                      className="poster-btn-ink inline-flex items-center justify-center gap-2 self-center px-6 py-2.5 font-mono text-xs uppercase cursor-pointer"
                    >
                      <RotateCw className="h-3.5 w-3.5" aria-hidden="true" />
                      <span>Show answer</span>
                    </button>
                  </div>

                  {/* Back */}
                  <div className="backface-hidden rotate-y-180 absolute inset-0 flex min-h-[300px] w-full flex-col justify-between border border-ink bg-poster p-7 sm:p-9">
                    <div className="flex items-center justify-between">
                      <span className="font-mono text-xs font-bold uppercase text-ink">
                        (Answer)
                      </span>
                      <button
                        type="button"
                        aria-label="Read answer aloud"
                        onClick={() =>
                          speakWithBrowserTTS({
                            text: currentCard.back,
                            language: currentCard.language,
                            rate: 1.0,
                          })
                        }
                        className="flex h-9 w-9 items-center justify-center border border-ink bg-surface text-ink hover:bg-ink hover:text-poster cursor-pointer"
                      >
                        <Volume2 className="h-4 w-4" aria-hidden="true" />
                      </button>
                    </div>

                    <p className="my-6 text-center text-lg font-semibold leading-relaxed text-ink">
                      {currentCard.back}
                    </p>

                    <button
                      type="button"
                      onClick={() => setIsFlipped(false)}
                      className="self-center font-mono text-xs font-semibold uppercase text-ink underline underline-offset-4 hover:text-vermilion cursor-pointer"
                    >
                      Flip back
                    </button>
                  </div>
                </div>
              </div>
            </div>

            {isFlipped && intervals && (
              <div className="mt-5 grid grid-cols-2 gap-0 border-l border-t border-ink sm:grid-cols-4">
                {(
                  [
                    { rating: 1 as ReviewRating, label: 'Again', keyHint: '1', tone: 'bg-surface hover:bg-crimson hover:text-white text-crimson' },
                    { rating: 2 as ReviewRating, label: 'Hard', keyHint: '2', tone: 'bg-surface hover:bg-poster text-amber-warm' },
                    { rating: 3 as ReviewRating, label: 'Good', keyHint: '3', tone: 'bg-surface hover:bg-sage hover:text-white text-sage' },
                    { rating: 4 as ReviewRating, label: 'Easy', keyHint: '4', tone: 'bg-surface hover:bg-ink hover:text-poster text-cobalt' },
                  ] as const
                ).map((btn) => (
                  <button
                    key={btn.rating}
                    type="button"
                    onClick={() => handleRate(btn.rating)}
                    className={`flex flex-col items-center border-b border-r border-ink px-4 py-3.5 text-center transition-colors cursor-pointer ${btn.tone}`}
                  >
                    <span className="font-mono text-xs font-bold uppercase">{btn.label}</span>
                    <span className="mt-0.5 font-mono text-[11px] tabular-nums opacity-85">
                      {intervals[btn.rating]} [{btn.keyHint}]
                    </span>
                  </button>
                ))}
              </div>
            )}
          </div>
        )}
      </div>
    </div>
  );
}
