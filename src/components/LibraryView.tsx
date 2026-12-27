import { ArrowUpRight, BookOpen, Download, Headphones, Plus, Search, Upload } from 'lucide-react';
import { useMemo, useRef, useState } from 'react';
import { getDueCards } from '../lib/sm2';
import type { Chapter, Flashcard, LanguageCode } from '../types';
import { SUPPORTED_LANGUAGES } from '../types';
import { LiveRecallRing } from './LiveRecallRing';
import { PWAInstallButton } from './PWAInstallButton';

interface LibraryViewProps {
  chapters: Chapter[];
  flashcards: Flashcard[];
  pendingSyncCount: number;
  isOnline: boolean;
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
    <div className="mx-auto max-w-6xl px-4 py-12 sm:px-6">
      <div className="flex flex-col gap-5 md:flex-row md:items-end md:justify-between">
        <div>
          <h2 className="font-display text-3xl font-semibold tracking-tight text-ink">
            Your Reading Shelf
          </h2>
          <p className="mt-1 text-sm text-ink-muted">
            Every chapter pack, audio brief, and review card stays saved on your device for offline study.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <PWAInstallButton compact />
          <button
            type="button"
            onClick={onExportBackup}
            className="studio-btn-secondary inline-flex items-center gap-1.5 px-4 py-2 text-xs whitespace-nowrap shrink-0 cursor-pointer"
          >
            <Download className="h-3.5 w-3.5" aria-hidden="true" />
            <span>Export JSON</span>
          </button>
          <button
            type="button"
            onClick={() => importInputRef.current?.click()}
            className="studio-btn-secondary inline-flex items-center gap-1.5 px-4 py-2 text-xs whitespace-nowrap shrink-0 cursor-pointer"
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

      {/* Filter & search bar */}
      <div className="mt-6 flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <div className="relative w-full sm:max-w-sm">
          <Search
            className="pointer-events-none absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-ink-subtle"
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
            className="w-full rounded-full border-[1.5px] border-line bg-surface py-2 pl-10 pr-4 text-sm text-ink placeholder:text-ink-subtle focus:border-ink"
          />
        </div>

        <div
          className="flex flex-wrap items-center gap-1 rounded-full border border-line bg-stone-soft p-1"
          role="group"
          aria-label="Filter by language"
        >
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
                className={`rounded-full px-3.5 py-1 text-xs font-semibold transition-all whitespace-nowrap shrink-0 cursor-pointer ${
                  active
                    ? 'bg-ink text-white shadow-xs'
                    : 'text-ink-muted hover:text-ink'
                }`}
              >
                {label}
              </button>
            );
          })}
        </div>
      </div>

      {(!isOnline || pendingSyncCount > 0) && (
        <div className="mt-5 rounded-xl border-[1.5px] border-saffron/60 bg-saffron-soft px-4 py-3 text-sm font-medium text-ink">
          {!isOnline
            ? 'Offline mode active — saved chapters, flashcards, and local Feynman scoring remain ready.'
            : `${pendingSyncCount} offline recap${pendingSyncCount === 1 ? '' : 's'} queued for Sarvam Prism sync.`}
        </div>
      )}

      {/* Book Chapter Cards */}
      {filtered.length === 0 ? (
        <div className="studio-card-soft mt-8 p-12 text-center">
          <BookOpen className="mx-auto h-9 w-9 text-ink-subtle" aria-hidden="true" />
          <h3 className="mt-3 font-display text-xl font-semibold text-ink">No matching chapters</h3>
          <p className="mt-1 text-sm text-ink-muted">
            Clear your search or scan a fresh chapter to begin.
          </p>
          <button
            type="button"
            onClick={onGoIngest}
            className="studio-btn-primary mt-5 inline-flex items-center gap-2 px-5 py-2.5 text-sm cursor-pointer"
          >
            <Plus className="h-4 w-4" aria-hidden="true" />
            <span>Import chapter</span>
          </button>
        </div>
      ) : (
        <div className="mt-7 grid grid-cols-1 gap-6 md:grid-cols-2 lg:grid-cols-3">
          {filtered.map((chapter) => {
            const chapterCards = flashcards.filter((f) => f.chapterId === chapter.id);
            const dueCount = getDueCards(chapterCards).length;
            const langNames = Object.keys(chapter.translations)
              .map((code) => SUPPORTED_LANGUAGES.find((l) => l.code === code)?.label ?? code)
              .slice(0, 3)
              .join(' · ');
            const hasCover = Boolean(chapter.coverImage) && !failedImages[chapter.id];

            return (
              <article
                key={chapter.id}
                className="studio-card studio-card-interactive flex h-full flex-col overflow-hidden"
              >
                <div className="relative h-44 w-full overflow-hidden border-b-[1.5px] border-ink bg-stone-soft">
                  {hasCover ? (
                    <img
                      src={chapter.coverImage}
                      alt={`${chapter.bookTitle} cover illustration`}
                      referrerPolicy="no-referrer"
                      onError={() =>
                        setFailedImages((prev) => ({ ...prev, [chapter.id]: true }))
                      }
                      className="h-full w-full object-cover transition-transform duration-500 hover:scale-[1.03]"
                    />
                  ) : (
                    <div className="paper-dot-grid flex h-full w-full flex-col items-center justify-center bg-gradient-to-br from-stone-soft to-[#E8E4D8] p-6 text-center">
                      <BookOpen className="h-8 w-8 text-saffron" aria-hidden="true" />
                      <span className="mt-2 font-display text-base font-semibold text-ink">
                        {chapter.bookTitle}
                      </span>
                    </div>
                  )}
                </div>

                <div className="flex flex-1 flex-col p-5">
                  <div className="flex items-start justify-between gap-3">
                    <div className="min-w-0">
                      <p className="text-xs font-medium text-ink-muted">
                        {chapter.bookTitle} · {chapter.author}
                      </p>
                      <h3 className="mt-1 font-display text-lg font-semibold leading-snug text-ink">
                        {chapter.chapterTitle}
                      </h3>
                    </div>
                    <div className="shrink-0">
                      <LiveRecallRing percent={chapter.bestMastery} size={44} strokeWidth={4.5} />
                    </div>
                  </div>

                  <p className="mt-2.5 text-xs text-ink-subtle">
                    {chapter.readingMinutes} min · {langNames}
                  </p>

                  <div className="mt-auto flex items-center gap-2 pt-5">
                    <button
                      type="button"
                      onClick={() => onOpenChapter(chapter.id)}
                      className="studio-btn-dark inline-flex flex-1 items-center justify-center gap-1.5 px-4 py-2 text-xs whitespace-nowrap cursor-pointer"
                    >
                      <Headphones className="h-3.5 w-3.5" aria-hidden="true" />
                      <span>Open Dojo</span>
                    </button>
                    <button
                      type="button"
                      onClick={() => onOpenFlashcards(chapter.id)}
                      className="studio-btn-secondary inline-flex items-center justify-center gap-1 px-3.5 py-2 text-xs whitespace-nowrap shrink-0 cursor-pointer tabular-nums"
                    >
                      <span>{dueCount > 0 ? `${dueCount} due` : 'Review'}</span>
                      <ArrowUpRight className="h-3.5 w-3.5" aria-hidden="true" />
                    </button>
                  </div>
                </div>
              </article>
            );
          })}
        </div>
      )}
    </div>
  );
}
