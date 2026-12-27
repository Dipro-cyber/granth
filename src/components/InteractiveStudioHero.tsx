import {
  ArrowRight,
  BookOpen,
  Headphones,
  Network,
  Pause,
  Play,
  RotateCw,
  Sparkles,
} from 'lucide-react';
import { useEffect, useMemo, useRef, useState } from 'react';
import { speakWithBrowserTTS, stopBrowserTTS } from '../lib/audioService';
import type { Chapter, Flashcard, LanguageCode } from '../types';
import { SUPPORTED_LANGUAGES } from '../types';
import {
  InteractiveConceptGraph,
  type ConceptStatus,
} from './InteractiveConceptGraph';
import { LiveRecallRing } from './LiveRecallRing';

type SandboxTab = 'concepts' | 'audio' | 'quiz';

interface InteractiveStudioHeroProps {
  chapters: Chapter[];
  flashcards: Flashcard[];
  streakDays: number;
  dueCardsCount: number;
  onOpenDojo: (chapterId: string) => void;
  onGoIngest: () => void;
}

export function InteractiveStudioHero({
  chapters,
  flashcards,
  streakDays,
  dueCardsCount,
  onOpenDojo,
  onGoIngest,
}: InteractiveStudioHeroProps) {
  const [activeId, setActiveId] = useState<string>(chapters[0]?.id ?? '');
  const [tab, setTab] = useState<SandboxTab>('concepts');
  const [audioLang, setAudioLang] = useState<LanguageCode>('hinglish');
  const [conceptStatuses, setConceptStatuses] = useState<Record<string, ConceptStatus>>({});
  const [isPlaying, setIsPlaying] = useState(false);
  const [activeSentenceIdx, setActiveSentenceIdx] = useState(0);
  const [quizFlipped, setQuizFlipped] = useState(false);
  const [quizIndex, setQuizIndex] = useState(0);
  const intervalRef = useRef<number | null>(null);

  const activeChapter =
    chapters.find((c) => c.id === activeId) ?? chapters[0];

  const availableLangs: LanguageCode[] = useMemo(() => {
    if (!activeChapter) return ['en-IN'];
    return Object.keys(activeChapter.translations) as LanguageCode[];
  }, [activeChapter]);

  const resolvedLang: LanguageCode = activeChapter?.translations[audioLang]
    ? audioLang
    : availableLangs[0] ?? 'en-IN';

  const activeTranslation = activeChapter?.translations[resolvedLang];
  const sentences = useMemo(() => {
    const raw = activeTranslation?.audioScript ?? '';
    return raw
      .split(/(?<=[.!?।])\s+/)
      .map((s) => s.trim())
      .filter(Boolean);
  }, [activeTranslation?.audioScript]);

  const chapterCards = useMemo(
    () => flashcards.filter((f) => f.chapterId === activeChapter?.id),
    [flashcards, activeChapter?.id]
  );
  const activeQuizCard = chapterCards[quizIndex % Math.max(1, chapterCards.length)];

  useEffect(() => {
    return () => {
      stopBrowserTTS();
      if (intervalRef.current !== null) window.clearInterval(intervalRef.current);
    };
  }, []);

  const stopKaraoke = () => {
    stopBrowserTTS();
    if (intervalRef.current !== null) {
      window.clearInterval(intervalRef.current);
      intervalRef.current = null;
    }
    setIsPlaying(false);
  };

  const handleSwitchChapter = (id: string) => {
    stopKaraoke();
    setActiveId(id);
    setActiveSentenceIdx(0);
    setQuizFlipped(false);
    setQuizIndex(0);
  };

  const handleToggleAudioPreview = () => {
    if (isPlaying) {
      stopKaraoke();
      return;
    }
    if (!activeTranslation) return;

    setIsPlaying(true);
    setActiveSentenceIdx(0);
    speakWithBrowserTTS({
      text: activeTranslation.audioScript,
      language: resolvedLang,
      rate: 1.0,
      onEnd: () => {
        if (intervalRef.current !== null) {
          window.clearInterval(intervalRef.current);
          intervalRef.current = null;
        }
        setIsPlaying(false);
      },
    });

    if (sentences.length > 1) {
      intervalRef.current = window.setInterval(() => {
        setActiveSentenceIdx((prev) => {
          if (prev >= sentences.length - 1) {
            if (intervalRef.current !== null) {
              window.clearInterval(intervalRef.current);
              intervalRef.current = null;
            }
            return prev;
          }
          return prev + 1;
        });
      }, 3200);
    }
  };

  const handleCycleConceptStatus = (conceptId: string) => {
    setConceptStatuses((prev) => {
      const current = prev[conceptId] ?? 'unseen';
      const next: ConceptStatus =
        current === 'unseen' ? 'got-it' : current === 'got-it' ? 'fuzzy' : 'unseen';
      return { ...prev, [conceptId]: next };
    });
  };

  if (!activeChapter) return null;

  const liveConfidencePct = (() => {
    const concepts = activeChapter.keyConcepts.slice(0, 4);
    if (concepts.length === 0) return activeChapter.bestMastery;
    const score = concepts.reduce((acc, c) => {
      const st = conceptStatuses[c.id];
      if (st === 'got-it') return acc + 100;
      if (st === 'fuzzy') return acc + 50;
      return acc;
    }, 0);
    const interactivePct = Math.round(score / concepts.length);
    return interactivePct > 0 ? interactivePct : activeChapter.bestMastery;
  })();

  const progressPct =
    sentences.length > 1
      ? Math.round(((activeSentenceIdx + 1) / sentences.length) * 100)
      : 100;

  return (
    <section className="border-b border-line bg-paper">
      <div className="mx-auto grid max-w-6xl grid-cols-1 items-center gap-10 px-4 py-10 sm:px-6 lg:grid-cols-12 lg:py-14">
        {/* LEFT: Editorial Title + Interactive Book Switcher */}
        <div className="lg:col-span-5">
          <p className="text-xs font-semibold text-saffron">
            Interactive vernacular studio · Offline-ready
          </p>
          <h1 className="mt-2.5 text-balance font-display text-[clamp(2.3rem,4.1vw,3.45rem)] font-semibold leading-[1.06] tracking-[-0.025em] text-ink">
            Turn books into ideas you can teach back.
          </h1>
          <p className="mt-4 text-[15px] leading-relaxed text-ink-muted">
            Pick a book below and play with its concept map, listen in Hinglish or Hindi, or flip a
            live card — powered by Sarvam AI and cached locally for commutes.
          </p>

          {/* Interactive chapter switcher list */}
          <div className="mt-6 space-y-2" role="listbox" aria-label="Choose a book to explore">
            {chapters.slice(0, 3).map((ch) => {
              const selected = ch.id === activeChapter.id;
              return (
                <button
                  key={ch.id}
                  type="button"
                  role="option"
                  aria-selected={selected}
                  onClick={() => handleSwitchChapter(ch.id)}
                  className={`flex w-full items-center gap-3 rounded-xl border-[1.5px] p-2.5 text-left transition-all cursor-pointer ${
                    selected
                      ? 'border-ink bg-surface shadow-[0_3px_0_0_rgba(24,24,27,0.9)]'
                      : 'border-line bg-transparent hover:border-ink/40 hover:bg-surface/60'
                  }`}
                >
                  <div className="h-11 w-9 shrink-0 overflow-hidden rounded-md border border-ink/20 bg-stone-soft">
                    {ch.coverImage ? (
                      <img
                        src={ch.coverImage}
                        alt=""
                        referrerPolicy="no-referrer"
                        className="h-full w-full object-cover"
                      />
                    ) : (
                      <div className="flex h-full w-full items-center justify-center">
                        <BookOpen className="h-4 w-4 text-ink-muted" />
                      </div>
                    )}
                  </div>
                  <div className="min-w-0 flex-1">
                    <p className="truncate text-sm font-bold text-ink">{ch.bookTitle}</p>
                    <p className="truncate text-xs text-ink-muted">{ch.chapterTitle}</p>
                  </div>
                  <span className="font-mono text-xs font-semibold text-ink-muted tabular-nums shrink-0 pr-1">
                    {ch.readingMinutes}m
                  </span>
                </button>
              );
            })}
          </div>

          <div className="mt-6 flex flex-wrap items-center gap-3">
            <button
              type="button"
              onClick={() => onOpenDojo(activeChapter.id)}
              className="studio-btn-primary inline-flex items-center gap-2 px-5 py-2.5 text-sm whitespace-nowrap cursor-pointer"
            >
              <span>Open 60s Feynman Dojo</span>
              <ArrowRight className="h-4 w-4" aria-hidden="true" />
            </button>
            <button
              type="button"
              onClick={onGoIngest}
              className="studio-btn-secondary inline-flex items-center gap-2 px-5 py-2.5 text-sm whitespace-nowrap cursor-pointer"
            >
              <span>Scan / Import</span>
            </button>
          </div>

          <p className="mt-5 text-xs text-ink-subtle tabular-nums">
            {streakDays}-day streak · {dueCardsCount} flashcards due · {chapters.length} chapters cached on device
          </p>
        </div>

        {/* RIGHT: Live Interactive Studio Workbench */}
        <div className="lg:col-span-7">
          <div className="studio-card overflow-hidden p-5 sm:p-6">
            {/* Workbench Header: Mode tabs + Live Recall Ring */}
            <div className="flex flex-wrap items-center justify-between gap-4 border-b border-line pb-4">
              <div
                className="inline-flex max-w-full items-center gap-0.5 rounded-full border border-line bg-stone-soft p-0.5 sm:gap-1 sm:p-1"
                role="tablist"
                aria-label="Interactive preview modes"
              >
                {(
                  [
                    { id: 'concepts', label: 'Concept Map', icon: Network },
                    { id: 'audio', label: 'Audio Brief', icon: Headphones },
                    { id: 'quiz', label: 'Quick Card', icon: Sparkles },
                  ] as const
                ).map((item) => {
                  const Icon = item.icon;
                  const active = tab === item.id;
                  return (
                    <button
                      key={item.id}
                      type="button"
                      role="tab"
                      aria-selected={active}
                      onClick={() => {
                        stopKaraoke();
                        setTab(item.id);
                      }}
                      className={`inline-flex items-center gap-1 rounded-full px-2.5 py-1.5 text-[11px] font-semibold transition-all whitespace-nowrap cursor-pointer sm:gap-1.5 sm:px-3 sm:text-xs ${
                        active
                          ? 'bg-ink text-white shadow-xs'
                          : 'text-ink-muted hover:text-ink'
                      }`}
                    >
                      <Icon className="h-3 w-3 sm:h-3.5 sm:w-3.5" aria-hidden="true" />
                      <span>{item.label}</span>
                    </button>
                  );
                })}
              </div>

              <LiveRecallRing
                percent={liveConfidencePct}
                size={46}
                strokeWidth={5}
                sublabel="Live recall"
              />
            </div>

            {/* Active Interactive Sandbox Panel */}
            <div className="mt-5">
              {tab === 'concepts' && (
                <InteractiveConceptGraph
                  centerTitle={activeChapter.bookTitle}
                  concepts={activeChapter.keyConcepts}
                  statuses={conceptStatuses}
                  onCycleStatus={handleCycleConceptStatus}
                  onJumpToDojo={() => onOpenDojo(activeChapter.id)}
                />
              )}

              {tab === 'audio' && (
                <div className="space-y-4">
                  <div className="flex flex-wrap items-center justify-between gap-3">
                    <div className="flex items-center gap-3">
                      <button
                        type="button"
                        onClick={handleToggleAudioPreview}
                        aria-label={isPlaying ? 'Pause preview audio' : 'Play preview audio'}
                        className="studio-btn-primary flex h-11 w-11 items-center justify-center rounded-full shrink-0 cursor-pointer"
                      >
                        {isPlaying ? (
                          <Pause className="h-4 w-4" aria-hidden="true" />
                        ) : (
                          <Play className="h-4 w-4 translate-x-[1px]" aria-hidden="true" />
                        )}
                      </button>
                      <div>
                        <p className="text-sm font-bold text-ink">
                          {activeChapter.chapterTitle}
                        </p>
                        <p className="text-xs text-ink-muted">
                          Click any sentence below to jump the reader
                        </p>
                      </div>
                    </div>

                    <div className="inline-flex items-center gap-1 rounded-full border border-line bg-stone-soft p-0.5">
                      {availableLangs.map((code) => {
                        const label =
                          SUPPORTED_LANGUAGES.find((l) => l.code === code)?.label ?? code;
                        return (
                          <button
                            key={code}
                            type="button"
                            onClick={() => {
                              stopKaraoke();
                              setAudioLang(code);
                              setActiveSentenceIdx(0);
                            }}
                            className={`rounded-full px-2.5 py-1 text-xs font-semibold transition-colors cursor-pointer ${
                              resolvedLang === code
                                ? 'bg-surface text-ink shadow-xs'
                                : 'text-ink-muted hover:text-ink'
                            }`}
                          >
                            {label}
                          </button>
                        );
                      })}
                    </div>
                  </div>

                  {/* Interactive progress scrubber */}
                  <div className="flex items-center gap-3">
                    <div className="h-2 flex-1 overflow-hidden rounded-full bg-stone-soft border border-line">
                      <div
                        className="h-full rounded-full bg-saffron transition-all duration-300"
                        style={{ width: `${progressPct}%` }}
                      />
                    </div>
                    <div className="flex h-5 items-center gap-0.5" aria-hidden="true">
                      {[0, 120, 240, 90, 180].map((delay, i) => (
                        <span
                          key={i}
                          className={`w-1 rounded-full bg-saffron ${
                            isPlaying ? 'audio-wave-bar h-4' : 'h-1.5 opacity-40'
                          }`}
                          style={isPlaying ? { animationDelay: `${delay}ms` } : undefined}
                        />
                      ))}
                    </div>
                    <span className="font-mono text-xs text-ink-muted tabular-nums">
                      {activeSentenceIdx + 1}/{Math.max(1, sentences.length)}
                    </span>
                  </div>

                  {/* Karaoke-synced clickable sentences */}
                  <div className="max-h-[210px] space-y-2 overflow-y-auto rounded-xl border border-line bg-[#FCFBFA] p-4">
                    {sentences.map((sentence, idx) => {
                      const active = idx === activeSentenceIdx;
                      return (
                        <button
                          key={idx}
                          type="button"
                          onClick={() => setActiveSentenceIdx(idx)}
                          className={`block w-full rounded-lg px-3 py-2 text-left text-sm leading-relaxed transition-all cursor-pointer ${
                            active
                              ? 'bg-saffron-soft font-medium text-ink ring-1 ring-saffron/35'
                              : 'text-ink-muted hover:bg-stone-soft/70 hover:text-ink'
                          }`}
                        >
                          {sentence}
                        </button>
                      );
                    })}
                  </div>
                </div>
              )}

              {tab === 'quiz' && activeQuizCard && (
                <div className="space-y-4">
                  <div className="perspective-1200">
                    <div
                      className={`transform-style-3d relative min-h-[225px] w-full ${
                        quizFlipped ? 'rotate-y-180' : ''
                      }`}
                    >
                      <div className="backface-hidden paper-dot-grid flex min-h-[225px] w-full flex-col justify-between rounded-xl border-[1.5px] border-ink bg-[#FCFBFA] p-6">
                        <span className="text-xs font-semibold text-saffron">
                          {activeQuizCard.conceptTerm} · Tap to test yourself
                        </span>
                        <p className="my-4 text-center font-display text-xl font-semibold leading-snug text-ink">
                          {activeQuizCard.front}
                        </p>
                        <button
                          type="button"
                          onClick={() => setQuizFlipped(true)}
                          className="studio-btn-dark inline-flex items-center gap-2 self-center px-5 py-2 text-xs cursor-pointer"
                        >
                          <RotateCw className="h-3.5 w-3.5" aria-hidden="true" />
                          <span>Reveal answer</span>
                        </button>
                      </div>

                      <div className="backface-hidden rotate-y-180 absolute inset-0 flex min-h-[225px] w-full flex-col justify-between rounded-xl border-[1.5px] border-saffron bg-saffron-soft p-6">
                        <span className="text-xs font-semibold text-saffron">
                          Answer
                        </span>
                        <p className="my-4 text-center text-base font-medium leading-relaxed text-ink">
                          {activeQuizCard.back}
                        </p>
                        <div className="flex items-center justify-center gap-2">
                          <button
                            type="button"
                            onClick={() => setQuizFlipped(false)}
                            className="studio-btn-secondary px-4 py-1.5 text-xs cursor-pointer"
                          >
                            Flip back
                          </button>
                          <button
                            type="button"
                            onClick={() => {
                              setQuizFlipped(false);
                              setQuizIndex((i) => i + 1);
                            }}
                            className="studio-btn-primary px-4 py-1.5 text-xs cursor-pointer"
                          >
                            Next card
                          </button>
                        </div>
                      </div>
                    </div>
                  </div>
                </div>
              )}
            </div>
          </div>
        </div>
      </div>
    </section>
  );
}
