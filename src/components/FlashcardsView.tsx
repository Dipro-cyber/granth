import { CheckCircle2, RotateCw, Volume2 } from 'lucide-react';
import { useCallback, useEffect, useMemo, useState } from 'react';
import { speakWithBrowserTTS, stopBrowserTTS } from '../lib/audioService';
import { getDueCards, previewIntervals } from '../lib/sm2';
import type { Chapter, Flashcard, ReviewRating } from '../types';

interface FlashcardsViewProps {
  chapters: Chapter[];
  flashcards: Flashcard[];
  initialChapterId?: string;
  onRateCard: (cardId: string, rating: ReviewRating) => void;
  onBackLibrary: () => void;
}

export function FlashcardsView({
  chapters,
  flashcards,
  initialChapterId,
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
    <div className="mx-auto max-w-3xl px-4 py-10 sm:px-6">
      <div className="flex flex-col gap-4 sm:flex-row sm:items-end sm:justify-between">
        <div>
          <h1 className="font-display text-3xl font-semibold tracking-tight text-ink sm:text-4xl">
            Spaced-Repetition Deck
          </h1>
          <p className="mt-1.5 text-sm text-ink-muted">
            Press <kbd className="rounded border border-line bg-stone-soft px-1.5 py-0.5 font-mono text-[11px] font-semibold text-ink">Space</kbd> to flip,{' '}
            <kbd className="rounded border border-line bg-stone-soft px-1.5 py-0.5 font-mono text-[11px] font-semibold text-ink">1–4</kbd> to schedule with SM-2.
          </p>
        </div>

        <div className="flex items-center gap-2 shrink-0">
          <label htmlFor="deck-filter" className="text-xs font-semibold text-ink">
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
            className="rounded-full border-[1.5px] border-line bg-surface px-3.5 py-1.5 text-xs font-semibold text-ink"
          >
            <option value="all">All due cards ({getDueCards(flashcards).length})</option>
            {chapters.map((ch) => (
              <option key={ch.id} value={ch.id}>
                {ch.bookTitle} ({getDueCards(flashcards, ch.id).length})
              </option>
            ))}
          </select>
        </div>
      </div>

      {/* Live session progress bar */}
      {totalSessionCards > 0 && (
        <div className="mt-6 flex items-center gap-3">
          <div className="h-2 flex-1 overflow-hidden rounded-full border border-line bg-stone-soft">
            <div
              className="h-full rounded-full bg-sage transition-all duration-300"
              style={{ width: `${Math.max(dueCards.length > 0 ? 4 : 100, sessionProgressPct)}%` }}
            />
          </div>
          <span className="font-mono text-xs font-medium text-ink-muted tabular-nums whitespace-nowrap">
            {reviewedInSession} done · {dueCards.length} left
          </span>
        </div>
      )}

      {!currentCard ? (
        <div className="studio-card mt-8 p-12 text-center">
          <CheckCircle2 className="mx-auto h-12 w-12 text-sage" aria-hidden="true" />
          <h2 className="mt-4 font-display text-2xl font-semibold text-ink">
            You are all caught up
          </h2>
          <p className="mx-auto mt-2 max-w-md text-sm text-ink-muted">
            Every flashcard in this deck is scheduled safely in the future. Practice a Feynman recap
            or import another chapter to keep compounding.
          </p>
          <button
            type="button"
            onClick={onBackLibrary}
            className="studio-btn-primary mt-6 px-6 py-2.5 text-sm cursor-pointer"
          >
            Back to Studio
          </button>
        </div>
      ) : (
        <div className="mt-7">
          <div className="mb-3 flex items-center justify-between text-xs font-medium text-ink-muted">
            <span className="truncate pr-3">
              {currentChapter?.bookTitle} · {currentCard.conceptTerm}
            </span>
            <span className="font-mono tabular-nums shrink-0">
              {dueCards.length} due in queue
            </span>
          </div>

          {/* Layered card stack visual behind active 3D flip card */}
          <div className="relative pt-1 pb-4">
            {dueCards.length > 2 && (
              <div
                aria-hidden="true"
                className="pointer-events-none absolute inset-x-5 top-5 bottom-0 rounded-[14px] border-[1.5px] border-line bg-stone-soft/80"
              />
            )}
            {dueCards.length > 1 && (
              <div
                aria-hidden="true"
                className="pointer-events-none absolute inset-x-2.5 top-3 bottom-2 rounded-[14px] border-[1.5px] border-line bg-paper"
              />
            )}

            {/* Active 3D Flip Card */}
            <div className="perspective-1200 relative z-10">
              <div
                className={`transform-style-3d relative min-h-[300px] w-full ${
                  isFlipped ? 'rotate-y-180' : ''
                }`}
              >
                {/* Front */}
                <div className="backface-hidden studio-card paper-dot-grid flex min-h-[300px] w-full flex-col justify-between p-7 sm:p-8">
                  <div className="flex items-center justify-between">
                    <span className="text-xs font-semibold text-saffron">
                      Question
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
                      className="flex h-9 w-9 items-center justify-center rounded-full border-[1.5px] border-line bg-surface text-ink hover:border-ink cursor-pointer"
                    >
                      <Volume2 className="h-4 w-4" aria-hidden="true" />
                    </button>
                  </div>

                  <p className="my-6 text-center font-display text-2xl font-semibold leading-snug text-ink sm:text-[26px]">
                    {currentCard.front}
                  </p>

                  <button
                    type="button"
                    onClick={() => setIsFlipped(true)}
                    className="studio-btn-dark inline-flex items-center justify-center gap-2 self-center px-6 py-2.5 text-sm cursor-pointer"
                  >
                    <RotateCw className="h-4 w-4" aria-hidden="true" />
                    <span>Show answer</span>
                  </button>
                </div>

                {/* Back */}
                <div className="backface-hidden rotate-y-180 absolute inset-0 flex min-h-[300px] w-full flex-col justify-between rounded-[14px] border-[1.5px] border-saffron bg-saffron-soft p-7 shadow-[0_3px_0_0_rgba(24,24,27,0.9)] sm:p-8">
                  <div className="flex items-center justify-between">
                    <span className="text-xs font-semibold text-saffron">
                      Answer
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
                      className="flex h-9 w-9 items-center justify-center rounded-full border-[1.5px] border-ink/25 bg-surface text-ink hover:border-ink cursor-pointer"
                    >
                      <Volume2 className="h-4 w-4" aria-hidden="true" />
                    </button>
                  </div>

                  <p className="my-6 text-center text-lg font-medium leading-relaxed text-ink">
                    {currentCard.back}
                  </p>

                  <button
                    type="button"
                    onClick={() => setIsFlipped(false)}
                    className="self-center text-xs font-semibold text-ink underline underline-offset-4 hover:text-saffron cursor-pointer"
                  >
                    Flip back to question
                  </button>
                </div>
              </div>
            </div>
          </div>

          {/* SM-2 Rating Controls */}
          {isFlipped && intervals && (
            <div className="mt-5 grid grid-cols-2 gap-3 sm:grid-cols-4">
              {(
                [
                  { rating: 1 as ReviewRating, label: 'Again', keyHint: '1', tone: 'bg-[#FEF2F2] text-crimson border-crimson/50 hover:border-crimson' },
                  { rating: 2 as ReviewRating, label: 'Hard', keyHint: '2', tone: 'bg-[#FFFBEB] text-amber-warm border-amber-warm/50 hover:border-amber-warm' },
                  { rating: 3 as ReviewRating, label: 'Good', keyHint: '3', tone: 'bg-sage-soft text-sage border-sage/50 hover:border-sage' },
                  { rating: 4 as ReviewRating, label: 'Easy', keyHint: '4', tone: 'bg-cobalt-soft text-cobalt border-cobalt/50 hover:border-cobalt' },
                ] as const
              ).map((btn) => (
                <button
                  key={btn.rating}
                  type="button"
                  onClick={() => handleRate(btn.rating)}
                  className={`flex flex-col items-center rounded-xl border-[1.5px] px-4 py-3 text-center shadow-[0_2px_0_0_rgba(24,24,27,0.85)] transition-transform hover:-translate-y-0.5 cursor-pointer ${btn.tone}`}
                >
                  <span className="text-sm font-bold">{btn.label}</span>
                  <span className="mt-0.5 font-mono text-xs tabular-nums opacity-85">
                    {intervals[btn.rating]} · [{btn.keyHint}]
                  </span>
                </button>
              ))}
            </div>
          )}
        </div>
      )}
    </div>
  );
}
