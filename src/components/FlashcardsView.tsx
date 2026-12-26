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

  const dueCards = useMemo(
    () => getDueCards(flashcards, filterChapterId === 'all' ? undefined : filterChapterId),
    [flashcards, filterChapterId]
  );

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
          <h1 className="text-3xl font-bold tracking-tight text-ink">
            Spaced-Repetition Deck
          </h1>
          <p className="mt-1 text-sm text-ink-muted">
            SM-2 scheduling keeps every chapter fresh offline. Press Space to flip, 1–4 to rate.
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
            }}
            className="rounded-[6px] border-2 border-ink bg-white px-3 py-1.5 text-sm font-medium text-ink"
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

      {!currentCard ? (
        <div className="neo-card mt-10 p-12 text-center">
          <CheckCircle2 className="mx-auto h-12 w-12 text-emerald-ok" aria-hidden="true" />
          <h2 className="mt-4 text-2xl font-bold text-ink">You are all caught up</h2>
          <p className="mt-2 text-sm text-ink-muted">
            Every flashcard in this deck is scheduled safely in the future. Practice a Feynman recap
            or import another chapter to keep compounding.
          </p>
          <button
            type="button"
            onClick={onBackLibrary}
            className="neo-btn-primary mt-6 px-6 py-2.5 text-sm cursor-pointer"
          >
            Back to Library
          </button>
        </div>
      ) : (
        <div className="mt-8">
          <div className="flex items-center justify-between text-xs font-medium text-ink-muted">
            <span>
              {currentChapter?.bookTitle} · {currentCard.conceptTerm}
            </span>
            <span className="font-mono tabular-nums">
              {dueCards.length} due in queue
            </span>
          </div>

          {/* 3D Flip Card */}
          <div className="perspective-1000 mt-3">
            <div
              className={`transform-style-3d relative min-h-[290px] w-full ${
                isFlipped ? 'rotate-y-180' : ''
              }`}
            >
              {/* Front */}
              <div className="backface-hidden neo-card flex min-h-[290px] w-full flex-col justify-between p-8">
                <div className="flex items-center justify-between">
                  <span className="font-pixel text-xs text-saffron">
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
                    className="flex h-9 w-9 items-center justify-center rounded-md border-2 border-ink bg-canvas hover:bg-white cursor-pointer"
                  >
                    <Volume2 className="h-4 w-4" aria-hidden="true" />
                  </button>
                </div>

                <p className="my-6 text-center text-2xl font-bold leading-snug text-ink">
                  {currentCard.front}
                </p>

                <button
                  type="button"
                  onClick={() => setIsFlipped(true)}
                  className="neo-btn-primary inline-flex items-center justify-center gap-2 self-center px-6 py-2.5 text-sm cursor-pointer"
                >
                  <RotateCw className="h-4 w-4" aria-hidden="true" />
                  <span>Show answer</span>
                </button>
              </div>

              {/* Back */}
              <div className="backface-hidden rotate-y-180 neo-card-peach absolute inset-0 flex min-h-[290px] w-full flex-col justify-between p-8">
                <div className="flex items-center justify-between">
                  <span className="font-pixel text-xs text-indigo-deep">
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
                    className="flex h-9 w-9 items-center justify-center rounded-md border-2 border-ink bg-white hover:bg-canvas cursor-pointer"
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
                  className="self-center text-xs font-semibold text-indigo-deep underline underline-offset-4 cursor-pointer"
                >
                  Flip back to question
                </button>
              </div>
            </div>
          </div>

          {/* SM-2 Rating Controls */}
          {isFlipped && intervals && (
            <div className="mt-6 grid grid-cols-2 gap-3 sm:grid-cols-4">
              {(
                [
                  { rating: 1 as ReviewRating, label: 'Again', tone: 'bg-[#FEF2F2] text-crimson-miss border-crimson-miss' },
                  { rating: 2 as ReviewRating, label: 'Hard', tone: 'bg-[#FFFBEB] text-amber-warn border-amber-warn' },
                  { rating: 3 as ReviewRating, label: 'Good', tone: 'bg-[#ECFDF5] text-emerald-ok border-emerald-ok' },
                  { rating: 4 as ReviewRating, label: 'Easy', tone: 'bg-[#EEF2FF] text-indigo-deep border-indigo-deep' },
                ] as const
              ).map((btn) => (
                <button
                  key={btn.rating}
                  type="button"
                  onClick={() => handleRate(btn.rating)}
                  className={`flex flex-col items-center rounded-[6px] border-2 px-4 py-3 text-center shadow-[3px_3px_0px_#131313] transition-transform hover:-translate-y-0.5 cursor-pointer ${btn.tone}`}
                >
                  <span className="text-sm font-bold">{btn.label}</span>
                  <span className="mt-0.5 font-mono text-xs tabular-nums opacity-85">
                    {intervals[btn.rating]}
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
