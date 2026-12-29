import { CheckCircle2, Languages, Loader2, RotateCw, Volume2 } from 'lucide-react';
import { useCallback, useEffect, useMemo, useState } from 'react';
import { speakWithBrowserTTS, stopBrowserTTS } from '../lib/audioService';
import { evaluateCardAnswer, type CardAnswerEvaluation } from '../lib/cardRecall';
import { getDueCards, previewIntervals } from '../lib/sm2';
import {
  SUPPORTED_LANGUAGES,
  type Chapter,
  type Flashcard,
  type LanguageCode,
  type ReviewRating,
} from '../types';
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

interface TranslatedPair {
  front: string;
  back: string;
}

const CARD_LANG_STORAGE_KEY = 'granth_flashcards_lang';
const CARD_CACHE_STORAGE_KEY = 'granth_card_translations_v3';

function loadTranslationCache(): Record<string, TranslatedPair> {
  try {
    window.localStorage.removeItem('granth_card_translations_v1');
    window.localStorage.removeItem('granth_card_translations_v2');
    const raw = window.localStorage.getItem(CARD_CACHE_STORAGE_KEY);
    if (!raw) return {};
    const parsed = JSON.parse(raw);
    if (!parsed || typeof parsed !== 'object') return {};
    const cleaned: Record<string, TranslatedPair> = {};
    for (const [k, v] of Object.entries(parsed as Record<string, TranslatedPair>)) {
      if (!v || typeof v.front !== 'string' || typeof v.back !== 'string') continue;
      if (/^(?:QUESTION|ANSWER)\s*:/i.test(v.front) || /^(?:QUESTION|ANSWER)\s*:/i.test(v.back)) {
        continue;
      }
      cleaned[k] = v;
    }
    return cleaned;
  } catch {
    return {};
  }
}

function saveTranslationCache(cache: Record<string, TranslatedPair>): void {
  try {
    window.localStorage.setItem(CARD_CACHE_STORAGE_KEY, JSON.stringify(cache));
  } catch {
    // ignore storage quota errors
  }
}

function loadSavedLang(): LanguageCode {
  try {
    const saved = window.localStorage.getItem(CARD_LANG_STORAGE_KEY);
    if (saved && SUPPORTED_LANGUAGES.some((l) => l.code === saved)) {
      return saved as LanguageCode;
    }
  } catch {
    // ignore storage errors
  }
  return 'en-IN';
}

const RATING_META: ReadonlyArray<{
  rating: ReviewRating;
  label: string;
  sublabel: string;
  keyHint: string;
  tone: string;
}> = [
  {
    rating: 1,
    label: 'Again',
    sublabel: 'Forgot it',
    keyHint: '1',
    tone: 'bg-surface hover:bg-crimson hover:text-white text-crimson',
  },
  {
    rating: 2,
    label: 'Hard',
    sublabel: 'Struggled',
    keyHint: '2',
    tone: 'bg-surface hover:bg-poster text-amber-warm',
  },
  {
    rating: 3,
    label: 'Good',
    sublabel: 'Got it',
    keyHint: '3',
    tone: 'bg-surface hover:bg-sage hover:text-white text-sage',
  },
  {
    rating: 4,
    label: 'Easy',
    sublabel: 'Too easy',
    keyHint: '4',
    tone: 'bg-surface hover:bg-ink hover:text-poster text-cobalt',
  },
];

export function FlashcardsView({
  chapters,
  flashcards,
  initialChapterId,
  motionEnabled = true,
  onRateCard,
  onBackLibrary,
}: FlashcardsViewProps) {
  const [filterChapterId, setFilterChapterId] = useState<string>(initialChapterId || 'all');
  const [selectedLang, setSelectedLang] = useState<LanguageCode>(() => loadSavedLang());
  const [isFlipped, setIsFlipped] = useState(false);
  const [reviewedInSession, setReviewedInSession] = useState(0);
  const [userAnswer, setUserAnswer] = useState('');
  const [evaluation, setEvaluation] = useState<CardAnswerEvaluation | null>(null);
  const [translationCache, setTranslationCache] = useState<Record<string, TranslatedPair>>(() =>
    loadTranslationCache()
  );
  const [isTranslating, setIsTranslating] = useState(false);
  const [translationError, setTranslationError] = useState('');

  const dueCards = useMemo(
    () => getDueCards(flashcards, filterChapterId === 'all' ? undefined : filterChapterId),
    [flashcards, filterChapterId]
  );

  const totalSessionCards = reviewedInSession + dueCards.length;
  const sessionProgressPct =
    totalSessionCards > 0 ? Math.round((reviewedInSession / totalSessionCards) * 100) : 0;

  const currentCard = dueCards[0];
  const currentChapter = currentCard
    ? chapters.find((c) => c.id === currentCard.chapterId)
    : undefined;
  const intervals = currentCard ? previewIntervals(currentCard) : null;

  const cacheKey = currentCard ? `${currentCard.id}:${selectedLang}` : '';
  const needsTranslation = Boolean(currentCard && selectedLang !== currentCard.language);
  const cachedPair = cacheKey && needsTranslation ? translationCache[cacheKey] : undefined;

  const activeFront = cachedPair?.front ?? currentCard?.front ?? '';
  const activeBack = cachedPair?.back ?? currentCard?.back ?? '';
  const activeSpeechLang: LanguageCode = cachedPair ? selectedLang : (currentCard?.language ?? 'en-IN');

  const handleLanguageChange = (nextLang: LanguageCode) => {
    stopBrowserTTS();
    setSelectedLang(nextLang);
    setTranslationError('');
    setEvaluation(null);
    try {
      window.localStorage.setItem(CARD_LANG_STORAGE_KEY, nextLang);
    } catch {
      // ignore storage errors
    }
  };

  useEffect(() => {
    if (!currentCard || !needsTranslation || cachedPair) {
      setIsTranslating(false);
      setTranslationError('');
      return;
    }

    let cancelled = false;
    setIsTranslating(true);
    setTranslationError('');

    void (async () => {
      try {
        const res = await fetch('/api/flashcards/translate', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            sourceLang: currentCard.language,
            targetLang: selectedLang,
            front: currentCard.front,
            back: currentCard.back,
          }),
        });
        if (!res.ok) {
          const errData = (await res.json().catch(() => null)) as { error?: string } | null;
          if (!cancelled) {
            setTranslationError(errData?.error || 'Could not translate this card right now.');
          }
          return;
        }
        const data = (await res.json()) as { front?: string; back?: string };
        if (!data.front || !data.back || cancelled) return;

        setTranslationCache((prev) => {
          const next = { ...prev, [cacheKey]: { front: data.front!, back: data.back! } };
          saveTranslationCache(next);
          return next;
        });
      } catch {
        if (!cancelled) {
          setTranslationError('Offline — showing original card text until back online.');
        }
      } finally {
        if (!cancelled) setIsTranslating(false);
      }
    })();

    return () => {
      cancelled = true;
    };
  }, [currentCard, needsTranslation, cachedPair, selectedLang, cacheKey]);

  const handleReveal = useCallback(() => {
    if (!currentCard) return;
    if (userAnswer.trim()) {
      setEvaluation(evaluateCardAnswer(userAnswer, activeBack));
    } else {
      setEvaluation(null);
    }
    setIsFlipped(true);
  }, [currentCard, userAnswer, activeBack]);

  const handleRate = useCallback(
    (rating: ReviewRating) => {
      if (!currentCard) return;
      stopBrowserTTS();
      setIsFlipped(false);
      setUserAnswer('');
      setEvaluation(null);
      setTranslationError('');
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
        if (!isFlipped) {
          handleReveal();
        } else {
          setIsFlipped(false);
        }
      } else if (isFlipped && ['1', '2', '3', '4'].includes(e.key)) {
        handleRate(Number(e.key) as ReviewRating);
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [currentCard, isFlipped, handleReveal, handleRate]);

  const selectedLangMeta = SUPPORTED_LANGUAGES.find((l) => l.code === selectedLang);

  return (
    <div className="kinetic-enter">
      <div className="border-b border-ink bg-poster">
        <div className="mx-auto max-w-4xl px-4 py-5 sm:px-6 sm:py-6">
          <div className="flex items-end justify-between gap-4">
            <div className="min-w-0">
              <p className="font-mono text-[11px] font-semibold uppercase tracking-wider text-ink-muted">
                (SM-2 Spaced Repetition · Offline Ready)
              </p>
              <h1 className="mt-1 font-display text-3xl sm:text-5xl font-bold tracking-tight text-ink">
                Active Recall Deck
              </h1>
              <p className="mt-1.5 font-mono text-xs text-ink">
                Recall from memory → flip to compare → rate to schedule your next review.
              </p>
            </div>

            <div className="hidden w-24 shrink-0 sm:block">
              <KineticPixelGlyphs
                text={String(dueCards.length).padStart(2, '0')}
                motionEnabled={motionEnabled}
                compact
                caption="Cards due"
              />
            </div>
          </div>

          <div className="mt-4 flex flex-wrap items-center gap-3 border-t border-ink/20 pt-3.5">
            <div className="flex items-center gap-2">
              <label
                htmlFor="card-lang-select"
                className="inline-flex items-center gap-1 font-mono text-xs font-bold uppercase text-ink"
              >
                <Languages className="h-3.5 w-3.5" aria-hidden="true" />
                <span>Lang</span>
              </label>
              <select
                id="card-lang-select"
                value={selectedLang}
                onChange={(e) => handleLanguageChange(e.target.value as LanguageCode)}
                className="border border-ink bg-surface px-2.5 py-1.5 font-mono text-xs font-semibold text-ink"
              >
                {SUPPORTED_LANGUAGES.map((lang) => (
                  <option key={lang.code} value={lang.code}>
                    {lang.label} ({lang.nativeLabel})
                  </option>
                ))}
              </select>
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
                  setUserAnswer('');
                  setEvaluation(null);
                  setReviewedInSession(0);
                }}
                className="border border-ink bg-surface px-2.5 py-1.5 font-mono text-xs font-semibold text-ink"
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
        items={['ACTIVE RECALL', 'TYPE OR SELF-TEST', '1 AGAIN', '2 HARD', '3 GOOD', '4 EASY', '12 LANGUAGES']}
      />

      <div className="mx-auto max-w-4xl px-4 py-8 sm:px-6 sm:py-10">
        {totalSessionCards > 0 && (
          <div className="mb-6 flex items-center gap-3">
            <div
              role="progressbar"
              aria-label="Session progress"
              aria-valuemin={0}
              aria-valuemax={totalSessionCards}
              aria-valuenow={reviewedInSession}
              className="h-3 flex-1 overflow-hidden border border-ink bg-surface"
            >
              <div
                className="h-full bg-sage transition-all duration-300"
                style={{ width: `${sessionProgressPct}%` }}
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
            <div className="mb-3 flex flex-wrap items-center justify-between gap-2 font-mono text-xs uppercase text-ink-muted">
              <span className="truncate pr-3">
                {currentChapter?.bookTitle} · {currentCard.conceptTerm}
              </span>
              <span className="flex items-center gap-2 shrink-0">
                {isTranslating && (
                  <span className="inline-flex items-center gap-1 text-vermilion">
                    <Loader2 className="h-3 w-3 animate-spin" aria-hidden="true" />
                    Translating…
                  </span>
                )}
                {!isTranslating && needsTranslation && cachedPair && (
                  <span className="text-ink">{selectedLangMeta?.label}</span>
                )}
                <span className="tabular-nums">{dueCards.length} due</span>
              </span>
            </div>

            {translationError && (
              <p
                role="status"
                className="mb-3 border border-crimson/50 bg-surface px-3 py-2 font-mono text-[11px] text-crimson"
              >
                {translationError}
              </p>
            )}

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
                  className={`transform-style-3d grid w-full ${
                    isFlipped ? 'rotate-y-180' : ''
                  }`}
                >
                  {/* Front */}
                  <div className="backface-hidden swiss-grid-bg col-start-1 row-start-1 flex min-h-[340px] w-full flex-col justify-between gap-5 border border-ink bg-surface p-6 sm:p-9">
                    <div className="flex items-center justify-between gap-3">
                      <span className="font-mono text-xs font-bold uppercase text-vermilion">
                        (Question{cachedPair ? ` · ${selectedLangMeta?.label}` : ''})
                      </span>
                      <button
                        type="button"
                        aria-label="Read question aloud"
                        onClick={() =>
                          speakWithBrowserTTS({
                            text: activeFront,
                            language: activeSpeechLang,
                            rate: 1.0,
                          })
                        }
                        className="flex h-9 w-9 items-center justify-center border border-ink bg-bone text-ink hover:bg-ink hover:text-poster cursor-pointer"
                      >
                        <Volume2 className="h-4 w-4" aria-hidden="true" />
                      </button>
                    </div>

                    <p className="text-center font-display text-2xl sm:text-3xl font-bold leading-snug text-ink">
                      {activeFront}
                    </p>

                    <div className="mx-auto flex w-full max-w-xl flex-col gap-3">
                      <label htmlFor="card-recall-input" className="sr-only">
                        Your answer
                      </label>
                      <input
                        id="card-recall-input"
                        type="text"
                        value={userAnswer}
                        onChange={(e) => setUserAnswer(e.target.value)}
                        onKeyDown={(e) => {
                          if (e.key === 'Enter') {
                            e.preventDefault();
                            handleReveal();
                          }
                        }}
                        placeholder="Type your answer from memory (optional)…"
                        className="w-full border border-ink bg-bone px-4 py-2.5 text-sm text-ink placeholder:text-ink-muted focus:bg-surface focus:outline-2 focus:outline-ink"
                      />

                      <div className="flex flex-wrap items-center justify-center gap-3">
                        <button
                          type="button"
                          onClick={handleReveal}
                          className="poster-btn-ink inline-flex items-center justify-center gap-2 px-6 py-2.5 font-mono text-xs uppercase cursor-pointer"
                        >
                          <RotateCw className="h-3.5 w-3.5" aria-hidden="true" />
                          <span>{userAnswer.trim() ? 'Check & flip' : 'Show answer'}</span>
                        </button>
                      </div>
                      <p className="text-center font-mono text-[10px] uppercase tracking-wide text-ink-muted">
                        Press Enter to check · Space to flip
                      </p>
                    </div>
                  </div>

                  {/* Back */}
                  <div className="backface-hidden rotate-y-180 col-start-1 row-start-1 flex min-h-[340px] w-full flex-col justify-between gap-5 border border-ink bg-poster p-6 sm:p-9">
                    <div className="flex items-center justify-between gap-3">
                      <span className="font-mono text-xs font-bold uppercase text-ink">
                        (Answer{cachedPair ? ` · ${selectedLangMeta?.label}` : ''})
                      </span>
                      <button
                        type="button"
                        aria-label="Read answer aloud"
                        onClick={() =>
                          speakWithBrowserTTS({
                            text: activeBack,
                            language: activeSpeechLang,
                            rate: 1.0,
                          })
                        }
                        className="flex h-9 w-9 items-center justify-center border border-ink bg-surface text-ink hover:bg-ink hover:text-poster cursor-pointer"
                      >
                        <Volume2 className="h-4 w-4" aria-hidden="true" />
                      </button>
                    </div>

                    <div className="my-auto flex flex-col gap-4">
                      {userAnswer.trim() && evaluation && (
                        <div className="border border-ink bg-surface p-3.5 text-left">
                          <div className="flex flex-wrap items-center justify-between gap-2 font-mono text-[11px] font-bold uppercase">
                            <span className="text-ink-muted">Your answer</span>
                            <span
                              className={
                                evaluation.verdict === 'strong'
                                  ? 'text-sage'
                                  : evaluation.verdict === 'partial'
                                  ? 'text-amber-warm'
                                  : 'text-crimson'
                              }
                            >
                              {evaluation.label} · {evaluation.scorePct}%
                            </span>
                          </div>
                          <p className="mt-1.5 text-sm text-ink">{userAnswer.trim()}</p>
                          {evaluation.missedTerms.length > 0 && evaluation.verdict !== 'strong' && (
                            <p className="mt-2 font-mono text-[10px] text-ink-muted">
                              Missing keywords: {evaluation.missedTerms.join(', ')}
                            </p>
                          )}
                        </div>
                      )}

                      <div className="text-center">
                        <p className="font-mono text-[10px] font-bold uppercase tracking-wider text-ink-muted">
                          Book answer
                        </p>
                        <p className="mt-1 text-lg font-semibold leading-relaxed text-ink">
                          {activeBack}
                        </p>
                      </div>
                    </div>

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
              <div className="mt-4">
                <p className="mb-2 text-center font-mono text-[11px] text-ink-muted">
                  How well did you remember? Picking a button schedules when you see this card next
                  {evaluation
                    ? ` · Suggested: ${
                        RATING_META.find((m) => m.rating === evaluation.suggestedRating)?.label
                      }`
                    : '.'}
                </p>
                <div className="grid grid-cols-2 gap-0 border-l border-t border-ink sm:grid-cols-4">
                  {RATING_META.map((btn) => {
                    const isSuggested = evaluation?.suggestedRating === btn.rating;
                    return (
                      <button
                        key={btn.rating}
                        type="button"
                        onClick={() => handleRate(btn.rating)}
                        className={`relative flex flex-col items-center border-b border-r border-ink px-4 py-3.5 text-center transition-colors cursor-pointer ${btn.tone} ${
                          isSuggested ? 'outline-2 -outline-offset-2 outline-ink' : ''
                        }`}
                      >
                        <span className="font-mono text-xs font-bold uppercase">
                          {btn.label}
                          {isSuggested ? ' · ★' : ''}
                        </span>
                        <span className="mt-0.5 text-[11px] opacity-85">{btn.sublabel}</span>
                        <span className="mt-0.5 font-mono text-[10px] tabular-nums opacity-75">
                          Next: {intervals[btn.rating]} [{btn.keyHint}]
                        </span>
                      </button>
                    );
                  })}
                </div>
              </div>
            )}
          </div>
        )}
      </div>
    </div>
  );
}
