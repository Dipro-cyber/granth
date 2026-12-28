import { ArrowUpRight, BookOpen, Download, Headphones, Plus, Search, Upload } from 'lucide-react';
import { useMemo, useRef, useState } from 'react';
import { getDueCards } from '../lib/sm2';
import type { Chapter, Flashcard, LanguageCode } from '../types';
import { SUPPORTED_LANGUAGES } from '../types';
import { KineticReveal, PixelScrambleText } from './KineticPrimitives';
import { LiveRecallRing } from './LiveRecallRing';
import { PWAInstallButton } from './PWAInstallButton';

interface LibraryViewProps {
  chapters: Chapter[];
  flashcards: Flashcard[];
  pendingSyncCount: number;
  isOnline: boolean;
  motionEnabled?: boolean;
  onOpenChapter: (chapterId: string) => void;
  onOpenFlashcards: (chapterId?: string) => void;
  onGoIngest: () => void;
  onExportBackup: () => void;
  onImportBackup: (jsonText: string) => void;
}

export function LibraryView({
  chapters,
  flashcards,
  pendingSyncCount,
  isOnline,
  motionEnabled = true,
  onOpenChapter,
  onOpenFlashcards,
  onGoIngest,
  onExportBackup,
  onImportBackup,
}: LibraryViewProps) {
  const [query, setQuery] = useState('');
  const [langFilter, setLangFilter] = useState<'all' | LanguageCode>('all');
  const [failedImages, setFailedImages] = useState<Record<string, boolean>>({});
  const importInputRef = useRef<HTMLInputElement | null>(null);

  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase();
    return chapters.filter((ch) => {
      const matchesQuery =
        !q ||
        ch.bookTitle.toLowerCase().includes(q) ||
        ch.chapterTitle.toLowerCase().includes(q) ||
        ch.author.toLowerCase().includes(q);
      const matchesLang = langFilter === 'all' || Boolean(ch.translations[langFilter]);
      return matchesQuery && matchesLang;
    });
  }, [chapters, query, langFilter]);

  const handleImportFile = async (file: File | undefined) => {
    if (!file) return;
    const text = await file.text();
    onImportBackup(text);
    if (importInputRef.current) importInputRef.current.value = '';
  };

  return (
    <section className="mx-auto max-w-[1440px] px-4 py-12 sm:px-6">
      <KineticReveal motionEnabled={motionEnabled}>
        <div className="flex flex-col gap-5 border-b border-ink pb-6 md:flex-row md:items-end md:justify-between">
          <div>
            <p className="font-mono text-[11px] font-semibold uppercase tracking-wider text-vermilion">
              (02 / Reading Shelf · Offline Index)
            </p>
            <h2 className="mt-1.5 font-display text-3xl sm:text-4xl font-bold tracking-tight text-ink">
              <PixelScrambleText text="Saved Chapters & Decks" motionEnabled={motionEnabled} />
            </h2>
          </div>

        <div className="flex flex-wrap items-center gap-2">
          <PWAInstallButton compact />
          <button
            type="button"
            onClick={onExportBackup}
            className="poster-btn-ghost inline-flex items-center gap-1.5 px-3.5 py-2 font-mono text-[11px] uppercase whitespace-nowrap shrink-0 cursor-pointer"
          >
            <Download className="h-3.5 w-3.5" aria-hidden="true" />
            <span>Export JSON</span>
          </button>
          <button
            type="button"
            onClick={() => importInputRef.current?.click()}
            className="poster-btn-ghost inline-flex items-center gap-1.5 px-3.5 py-2 font-mono text-[11px] uppercase whitespace-nowrap shrink-0 cursor-pointer"
          >
            <Upload className="h-3.5 w-3.5" aria-hidden="true" />
            <span>Restore</span>
          </button>
          <input
            ref={importInputRef}
            type="file"
            accept="application/json"
            className="sr-only"
            aria-label="Restore library backup JSON"
            onChange={(e) => void handleImportFile(e.target.files?.[0])}
          />
        </div>
        </div>
      </KineticReveal>

      {/* Flat hairline search & language brackets */}
      <div className="mt-6 flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <div className="relative w-full sm:max-w-sm">
          <Search
            className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-ink-subtle"
            aria-hidden="true"
          />
          <label htmlFor="library-search" className="sr-only">
            Search books or chapters
          </label>
          <input
            id="library-search"
            type="search"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder="Filter by book, author, or concept…"
            className="w-full border border-ink bg-surface py-2 pl-9 pr-3 text-sm text-ink placeholder:text-ink-subtle"
          />
        </div>

        <div className="flex flex-wrap items-center gap-1" role="group" aria-label="Filter by language">
          {(['all', 'en-IN', 'hinglish', 'hi-IN'] as const).map((code) => {
            const active = langFilter === code;
            const label =
              code === 'all'
                ? 'All'
                : SUPPORTED_LANGUAGES.find((l) => l.code === code)?.label ?? code;
            return (
              <button
                key={code}
                type="button"
                onClick={() => setLangFilter(code)}
                className={`border border-ink px-3 py-1.5 font-mono text-[11px] font-semibold uppercase whitespace-nowrap shrink-0 cursor-pointer transition-colors ${
                  active
                    ? 'bg-ink text-poster'
                    : 'bg-surface text-ink hover:bg-poster'
                }`}
              >
                {label}
              </button>
            );
          })}
        </div>
      </div>

      {(!isOnline || pendingSyncCount > 0) && (
        <div className="mt-5 border border-ink bg-poster px-4 py-3 font-mono text-xs font-semibold text-ink">
          {!isOnline
            ? '[OFFLINE MODE] Saved chapters, flashcards, and local Feynman scoring remain active.'
            : `[SYNC QUEUE] ${pendingSyncCount} offline recap${pendingSyncCount === 1 ? '' : 's'} queued for Sarvam Prism.`}
        </div>
      )}

      {filtered.length === 0 ? (
        <div className="mt-8 border border-ink bg-surface p-12 text-center">
          <BookOpen className="mx-auto h-9 w-9 text-ink" aria-hidden="true" />
          <h3 className="mt-3 font-display text-xl font-bold text-ink">No matching chapters</h3>
          <p className="mt-1 text-sm text-ink-muted">
            Clear your search or scan a fresh chapter to begin.
          </p>
          <button
            type="button"
            onClick={onGoIngest}
            className="poster-btn-vermilion mt-5 inline-flex items-center gap-2 px-5 py-2.5 font-mono text-xs uppercase cursor-pointer"
          >
            <Plus className="h-4 w-4" aria-hidden="true" />
            <span>Import chapter</span>
          </button>
        </div>
      ) : (
        <div
          key={`${langFilter}-${filtered.length}`}
          className="mt-7 grid grid-cols-1 gap-0 border-l border-t border-ink md:grid-cols-2 lg:grid-cols-3"
        >
          {filtered.map((chapter, idx) => {
            const chapterCards = flashcards.filter((f) => f.chapterId === chapter.id);
            const dueCount = getDueCards(chapterCards).length;
            const langNames = Object.keys(chapter.translations)
              .map((code) => SUPPORTED_LANGUAGES.find((l) => l.code === code)?.label ?? code)
              .slice(0, 3)
              .join(' / ');
            const hasCover = Boolean(chapter.coverImage) && !failedImages[chapter.id];

            return (
              <KineticReveal
                key={chapter.id}
                motionEnabled={motionEnabled}
                delayMs={idx * 80}
                className="flex h-full"
              >
                <article className="group flex h-full w-full flex-col border-b border-r border-ink bg-surface transition-colors duration-150 hover:bg-bone">
                  <div className="relative h-44 w-full overflow-hidden border-b border-ink bg-stone-soft">
                    {hasCover ? (
                      <img
                        src={chapter.coverImage}
                        alt={`${chapter.bookTitle} cover illustration`}
                        referrerPolicy="no-referrer"
                        onError={() =>
                          setFailedImages((prev) => ({ ...prev, [chapter.id]: true }))
                        }
                        className="h-full w-full object-cover transition-transform duration-500 group-hover:scale-[1.06]"
                      />
                    ) : (
                      <div className="swiss-grid-bg flex h-full w-full flex-col items-center justify-center bg-poster p-6 text-center">
                        <span className="font-pixel text-2xl font-bold text-ink">
                          0{idx + 1}
                        </span>
                        <span className="mt-1 font-display text-base font-bold text-ink">
                          {chapter.bookTitle}
                        </span>
                      </div>
                    )}

                    {/* Kinetic square-pixel corner accent mosaic on hover */}
                    {motionEnabled && (
                      <div
                        aria-hidden="true"
                        className="pointer-events-none absolute inset-0 grid grid-cols-6 grid-rows-3 p-2 gap-1"
                      >
                        {Array.from({ length: 18 }).map((_, tileIdx) => {
                          const isCorner =
                            tileIdx === 0 ||
                            tileIdx === 1 ||
                            tileIdx === 5 ||
                            tileIdx === 6 ||
                            tileIdx === 12 ||
                            tileIdx === 16 ||
                            tileIdx === 17;
                          return (
                            <span
                              key={tileIdx}
                              style={{ transitionDelay: `${(tileIdx % 6) * 24 + Math.floor(tileIdx / 6) * 30}ms` }}
                              className={
                                isCorner
                                  ? 'pixel-cell-tile block border border-ink bg-poster/85'
                                  : 'block'
                              }
                            />
                          );
                        })}
                      </div>
                    )}

                    <span
                      aria-hidden="true"
                      className="pointer-events-none absolute bottom-2 right-2 border border-ink bg-ink px-2 py-0.5 font-mono text-[10px] font-bold uppercase text-poster transition-transform duration-200 group-hover:-translate-y-0.5"
                    >
                      0{idx + 1} / {chapter.readingMinutes}M
                    </span>
                  </div>

                  <div className="flex flex-1 flex-col p-5">
                    <div className="flex items-start justify-between gap-3">
                      <div className="min-w-0">
                        <p className="font-mono text-[10px] font-semibold uppercase tracking-wide text-ink-muted">
                          0{idx + 1} · {chapter.bookTitle} · {chapter.author}
                        </p>
                        <h3 className="mt-1 font-display text-lg font-bold leading-snug text-ink">
                          <PixelScrambleText text={chapter.chapterTitle} motionEnabled={motionEnabled} />
                        </h3>
                      </div>
                      <LiveRecallRing percent={chapter.bestMastery} size={44} />
                    </div>

                    <p className="mt-3 font-mono text-[11px] uppercase text-ink-subtle">
                      {chapter.readingMinutes} min · {langNames}
                    </p>

                    <div className="mt-auto flex items-center gap-2 pt-5">
                      <button
                        type="button"
                        onClick={() => onOpenChapter(chapter.id)}
                        className="poster-btn-ink poster-snap-hover inline-flex flex-1 items-center justify-center gap-1.5 px-4 py-2 font-mono text-[11px] uppercase whitespace-nowrap cursor-pointer"
                      >
                        <Headphones className="h-3.5 w-3.5" aria-hidden="true" />
                        <span>Open Dojo</span>
                      </button>
                      <button
                        type="button"
                        onClick={() => onOpenFlashcards(chapter.id)}
                        className="poster-btn-ghost poster-snap-hover inline-flex items-center justify-center gap-1 px-3.5 py-2 font-mono text-[11px] uppercase whitespace-nowrap shrink-0 cursor-pointer tabular-nums"
                      >
                        <span>{dueCount > 0 ? `${dueCount} due` : 'Review'}</span>
                        <ArrowUpRight className="h-3.5 w-3.5" aria-hidden="true" />
                      </button>
                    </div>
                  </div>
                </article>
              </KineticReveal>
            );
          })}
        </div>
      )}
    </section>
  );
}
