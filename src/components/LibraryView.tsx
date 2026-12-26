import { ArrowRight, BookOpen, Download, Headphones, Plus, Search, Upload } from 'lucide-react';
import { useMemo, useRef, useState } from 'react';
import { getDueCards } from '../lib/sm2';
import type { Chapter, Flashcard, LanguageCode } from '../types';
import { SUPPORTED_LANGUAGES } from '../types';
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
      {/* Section heading + offline toolbar */}
      <div className="flex flex-col gap-6 md:flex-row md:items-end md:justify-between">
        <div>
          <h2 className="text-3xl font-bold tracking-tight text-ink">
            Your Reading Shelf
          </h2>
          <p className="mt-1.5 text-sm text-ink-muted">
            Every chapter pack is saved locally in your browser for offline listening, recaps, and flashcards.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2.5">
          <PWAInstallButton compact />
          <button
            type="button"
            onClick={onExportBackup}
            className="inline-flex items-center gap-1.5 rounded-full border-2 border-ink bg-white px-4 py-2 text-sm font-medium text-ink hover:bg-canvas whitespace-nowrap shrink-0 cursor-pointer"
          >
            <Download className="h-4 w-4" aria-hidden="true" />
            <span>Export backup</span>
          </button>
          <button
            type="button"
            onClick={() => importInputRef.current?.click()}
            className="inline-flex items-center gap-1.5 rounded-full border-2 border-ink bg-white px-4 py-2 text-sm font-medium text-ink hover:bg-canvas whitespace-nowrap shrink-0 cursor-pointer"
          >
            <Upload className="h-4 w-4" aria-hidden="true" />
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

      {/* Search & language filter bar */}
      <div className="mt-7 flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
        <div className="relative w-full sm:max-w-sm">
          <Search
            className="pointer-events-none absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-ink-muted"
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
            placeholder="Search books, authors, chapters…"
            className="w-full rounded-[6px] border-2 border-ink bg-white py-2.5 pl-10 pr-4 text-sm text-ink placeholder:text-ink-muted/70 shadow-[2px_2px_0px_#131313]"
          />
        </div>

        <div className="flex flex-wrap items-center gap-1.5" role="group" aria-label="Filter by language">
          {(['all', 'en-IN', 'hinglish', 'hi-IN'] as const).map((code) => {
            const active = langFilter === code;
            const label =
              code === 'all'
                ? 'All languages'
                : SUPPORTED_LANGUAGES.find((l) => l.code === code)?.label ?? code;
            return (
              <button
                key={code}
                type="button"
                onClick={() => setLangFilter(code)}
                className={`rounded-md px-3 py-1.5 text-sm font-medium transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                  active
                    ? 'border-2 border-ink bg-indigo-deep text-[#FBFAFA]'
                    : 'border-2 border-transparent text-ink-muted hover:border-ink/25 hover:text-ink'
                }`}
              >
                {label}
              </button>
            );
          })}
        </div>
      </div>

      {/* Pending offline sync banner (only shown when offline or queued) */}
      {(!isOnline || pendingSyncCount > 0) && (
        <div className="neo-card-peach mt-6 flex flex-wrap items-center justify-between gap-3 px-5 py-3.5 text-sm text-ink">
          <p className="font-medium">
            {!isOnline
              ? 'Offline mode active — all saved chapters, flashcards, and local Feynman scoring remain available.'
              : `${pendingSyncCount} offline recap${pendingSyncCount === 1 ? '' : 's'} queued for Sarvam Prism re-scoring.`}
          </p>
        </div>
      )}

      {/* Book Chapter Grid */}
      {filtered.length === 0 ? (
        <div className="neo-card mt-8 p-10 text-center">
          <BookOpen className="mx-auto h-10 w-10 text-ink-muted" aria-hidden="true" />
          <h3 className="mt-3 text-lg font-bold text-ink">No matching chapters</h3>
          <p className="mt-1 text-sm text-ink-muted">
            Clear your search filter or import a new book chapter to start practicing.
          </p>
          <button
            type="button"
            onClick={onGoIngest}
            className="neo-btn-primary mt-5 inline-flex items-center gap-2 px-5 py-2.5 text-sm cursor-pointer"
          >
            <Plus className="h-4 w-4" aria-hidden="true" />
            <span>Add chapter</span>
          </button>
        </div>
      ) : (
        <div className="mt-8 grid grid-cols-1 gap-6 md:grid-cols-2 lg:grid-cols-3">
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
                className="neo-card neo-card-interactive flex h-full flex-col overflow-hidden"
              >
                <div className="relative h-48 w-full overflow-hidden border-b-2 border-ink bg-indigo-deep">
                  {hasCover ? (
                    <img
                      src={chapter.coverImage}
                      alt={`${chapter.bookTitle} cover illustration`}
                      referrerPolicy="no-referrer"
                      onError={() =>
                        setFailedImages((prev) => ({ ...prev, [chapter.id]: true }))
                      }
                      className="h-full w-full object-cover"
                    />
                  ) : (
                    <div className="flex h-full w-full flex-col items-center justify-center bg-gradient-to-br from-indigo-deep to-cobalt-accent p-6 text-center text-[#FBFAFA]">
                      <BookOpen className="h-9 w-9 text-saffron" aria-hidden="true" />
                      <span className="mt-2 font-pixel text-xs tracking-wide text-[#D7DAF2]">
                        {chapter.bookTitle.slice(0, 18)}
                      </span>
                    </div>
                  )}
                </div>

                <div className="flex flex-1 flex-col p-5">
                  <p className="text-xs font-medium text-ink-muted">
                    {chapter.bookTitle} · {chapter.author}
                  </p>
                  <h3 className="mt-1.5 text-lg font-bold leading-snug text-ink">
                    {chapter.chapterTitle}
                  </h3>
                  <p className="mt-2 text-xs text-ink-muted">
                    {chapter.readingMinutes} min read · {langNames}
                  </p>

                  <div className="mt-5">
                    <div className="flex items-center justify-between text-xs font-medium">
                      <span className="text-ink-muted">Best recall score</span>
                      <span className="font-mono font-semibold text-ink tabular-nums">
                        {chapter.bestMastery}%
                      </span>
                    </div>
                    <div className="mt-1.5 h-2.5 w-full overflow-hidden rounded-[3px] border border-ink bg-canvas">
                      <div
                        className={`h-full transition-all duration-300 ${
                          chapter.bestMastery >= 75
                            ? 'bg-emerald-ok'
                            : chapter.bestMastery >= 40
                            ? 'bg-saffron'
                            : 'bg-cobalt-accent'
                        }`}
                        style={{ width: `${Math.max(4, chapter.bestMastery)}%` }}
                      />
                    </div>
                  </div>

                  <div className="mt-5 flex items-center gap-2 pt-3 border-t border-ink/10 mt-auto">
                    <button
                      type="button"
                      onClick={() => onOpenChapter(chapter.id)}
                      className="neo-btn-primary inline-flex flex-1 items-center justify-center gap-1.5 px-4 py-2 text-sm whitespace-nowrap cursor-pointer"
                    >
                      <Headphones className="h-4 w-4" aria-hidden="true" />
                      <span>Open Dojo</span>
                    </button>
                    <button
                      type="button"
                      onClick={() => onOpenFlashcards(chapter.id)}
                      className="neo-btn-secondary inline-flex items-center justify-center px-3.5 py-2 text-sm whitespace-nowrap shrink-0 cursor-pointer tabular-nums"
                    >
                      {dueCount > 0 ? `${dueCount} due` : 'Review'}
                    </button>
                  </div>
                </div>
              </article>
            );
          })}

          {/* Add New Chapter Banner echoing the wide Beta Testers card */}
          <article className="neo-card-peach md:col-span-2 lg:col-span-3 flex flex-col items-start justify-between gap-5 p-6 sm:flex-row sm:items-center sm:p-7">
            <div className="max-w-2xl">
              <p className="font-pixel text-xs text-saffron">
                Document AI · Early Offline Mode
              </p>
              <h3 className="mt-2 text-xl font-bold text-ink">
                Scan a Book Page or Paste Notes
              </h3>
              <p className="mt-1.5 text-sm leading-relaxed text-ink-muted">
                Upload a photo, PDF, or text excerpt. Granth extracts key ideas, builds a
                vernacular audio script, and creates spaced-repetition flashcards right away.
              </p>
            </div>
            <button
              type="button"
              onClick={onGoIngest}
              className="neo-btn-primary inline-flex items-center gap-2 px-6 py-3 text-sm whitespace-nowrap shrink-0 cursor-pointer"
            >
              <span>Import chapter</span>
              <ArrowRight className="h-4 w-4" aria-hidden="true" />
            </button>
          </article>
        </div>
      )}

      {/* How It Works 3-step strip echoing the hackathon "How to join" band */}
      <section className="mt-16">
        <h2 className="text-2xl font-bold tracking-tight text-ink">
          How the Retention Loop Works
        </h2>
        <p className="mt-1 text-sm text-ink-muted">
          Three focused steps designed to turn passive reading into durable recall.
        </p>

        <div className="mt-6 grid grid-cols-1 gap-6 md:grid-cols-3">
          <div className="neo-card p-6">
            <p className="font-pixel text-xs text-saffron">Step 1</p>
            <h3 className="mt-2 text-lg font-bold text-ink">Scan &amp; Listen</h3>
            <p className="mt-2 text-sm leading-relaxed text-ink-muted">
              Parse chapter pages with Document AI, summarize with Sarvam 105B, translate via
              Mayura, and listen offline using cached Bulbul audio.
            </p>
          </div>
          <div className="neo-card p-6">
            <p className="font-pixel text-xs text-saffron">Step 2</p>
            <h3 className="mt-2 text-lg font-bold text-ink">Explain It Back</h3>
            <p className="mt-2 text-sm leading-relaxed text-ink-muted">
              Hit record for a 60-second Feynman recap in English, Hinglish, or your mother tongue
              transcribed cleanly with Saaras.
            </p>
          </div>
          <div className="neo-card p-6">
            <p className="font-pixel text-xs text-saffron">Step 3</p>
            <h3 className="mt-2 text-lg font-bold text-ink">Score &amp; Space</h3>
            <p className="mt-2 text-sm leading-relaxed text-ink-muted">
              Get calibrated probability scores from Sarvam Prism, capture missed ideas as new
              flashcards, and review them on an SM-2 schedule.
            </p>
          </div>
        </div>
      </section>
    </div>
  );
}
