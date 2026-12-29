import {
  ArrowRight,
  BookOpen,
  Network,
  RotateCw,
  Sparkles,
} from 'lucide-react';
import { useEffect, useMemo, useState } from 'react';
import type { Chapter, Flashcard } from '../types';
import {
  InteractiveConceptGraph,
  type ConceptStatus,
} from './InteractiveConceptGraph';
import { InteractiveTeaserStrip } from './InteractiveTeaserStrip';
import { KineticPixelGlyphs } from './KineticPixelGlyphs';
import { KineticMarquee, KineticReveal, PixelScrambleText } from './KineticPrimitives';
import { LiveRecallRing } from './LiveRecallRing';

type SandboxTab = 'concepts' | 'quiz';

interface InteractiveStudioHeroProps {
  chapters: Chapter[];
  flashcards: Flashcard[];
  streakDays: number;
  dueCardsCount: number;
  motionEnabled: boolean;
  onToggleMotion: () => void;
  onOpenDojo: (chapterId: string) => void;
  onGoIngest: () => void;
}

export function InteractiveStudioHero({
  chapters,
  flashcards,
  streakDays,
  dueCardsCount,
  motionEnabled,
  onToggleMotion,
  onOpenDojo,
  onGoIngest,
}: InteractiveStudioHeroProps) {
  const [activeId, setActiveId] = useState<string>(chapters[0]?.id ?? '');
  const [tab, setTab] = useState<SandboxTab>('concepts');
  const [conceptStatuses, setConceptStatuses] = useState<Record<string, ConceptStatus>>({});
  const [quizFlipped, setQuizFlipped] = useState(false);
  const [quizIndex, setQuizIndex] = useState(0);
  const [scrollOffset, setScrollOffset] = useState(0);

  const activeChapter = chapters.find((c) => c.id === activeId) ?? chapters[0];

  const chapterCards = useMemo(
    () => flashcards.filter((f) => f.chapterId === activeChapter?.id),
    [flashcards, activeChapter?.id]
  );
  const activeQuizCard = chapterCards[quizIndex % Math.max(1, chapterCards.length)];

  useEffect(() => {
    if (!motionEnabled) {
      setScrollOffset(0);
      return;
    }
    const onScroll = () => {
      const y = Math.min(240, window.scrollY);
      setScrollOffset(y);
    };
    window.addEventListener('scroll', onScroll, { passive: true });
    return () => window.removeEventListener('scroll', onScroll);
  }, [motionEnabled]);

  const handleSwitchChapter = (id: string) => {
    setActiveId(id);
    setQuizFlipped(false);
    setQuizIndex(0);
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

  // Giant edge-to-edge square-pixel display text shifts dynamically with sandbox mode
  const giantDisplay =
    tab === 'concepts'
      ? `${String(chapters.length).padStart(2, '0')}/${String(dueCardsCount).padStart(2, '0')}`
      : `${String(liveConfidencePct).padStart(2, '0')}%`;

  const giantCaption =
    tab === 'concepts' ? '(Chapters / Due cards)' : '(Live mastery recall)';

  return (
    <>
      {/* BAND 1: FULL-BLEED FLAT MARIGOLD POSTER HERO — RASTER/27-INSPIRED */}
      <section className="overflow-hidden border-b border-ink bg-poster text-ink">
        <div className="mx-auto max-w-[1440px] px-4 pt-5 pb-6 sm:px-6">
          {/* Corner editorial anchors */}
          <div className="flex flex-wrap items-start justify-between gap-4 text-sm font-medium leading-tight">
            <div>
              <p className="font-display font-semibold">Resolution 01 / Read More Books</p>
              <p className="text-ink-muted">10 Indian languages + Hinglish & English</p>
              <p className="text-ink-muted">Offline-first PWA · IndexedDB + SM-2</p>
            </div>
            <div className="flex w-full items-center justify-between gap-4 text-right font-mono text-xs md:w-auto md:justify-end">
              <button
                type="button"
                onClick={onToggleMotion}
                className="md:hidden underline underline-offset-4 cursor-pointer"
              >
                (Motion: {motionEnabled ? 'on' : 'off'})
              </button>
              <div className="tabular-nums">
                <p className="font-semibold">11/11 SARVAM</p>
                <p className="text-ink-muted">
                  {streakDays}D STREAK · {dueCardsCount} DUE
                </p>
              </div>
            </div>
          </div>

          {/* GIANT KINETIC SQUARE-PIXEL CENTERPIECE with scroll drift */}
          <div
            className="my-4 sm:my-6"
            style={
              motionEnabled
                ? {
                    transform: `translateY(${Math.min(24, scrollOffset * 0.08)}px)`,
                    transition: 'transform 100ms linear',
                  }
                : undefined
            }
          >
            <KineticPixelGlyphs
              text={giantDisplay}
              motionEnabled={motionEnabled}
              caption={giantCaption}
            />
            <div className="mt-1 flex items-center justify-between font-mono text-[11px] uppercase tracking-wide text-ink">
              <span>{giantCaption}</span>
              <span className="hidden sm:inline">(Move cursor across glyphs · click to scatter)</span>
            </div>
          </div>

          {/* Asymmetric bottom-pinned Swiss poster thesis with scroll offset */}
          <div className="mt-6 flex flex-col justify-between gap-6 border-t border-ink pt-5 lg:flex-row lg:items-end">
            <div className="flex flex-wrap items-center gap-2">
              <button
                type="button"
                onClick={() => onOpenDojo(activeChapter.id)}
                className="poster-btn-ink inline-flex items-center gap-2 px-5 py-2.5 font-mono text-xs uppercase tracking-wide whitespace-nowrap cursor-pointer"
              >
                <span>Open 60s Feynman Dojo</span>
                <ArrowRight className="h-3.5 w-3.5" aria-hidden="true" />
              </button>
              <button
                type="button"
                onClick={onGoIngest}
                className="poster-btn-ghost px-5 py-2.5 font-mono text-xs uppercase tracking-wide whitespace-nowrap cursor-pointer"
              >
                Scan / Import
              </button>
            </div>

            <h1
              style={
                motionEnabled
                  ? {
                      transform: `translateX(${-scrollOffset * 0.14}px)`,
                      transition: 'transform 120ms linear',
                    }
                  : undefined
              }
              className="max-w-2xl text-right font-display text-[clamp(1.35rem,2.6vw,2.15rem)] font-medium leading-[1.14] tracking-[-0.02em] text-ink"
            >
              Turn dense book chapters into ideas you can listen to, map, and teach back in 60 seconds.
            </h1>
          </div>
        </div>
      </section>

      {/* Thin stark black marquee strip (hover pauses) */}
      <KineticMarquee
        direction="left"
        variant="ink"
        items={[
          'DOCUMENT AI',
          'SARVAM 105B',
          'TOKEN FACTORY',
          'MAYURA TRANSLATE',
          'BULBUL TTS',
          'CONTENT STUDIO',
          'SAARAS STT',
          'DICTATE',
          'VOICE AGENTS',
          'SARVAM PRISM',
          'INDUS COWORK',
        ]}
      />

      {/* BAND 1.5: PARAKH-STYLE 3-STEP INTERACTIVE TEASER (No sign-in, instant AHA) */}
      <InteractiveTeaserStrip
        onOpenDojo={() => onOpenDojo(activeChapter.id)}
        onGoIngest={onGoIngest}
      />

      {/* BAND 2: FULL-BLEED COLOR FLIP — BONE PAPER INTERACTIVE WORKBENCH */}
      <section className="border-b border-ink bg-bone">
        <div className="mx-auto grid max-w-[1440px] grid-cols-1 lg:grid-cols-12">
          {/* LEFT RAIL: Stark Book Switcher Index */}
          <div className="border-b border-ink p-4 sm:p-6 lg:col-span-4 lg:border-b-0 lg:border-r">
            <p className="font-mono text-[11px] font-semibold uppercase tracking-wider text-ink-muted">
              (01 / Active book selector)
            </p>
            <KineticReveal motionEnabled={motionEnabled} delayMs={60}>
              <div className="mt-4 divide-y divide-ink border border-ink bg-surface" role="listbox" aria-label="Choose a book to explore">
                {chapters.slice(0, 3).map((ch, idx) => {
                  const selected = ch.id === activeChapter.id;
                  return (
                    <button
                      key={ch.id}
                      type="button"
                      role="option"
                      aria-selected={selected}
                      onClick={() => handleSwitchChapter(ch.id)}
                      className={`poster-invert-hover group flex w-full items-center gap-3 p-3 text-left cursor-pointer transition-transform duration-150 hover:translate-x-1 ${
                        selected
                          ? 'bg-ink text-poster'
                          : 'bg-surface text-ink hover:bg-poster'
                      }`}
                    >
                      <span className="font-mono text-xs font-semibold tabular-nums opacity-70 shrink-0">
                        0{idx + 1}
                      </span>
                      <div className="h-11 w-9 shrink-0 overflow-hidden border border-current bg-stone-soft">
                        {ch.coverImage ? (
                          <img
                            src={ch.coverImage}
                            alt=""
                            referrerPolicy="no-referrer"
                            className="h-full w-full object-cover transition-transform duration-300 group-hover:scale-110"
                          />
                        ) : (
                          <div className="flex h-full w-full items-center justify-center">
                            <BookOpen className="h-4 w-4" />
                          </div>
                        )}
                      </div>
                      <div className="min-w-0 flex-1">
                        <p className="truncate text-sm font-bold">
                          <PixelScrambleText text={ch.bookTitle} motionEnabled={motionEnabled} />
                        </p>
                        <p className={`truncate text-xs ${selected ? 'text-bone/80' : 'text-ink-muted'}`}>
                          {ch.chapterTitle}
                        </p>
                      </div>
                      <span className="font-mono text-[11px] tabular-nums shrink-0">
                        {ch.readingMinutes}m
                      </span>
                    </button>
                  );
                })}
              </div>
            </KineticReveal>

            <div className="mt-5 flex items-center justify-between border border-ink bg-poster p-3.5">
              <div>
                <p className="font-mono text-[10px] font-semibold uppercase tracking-wide text-ink">
                  Interactive recall
                </p>
                <p className="mt-0.5 text-xs text-ink-muted">
                  Toggle concepts or flip cards to shift live score.
                </p>
              </div>
              <LiveRecallRing percent={liveConfidencePct} size={46} />
            </div>
          </div>

          {/* RIGHT WORKBENCH: Mode Tabs + Live Sandbox Canvas */}
          <div className="p-4 sm:p-6 lg:col-span-8">
            <div className="flex flex-wrap items-center justify-between gap-3 border-b border-ink pb-4">
              <div
                className="flex flex-wrap items-center gap-1"
                role="tablist"
                aria-label="Interactive preview modes"
              >
                {(
                  [
                    { id: 'concepts', label: 'Concept Map', icon: Network },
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
                      onClick={() => setTab(item.id)}
                      className={`inline-flex items-center gap-1.5 border border-ink px-3 py-1.5 font-mono text-[11px] font-semibold uppercase whitespace-nowrap cursor-pointer transition-colors ${
                        active
                          ? 'bg-ink text-poster'
                          : 'bg-surface text-ink hover:bg-poster'
                      }`}
                    >
                      <Icon className="h-3.5 w-3.5" aria-hidden="true" />
                      <span>{item.label}</span>
                    </button>
                  );
                })}
              </div>

              <span className="font-mono text-[11px] uppercase text-ink-muted">
                {activeChapter.bookTitle} · {activeChapter.readingMinutes}m
              </span>
            </div>

            <div className="mt-5 kinetic-enter" key={`${activeChapter.id}-${tab}`}>
              {tab === 'concepts' && (
                <InteractiveConceptGraph
                  centerTitle={activeChapter.bookTitle}
                  concepts={activeChapter.keyConcepts}
                  statuses={conceptStatuses}
                  motionEnabled={motionEnabled}
                  onCycleStatus={handleCycleConceptStatus}
                  onJumpToDojo={() => onOpenDojo(activeChapter.id)}
                />
              )}

              {tab === 'quiz' && activeQuizCard && (
                <div className="perspective-1200">
                  <div
                    className={`transform-style-3d relative min-h-[256px] w-full ${
                      quizFlipped ? 'rotate-y-180' : ''
                    }`}
                  >
                    <div className="backface-hidden swiss-grid-bg flex min-h-[256px] w-full flex-col justify-between border border-ink bg-surface p-6">
                      <span className="font-mono text-[11px] font-semibold uppercase tracking-wide text-vermilion">
                        ({activeQuizCard.conceptTerm} · Click to reveal)
                      </span>
                      <p className="my-4 text-center font-display text-2xl font-bold leading-snug text-ink">
                        {activeQuizCard.front}
                      </p>
                      <button
                        type="button"
                        onClick={() => setQuizFlipped(true)}
                        className="poster-btn-ink inline-flex items-center gap-2 self-center px-5 py-2 font-mono text-xs uppercase cursor-pointer"
                      >
                        <RotateCw className="h-3.5 w-3.5" aria-hidden="true" />
                        <span>Reveal answer</span>
                      </button>
                    </div>

                    <div className="backface-hidden rotate-y-180 absolute inset-0 flex min-h-[256px] w-full flex-col justify-between border border-ink bg-poster p-6">
                      <span className="font-mono text-[11px] font-semibold uppercase tracking-wide text-ink">
                        (Answer)
                      </span>
                      <p className="my-4 text-center text-base font-semibold leading-relaxed text-ink">
                        {activeQuizCard.back}
                      </p>
                      <div className="flex items-center justify-center gap-2">
                        <button
                          type="button"
                          onClick={() => setQuizFlipped(false)}
                          className="poster-btn-ghost px-4 py-1.5 font-mono text-xs uppercase cursor-pointer"
                        >
                          Flip back
                        </button>
                        <button
                          type="button"
                          onClick={() => {
                            setQuizFlipped(false);
                            setQuizIndex((i) => i + 1);
                          }}
                          className="poster-btn-ink px-4 py-1.5 font-mono text-xs uppercase cursor-pointer"
                        >
                          Next card →
                        </button>
                      </div>
                    </div>
                  </div>
                </div>
              )}
            </div>
          </div>
        </div>
      </section>

      {/* Reverse scrolling ticker showcasing all 10 official Indian languages + Hinglish & English */}
      <KineticMarquee
        direction="right"
        variant="vermilion"
        items={[
          'हिन्दी HINDI',
          'HINGLISH',
          'বাংলা BENGALI',
          'தமிழ் TAMIL',
          'తెలుగు TELUGU',
          'मराठी MARATHI',
          'ગુજરાતી GUJARATI',
          'ಕನ್ನಡ KANNADA',
          'മലയാളം MALAYALAM',
          'ਪੰਜਾਬੀ PUNJABI',
          'ଓଡ଼ିଆ ODIA',
          'ENGLISH',
        ]}
      />
    </>
  );
}
