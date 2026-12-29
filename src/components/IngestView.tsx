import {
  ArrowLeft,
  BookOpen,
  Clock,
  FileText,
  Layers,
  Loader2,
  Sparkles,
  Upload,
} from 'lucide-react';
import { useEffect, useMemo, useRef, useState } from 'react';
import { buildChapterPackLocally } from '../lib/offlineRubric';
import { createInitialFlashcard } from '../lib/sm2';
import type { Chapter, Flashcard, LanguageCode } from '../types';
import { SUPPORTED_LANGUAGES } from '../types';
import { KineticPixelGlyphs } from './KineticPixelGlyphs';
import { KineticMarquee } from './KineticPrimitives';

interface IngestViewProps {
  isOnline: boolean;
  motionEnabled?: boolean;
  onChapterCreated: (chapter: Chapter, cards: Flashcard[], engineLabel: string) => void;
  onBack: () => void;
}

const SAMPLE_EXCERPT =
  'When you switch from some Task A to another Task B, your attention does not immediately follow — a residue of your attention remains stuck thinking about the original task. People experiencing attention residue after switching tasks perform significantly worse on the next task. Scheduling long unbroken blocks of deep work protects focus, reduces context-switching fatigue, and builds rare cognitive skill faster than fragmented shallow busyness.';

export function IngestView({ isOnline, motionEnabled = true, onChapterCreated, onBack }: IngestViewProps) {
  const [bookTitle, setBookTitle] = useState('');
  const [author, setAuthor] = useState('');
  const [chapterTitle, setChapterTitle] = useState('');
  const [language, setLanguage] = useState<LanguageCode>('hinglish');
  const [sourceText, setSourceText] = useState('');
  const [sourceKind, setSourceKind] = useState<Chapter['sourceKind']>('paste');
  const [fileStatus, setFileStatus] = useState<string>('');
  const [error, setError] = useState('');
  const [isParsing, setIsParsing] = useState(false);
  const [isGenerating, setIsGenerating] = useState(false);
  const [previewCardIdx, setPreviewCardIdx] = useState(0);
  const [translatedPreview, setTranslatedPreview] = useState<{
    key: string;
    summary: string;
    cardFront: string;
    cardBack: string;
    engine: string;
  } | null>(null);
  const [isTranslatingPreview, setIsTranslatingPreview] = useState(false);
  const fileInputRef = useRef<HTMLInputElement | null>(null);
  const autoFilledRef = useRef<{ bookTitle: string; author: string; chapterTitle: string }>({
    bookTitle: '',
    author: '',
    chapterTitle: '',
  });

  const applyAutoFilledFields = (next: {
    bookTitle?: string;
    author?: string;
    chapterTitle?: string;
  }) => {
    const prev = autoFilledRef.current;

    if (!bookTitle || bookTitle === prev.bookTitle) {
      const value = next.bookTitle ?? '';
      setBookTitle(value);
      prev.bookTitle = value;
    }

    if (!author || author === prev.author) {
      const value = next.author ?? '';
      setAuthor(value);
      prev.author = value;
    }

    if (!chapterTitle || chapterTitle === prev.chapterTitle) {
      const value = next.chapterTitle ?? '';
      setChapterTitle(value);
      prev.chapterTitle = value;
    }
  };

  const livePreview = useMemo(() => {
    if (sourceText.trim().length < 30) return null;
    return buildChapterPackLocally({
      id: 'preview',
      bookTitle: bookTitle.trim() || 'Untitled Book',
      author: author.trim() || 'Author',
      chapterTitle: chapterTitle.trim() || 'New Chapter',
      sourceText,
      language,
      sourceKind,
    });
  }, [bookTitle, author, chapterTitle, sourceText, language, sourceKind]);

  const handleFileUpload = async (file: File | undefined) => {
    if (!file) return;
    setError('');
    setFileStatus(`Reading ${file.name}…`);
    setIsParsing(true);

    try {
      if (file.type === 'text/plain' || file.type === 'text/markdown' || /\.(txt|md)$/i.test(file.name)) {
        const text = await file.text();
        setSourceText(text.slice(0, 12000));
        setSourceKind('file');
        const derivedTitle = file.name.replace(/\.(txt|md)$/i, '').replace(/[-_]/g, ' ').trim();
        const byMatch = derivedTitle.replace(/^\d+\s+/, '').match(/^(.+?)\s+by\s+(.+)$/i);
        applyAutoFilledFields({
          bookTitle: byMatch ? byMatch[1].trim() : derivedTitle,
          author: byMatch ? byMatch[2].trim() : '',
          chapterTitle: derivedTitle,
        });
        setFileStatus(`Loaded text from ${file.name}.`);
        return;
      }

      if (file.size > 6 * 1024 * 1024) {
        setError('File exceeds 6MB limit. Please upload a smaller image or PDF page.');
        setFileStatus('');
        return;
      }

      if (!isOnline) {
        setError('Image/PDF parsing via Document AI needs internet. Paste the chapter text or upload a .txt/.md file while offline.');
        setFileStatus('');
        return;
      }

      const arrayBuf = await file.arrayBuffer();
      const bytes = new Uint8Array(arrayBuf);
      let binary = '';
      for (let i = 0; i < bytes.byteLength; i += 1) {
        binary += String.fromCharCode(bytes[i]);
      }
      const base64Data = btoa(binary);

      const res = await fetch('/api/document/parse', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          fileName: file.name,
          mimeType: file.type || 'application/pdf',
          base64Data,
        }),
      });
      const data = (await res.json()) as {
        text?: string;
        error?: string;
        pagesProcessed?: number;
        bookTitle?: string;
        author?: string;
      };
      if (!res.ok || !data.text) {
        setError(data.error || 'Could not extract text from this file. You can paste it below.');
        setFileStatus('');
        return;
      }

      setSourceText(data.text.slice(0, 12000));
      setSourceKind('document-ai');
      const derivedTitle = file.name.replace(/\.[^.]+$/, '').replace(/[-_]/g, ' ').trim();
      applyAutoFilledFields({
        bookTitle: data.bookTitle || derivedTitle,
        author: data.author || '',
        chapterTitle: derivedTitle,
      });
      const pageNote = data.pagesProcessed && data.pagesProcessed > 0 ? `${data.pagesProcessed} pages · ` : '';
      setFileStatus(`Parsed ${pageNote}${data.text.length} characters via Sarvam Document AI.`);
    } catch {
      setError('Failed to read the selected file.');
      setFileStatus('');
    } finally {
      setIsParsing(false);
      if (fileInputRef.current) fileInputRef.current.value = '';
    }
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError('');

    if (!bookTitle.trim()) {
      setError('Please enter a book title.');
      return;
    }
    if (!chapterTitle.trim()) {
      setError('Please enter a chapter title.');
      return;
    }
    if (sourceText.trim().length < 40) {
      setError('Please paste or upload at least 40 characters of chapter text.');
      return;
    }

    setIsGenerating(true);
    const id = `ch-${Date.now()}`;

    try {
      const localPack = buildChapterPackLocally({
        id,
        bookTitle,
        author,
        chapterTitle,
        sourceText,
        language,
        sourceKind,
      });

      let finalChapter = localPack.chapter;
      let finalDrafts = localPack.draftCards;
      let engineLabel = 'offline chapter builder';

      if (isOnline) {
        try {
          const res = await fetch('/api/chapter/summarize', {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({
              bookTitle,
              author: author || 'Imported Note',
              chapterTitle,
              sourceText,
              language,
            }),
          });
          if (res.ok) {
            const data = (await res.json()) as {
              engine?: string;
              fallback?: boolean;
              summary?: string;
              audioScript?: string;
              takeaways?: string[];
              feynmanPrompt?: string;
              keyConcepts?: Chapter['keyConcepts'];
              draftCards?: Array<{ front: string; back: string; conceptTerm: string }>;
            };
            if (!data.fallback && data.engine === 'sarvam-105b' && data.summary) {
              finalChapter = {
                ...finalChapter,
                keyConcepts:
                  data.keyConcepts && data.keyConcepts.length > 0
                    ? data.keyConcepts
                    : finalChapter.keyConcepts,
                translations: {
                  ...finalChapter.translations,
                  [language]: {
                    summary: data.summary,
                    audioScript: data.audioScript || data.summary,
                    takeaways:
                      data.takeaways && data.takeaways.length > 0
                        ? data.takeaways
                        : finalChapter.translations[language]?.takeaways ?? [],
                    feynmanPrompt:
                      data.feynmanPrompt ||
                      finalChapter.translations[language]?.feynmanPrompt ||
                      '',
                    engine: 'sarvam-105b',
                    updatedAt: Date.now(),
                  },
                },
              };
              if (data.draftCards && data.draftCards.length > 0) {
                finalDrafts = data.draftCards;
              }
              engineLabel = 'Sarvam 105B';
            }
          }
        } catch {
          // Offline fallback ready
        }
      }

      const cards: Flashcard[] = finalDrafts.map((d, idx) =>
        createInitialFlashcard({
          id: `fc-${id}-${idx + 1}`,
          chapterId: id,
          front: d.front,
          back: d.back,
          conceptTerm: d.conceptTerm,
          language,
        })
      );

      onChapterCreated(finalChapter, cards, engineLabel);
    } finally {
      setIsGenerating(false);
    }
  };

  const previewTranslation = livePreview?.chapter.translations[language];
  const previewCard =
    livePreview && livePreview.draftCards.length > 0
      ? livePreview.draftCards[previewCardIdx % livePreview.draftCards.length]
      : null;

  const previewKey =
    previewTranslation && previewCard
      ? `${language}::${previewTranslation.summary}::${previewCard.front}::${previewCard.back}`
      : previewTranslation
        ? `${language}::${previewTranslation.summary}`
        : '';

  useEffect(() => {
    if (!isOnline || language === 'en-IN' || !previewTranslation?.summary || !previewKey) {
      setIsTranslatingPreview(false);
      return;
    }

    const controller = new AbortController();
    const timer = window.setTimeout(async () => {
      setIsTranslatingPreview(true);
      try {
        const res = await fetch('/api/translate', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          signal: controller.signal,
          body: JSON.stringify({
            sourceLang: 'en-IN',
            targetLang: language,
            summary: previewTranslation.summary,
            audioScript: previewCard?.back || previewTranslation.summary,
            feynmanPrompt: previewCard?.front || '',
            takeaways: [],
          }),
        });
        if (!res.ok) return;
        const data = (await res.json()) as {
          engine?: string;
          fallback?: boolean;
          summary?: string;
          audioScript?: string;
          feynmanPrompt?: string;
        };
        if (!controller.signal.aborted && !data.fallback && data.summary) {
          setTranslatedPreview({
            key: previewKey,
            summary: data.summary,
            cardFront: data.feynmanPrompt || previewCard?.front || '',
            cardBack: data.audioScript || previewCard?.back || '',
            engine: data.engine || 'mayura-translate',
          });
        }
      } catch {
        // Ignore aborts / offline errors and keep local preview visible
      } finally {
        if (!controller.signal.aborted) {
          setIsTranslatingPreview(false);
        }
      }
    }, 450);

    return () => {
      window.clearTimeout(timer);
      controller.abort();
    };
  }, [isOnline, language, previewKey, previewTranslation?.summary, previewCard?.front, previewCard?.back]);

  const activeTranslated =
    language !== 'en-IN' && translatedPreview?.key === previewKey ? translatedPreview : null;
  const displayedSummary = activeTranslated?.summary || previewTranslation?.summary;
  const displayedCardFront = activeTranslated?.cardFront || previewCard?.front;
  const displayedCardBack = activeTranslated?.cardBack || previewCard?.back;

  return (
    <div className="kinetic-enter">
      <div className="border-b border-ink bg-poster">
        <div className="mx-auto max-w-[1440px] px-4 py-6 sm:px-6">
          <button
            type="button"
            onClick={onBack}
            className="inline-flex items-center gap-1.5 font-mono text-xs font-semibold uppercase text-ink hover:underline cursor-pointer"
          >
            <ArrowLeft className="h-3.5 w-3.5" aria-hidden="true" />
            <span>(Back to Studio)</span>
          </button>
          <div className="mt-3 flex flex-col gap-4 sm:flex-row sm:items-end sm:justify-between">
            <div>
              <h1 className="font-display text-3xl sm:text-5xl font-bold tracking-tight text-ink">
                Import a Book Chapter
              </h1>
              <p className="mt-1.5 max-w-2xl text-sm text-ink-muted">
                Upload a book page photo, PDF, or text file via Document AI — or paste an excerpt. Live
                pack preview updates instantaneously.
              </p>
            </div>
            <div className="hidden w-40 shrink-0 sm:block">
              <KineticPixelGlyphs
                text="SCAN"
                motionEnabled={motionEnabled}
                compact
                caption="Import chapter"
              />
            </div>
          </div>
        </div>
      </div>

      <KineticMarquee
        direction="left"
        variant="ink"
        items={['DOCUMENT AI OCR', 'PDF & PAGE PHOTOS', 'SARVAM 105B SUMMARIZER', 'LIVE CONCEPT EXTRACTOR', 'OFFLINE .TXT & .MD', 'AUTO FLASHCARD DECK']}
      />

      {(isParsing || isGenerating) && (
        <div className="relative h-2 w-full overflow-hidden border-b border-ink bg-poster" aria-hidden="true">
          <div className="kinetic-scan-bar h-full w-1/3 bg-vermilion" />
        </div>
      )}

      <div className="mx-auto max-w-[1440px] grid grid-cols-1 lg:grid-cols-12">
        <form onSubmit={(e) => void handleSubmit(e)} className="border-b border-ink bg-bone p-5 sm:p-7 lg:col-span-7 lg:border-b-0 lg:border-r">
          <div className="swiss-grid-bg border border-dashed border-ink bg-surface p-5 text-center">
            <Upload className="mx-auto h-6 w-6 text-vermilion" aria-hidden="true" />
            <p className="mt-2 font-mono text-xs font-bold uppercase text-ink">
              Drop in PDF, photo, TXT, or Markdown
            </p>
            <p className="mt-1 text-xs text-ink-muted">
              Sarvam Document AI handles images & PDFs online · .txt / .md work offline
            </p>
            <div className="mt-4">
              <button
                type="button"
                disabled={isParsing}
                onClick={() => fileInputRef.current?.click()}
                className="poster-btn-ghost inline-flex items-center gap-2 px-4 py-2 font-mono text-xs uppercase cursor-pointer"
              >
                {isParsing ? (
                  <>
                    <Loader2 className="h-3.5 w-3.5 animate-spin" aria-hidden="true" />
                    <span>Parsing…</span>
                  </>
                ) : (
                  <>
                    <FileText className="h-3.5 w-3.5" aria-hidden="true" />
                    <span>Choose file</span>
                  </>
                )}
              </button>
              <input
                ref={fileInputRef}
                type="file"
                accept=".pdf,.png,.jpg,.jpeg,.webp,.txt,.md"
                className="sr-only"
                aria-label="Upload book chapter file"
                onChange={(e) => void handleFileUpload(e.target.files?.[0])}
              />
            </div>
            {fileStatus && (
              <p className="mt-3 font-mono text-xs font-semibold text-sage">{fileStatus}</p>
            )}
          </div>

          <div className="mt-6 grid grid-cols-1 gap-4 sm:grid-cols-2">
            <div>
              <label htmlFor="book-title" className="block font-mono text-[11px] font-bold uppercase text-ink">
                Book title
              </label>
              <input
                id="book-title"
                type="text"
                value={bookTitle}
                onChange={(e) => {
                  setBookTitle(e.target.value);
                  autoFilledRef.current.bookTitle = '';
                }}
                placeholder="e.g., Deep Work"
                className="mt-1.5 w-full border border-ink bg-surface px-3.5 py-2.5 text-sm text-ink placeholder:text-ink-subtle"
              />
            </div>
            <div>
              <label htmlFor="book-author" className="block font-mono text-[11px] font-bold uppercase text-ink">
                Author
              </label>
              <input
                id="book-author"
                type="text"
                value={author}
                onChange={(e) => {
                  setAuthor(e.target.value);
                  autoFilledRef.current.author = '';
                }}
                placeholder="e.g., Cal Newport"
                className="mt-1.5 w-full border border-ink bg-surface px-3.5 py-2.5 text-sm text-ink placeholder:text-ink-subtle"
              />
            </div>
          </div>

          <div className="mt-4 grid grid-cols-1 gap-4 sm:grid-cols-2">
            <div>
              <label htmlFor="chapter-title" className="block font-mono text-[11px] font-bold uppercase text-ink">
                Chapter title
              </label>
              <input
                id="chapter-title"
                type="text"
                value={chapterTitle}
                onChange={(e) => {
                  setChapterTitle(e.target.value);
                  autoFilledRef.current.chapterTitle = '';
                }}
                placeholder="e.g., Embrace Boredom"
                className="mt-1.5 w-full border border-ink bg-surface px-3.5 py-2.5 text-sm text-ink placeholder:text-ink-subtle"
              />
            </div>
            <div>
              <label htmlFor="target-lang" className="block font-mono text-[11px] font-bold uppercase text-ink">
                Explanation language
              </label>
              <select
                id="target-lang"
                value={language}
                onChange={(e) => setLanguage(e.target.value as LanguageCode)}
                className="mt-1.5 w-full border border-ink bg-surface px-3.5 py-2.5 text-sm text-ink"
              >
                {SUPPORTED_LANGUAGES.map((lang) => (
                  <option key={lang.code} value={lang.code}>
                    {lang.label} ({lang.nativeLabel})
                  </option>
                ))}
              </select>
            </div>
          </div>

          <div className="mt-4">
            <div className="flex items-center justify-between font-mono text-[11px]">
              <label htmlFor="chapter-text" className="font-bold uppercase text-ink">
                Chapter excerpt or highlights
              </label>
              <span className="text-ink-subtle tabular-nums">
                {sourceText.trim().length} chars
              </span>
            </div>
            <textarea
              id="chapter-text"
              rows={7}
              value={sourceText}
              onChange={(e) => {
                setSourceText(e.target.value);
                if (sourceKind === 'seed') setSourceKind('paste');
              }}
              placeholder="Paste a chapter excerpt, Kindle highlights, or scanned text here…"
              className="mt-1.5 w-full border border-ink bg-surface p-3.5 text-sm leading-relaxed text-ink placeholder:text-ink-subtle"
            />
          </div>

          {error && (
            <div role="alert" className="mt-4 border border-crimson bg-[#FEF2F2] px-4 py-3 font-mono text-xs font-semibold text-crimson">
              {error}
            </div>
          )}

          <div className="mt-6 flex flex-wrap items-center justify-between gap-4">
            <button
              type="button"
              onClick={() => {
                setBookTitle('Deep Work');
                setAuthor('Cal Newport');
                setChapterTitle('Attention Residue & Focus Blocks');
                setSourceText(SAMPLE_EXCERPT);
                setError('');
                setPreviewCardIdx(0);
              }}
              className="inline-flex items-center gap-1.5 font-mono text-xs font-semibold uppercase text-vermilion hover:underline cursor-pointer"
            >
              <Sparkles className="h-3.5 w-3.5" aria-hidden="true" />
              <span>Fill sample excerpt</span>
            </button>

            <button
              type="submit"
              disabled={isGenerating}
              className="poster-btn-vermilion inline-flex items-center gap-2 px-6 py-2.5 font-mono text-xs uppercase tracking-wide whitespace-nowrap cursor-pointer"
            >
              {isGenerating ? (
                <>
                  <Loader2 className="h-4 w-4 animate-spin" aria-hidden="true" />
                  <span>Building…</span>
                </>
              ) : (
                <>
                  <Sparkles className="h-4 w-4" aria-hidden="true" />
                  <span>Generate study pack</span>
                </>
              )}
            </button>
          </div>
        </form>

        <aside className="bg-surface p-5 sm:p-7 lg:col-span-5">
          <div className="flex items-center justify-between gap-2 border-b border-ink pb-3.5">
            <div>
              <h2 className="font-mono text-xs font-bold uppercase text-ink">Live Pack Preview</h2>
              <p className="text-xs text-ink-muted">
                {isTranslatingPreview
                  ? 'Translating preview via Mayura…'
                  : activeTranslated
                    ? 'Live preview translated via Sarvam Mayura'
                    : language !== 'en-IN' && !isOnline
                      ? 'Offline: local preview (translate online)'
                      : 'Updates instantaneously as you edit'}
              </p>
            </div>
            <span className="border border-ink bg-poster px-2.5 py-1 font-mono text-[11px] font-bold uppercase text-ink">
              {SUPPORTED_LANGUAGES.find((l) => l.code === language)?.label}
            </span>
          </div>

          {!livePreview ? (
            <div className="swiss-grid-bg mt-5 flex min-h-[300px] flex-col items-center justify-center border border-dashed border-ink bg-bone p-6 text-center">
              <BookOpen className="h-8 w-8 text-ink" aria-hidden="true" />
              <p className="mt-3 font-mono text-xs font-bold uppercase text-ink">
                Paste 30+ chars to preview
              </p>
              <p className="mt-1 max-w-xs text-xs text-ink-muted">
                Granth extracts anchor concepts, summarizes, and generates sample flashcards in
                real time — even offline.
              </p>
              <button
                type="button"
                onClick={() => {
                  setBookTitle('Deep Work');
                  setAuthor('Cal Newport');
                  setChapterTitle('Attention Residue & Focus Blocks');
                  setSourceText(SAMPLE_EXCERPT);
                  setError('');
                }}
                className="poster-btn-ghost mt-5 px-4 py-2 font-mono text-xs uppercase cursor-pointer"
              >
                Try Deep Work sample
              </button>
            </div>
          ) : (
            <div className="mt-5 space-y-5">
              <div className="flex flex-wrap items-center gap-4 font-mono text-xs text-ink">
                <span className="inline-flex items-center gap-1.5 tabular-nums">
                  <Clock className="h-3.5 w-3.5 text-vermilion" aria-hidden="true" />
                  {livePreview.chapter.readingMinutes} min read
                </span>
                <span className="inline-flex items-center gap-1.5 tabular-nums">
                  <Layers className="h-3.5 w-3.5 text-cobalt" aria-hidden="true" />
                  {livePreview.draftCards.length} draft cards
                </span>
              </div>

              <div>
                <p className="font-mono text-[11px] font-bold uppercase text-ink">
                  Extracted Anchor Concepts
                </p>
                <div className="mt-2 flex flex-wrap gap-1.5">
                  {livePreview.chapter.keyConcepts.map((c) => (
                    <span
                      key={c.id}
                      className="border border-ink bg-poster px-2.5 py-1 font-mono text-[11px] font-bold text-ink"
                    >
                      {c.term}
                    </span>
                  ))}
                </div>
              </div>

              <div className="border border-ink bg-bone p-3.5">
                <div className="flex items-center justify-between gap-2">
                  <p className="font-mono text-[10px] font-bold uppercase text-ink-muted">Draft Summary</p>
                  {isTranslatingPreview && (
                    <span className="inline-flex items-center gap-1 font-mono text-[10px] uppercase text-vermilion">
                      <Loader2 className="h-3 w-3 animate-spin" aria-hidden="true" />
                      Translating
                    </span>
                  )}
                </div>
                <p className="mt-1.5 line-clamp-5 text-xs leading-relaxed text-ink">
                  {displayedSummary}
                </p>
              </div>

              {previewCard && (
                <div className="border border-ink bg-surface p-4">
                  <div className="flex items-center justify-between gap-2 font-mono text-[11px] font-semibold uppercase text-ink-muted">
                    <span>Draft Card · {previewCard.conceptTerm}</span>
                    {livePreview.draftCards.length > 1 && (
                      <button
                        type="button"
                        onClick={() => setPreviewCardIdx((i) => i + 1)}
                        className="text-vermilion hover:underline cursor-pointer"
                      >
                        Next ({(previewCardIdx % livePreview.draftCards.length) + 1}/
                        {livePreview.draftCards.length})
                      </button>
                    )}
                  </div>
                  <p className="mt-2 font-display text-base font-bold leading-snug text-ink">
                    {displayedCardFront}
                  </p>
                  <p className="mt-2 border-t border-ink/20 pt-2 text-xs leading-relaxed text-ink-muted">
                    {displayedCardBack}
                  </p>
                </div>
              )}

              <p className="font-mono text-[11px] text-ink-subtle">
                {isOnline
                  ? 'Generate upgrades this pack via Sarvam 105B when configured.'
                  : 'Offline mode: saves this local study pack directly to IndexedDB.'}
              </p>
            </div>
          )}
        </aside>
      </div>
    </div>
  );
}
