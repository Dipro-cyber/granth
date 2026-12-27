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
import { useMemo, useRef, useState } from 'react';
import { buildChapterPackLocally } from '../lib/offlineRubric';
import { createInitialFlashcard } from '../lib/sm2';
import type { Chapter, Flashcard, LanguageCode } from '../types';
import { SUPPORTED_LANGUAGES } from '../types';

interface IngestViewProps {
  isOnline: boolean;
  onChapterCreated: (chapter: Chapter, cards: Flashcard[], engineLabel: string) => void;
  onBack: () => void;
}

const SAMPLE_EXCERPT =
  'When you switch from some Task A to another Task B, your attention does not immediately follow — a residue of your attention remains stuck thinking about the original task. People experiencing attention residue after switching tasks perform significantly worse on the next task. Scheduling long unbroken blocks of deep work protects focus, reduces context-switching fatigue, and builds rare cognitive skill faster than fragmented shallow busyness.';

export function IngestView({ isOnline, onChapterCreated, onBack }: IngestViewProps) {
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
  const fileInputRef = useRef<HTMLInputElement | null>(null);

  // Real-time interactive preview computed locally as the user types or uploads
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
        if (!chapterTitle) {
          setChapterTitle(file.name.replace(/\.(txt|md)$/i, '').replace(/[-_]/g, ' '));
        }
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
      const data = (await res.json()) as { text?: string; error?: string };
      if (!res.ok || !data.text) {
        setError(data.error || 'Could not extract text from this file. You can paste it below.');
        setFileStatus('');
        return;
      }

      setSourceText(data.text.slice(0, 12000));
      setSourceKind('document-ai');
      if (!chapterTitle) {
        setChapterTitle(file.name.replace(/\.[^.]+$/, '').replace(/[-_]/g, ' '));
      }
      setFileStatus(`Parsed ${data.text.length} characters via Sarvam Document AI.`);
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
          // Offline fallback already constructed cleanly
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

  return (
    <div className="mx-auto max-w-6xl px-4 py-8 sm:px-6">
      <button
        type="button"
        onClick={onBack}
        className="inline-flex items-center gap-1.5 text-sm font-semibold text-ink-muted hover:text-ink cursor-pointer"
      >
        <ArrowLeft className="h-4 w-4" aria-hidden="true" />
        <span>Back to Studio</span>
      </button>

      <div className="mt-4">
        <h1 className="font-display text-3xl font-semibold tracking-tight text-ink sm:text-4xl">
          Import a Book Chapter
        </h1>
        <p className="mt-1.5 max-w-2xl text-sm text-ink-muted">
          Upload a book page photo, PDF, or text file via Document AI — or paste an excerpt. Watch
          your study pack preview update live as you type.
        </p>
      </div>

      <div className="mt-7 grid grid-cols-1 items-start gap-7 lg:grid-cols-12">
        {/* LEFT (7 cols): Upload & Chapter Editor */}
        <form onSubmit={(e) => void handleSubmit(e)} className="studio-card p-6 sm:p-7 lg:col-span-7">
          <div className="paper-dot-grid rounded-xl border-[1.5px] border-dashed border-ink/35 bg-paper p-5 text-center">
            <Upload className="mx-auto h-6 w-6 text-saffron" aria-hidden="true" />
            <p className="mt-2 text-sm font-bold text-ink">
              Drop in a book page photo, PDF, TXT, or Markdown file
            </p>
            <p className="mt-1 text-xs text-ink-muted">
              Sarvam Document AI handles images & PDFs online · .txt and .md work offline
            </p>
            <div className="mt-4">
              <button
                type="button"
                disabled={isParsing}
                onClick={() => fileInputRef.current?.click()}
                className="studio-btn-secondary inline-flex items-center gap-2 px-4 py-2 text-xs cursor-pointer"
              >
                {isParsing ? (
                  <>
                    <Loader2 className="h-3.5 w-3.5 animate-spin" aria-hidden="true" />
                    <span>Parsing document…</span>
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
              <p className="mt-3 text-xs font-semibold text-sage">{fileStatus}</p>
            )}
          </div>

          <div className="mt-6 grid grid-cols-1 gap-4 sm:grid-cols-2">
            <div>
              <label htmlFor="book-title" className="block text-xs font-semibold text-ink">
                Book title
              </label>
              <input
                id="book-title"
                type="text"
                value={bookTitle}
                onChange={(e) => setBookTitle(e.target.value)}
                placeholder="e.g., Deep Work"
                className="mt-1.5 w-full rounded-xl border-[1.5px] border-line bg-[#FCFBFA] px-3.5 py-2.5 text-sm text-ink placeholder:text-ink-subtle focus:border-ink focus:bg-surface"
              />
            </div>
            <div>
              <label htmlFor="book-author" className="block text-xs font-semibold text-ink">
                Author
              </label>
              <input
                id="book-author"
                type="text"
                value={author}
                onChange={(e) => setAuthor(e.target.value)}
                placeholder="e.g., Cal Newport"
                className="mt-1.5 w-full rounded-xl border-[1.5px] border-line bg-[#FCFBFA] px-3.5 py-2.5 text-sm text-ink placeholder:text-ink-subtle focus:border-ink focus:bg-surface"
              />
            </div>
          </div>

          <div className="mt-4 grid grid-cols-1 gap-4 sm:grid-cols-2">
            <div>
              <label htmlFor="chapter-title" className="block text-xs font-semibold text-ink">
                Chapter title
              </label>
              <input
                id="chapter-title"
                type="text"
                value={chapterTitle}
                onChange={(e) => setChapterTitle(e.target.value)}
                placeholder="e.g., Embrace Boredom"
                className="mt-1.5 w-full rounded-xl border-[1.5px] border-line bg-[#FCFBFA] px-3.5 py-2.5 text-sm text-ink placeholder:text-ink-subtle focus:border-ink focus:bg-surface"
              />
            </div>
            <div>
              <label htmlFor="target-lang" className="block text-xs font-semibold text-ink">
                Explanation language
              </label>
              <select
                id="target-lang"
                value={language}
                onChange={(e) => setLanguage(e.target.value as LanguageCode)}
                className="mt-1.5 w-full rounded-xl border-[1.5px] border-line bg-[#FCFBFA] px-3.5 py-2.5 text-sm text-ink focus:border-ink focus:bg-surface"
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
            <div className="flex items-center justify-between">
              <label htmlFor="chapter-text" className="text-xs font-semibold text-ink">
                Chapter excerpt or highlights
              </label>
              <span className="font-mono text-[11px] text-ink-subtle tabular-nums">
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
              className="mt-1.5 w-full rounded-xl border-[1.5px] border-line bg-[#FCFBFA] p-3.5 text-sm leading-relaxed text-ink placeholder:text-ink-subtle focus:border-ink focus:bg-surface"
            />
          </div>

          {error && (
            <div
              role="alert"
              className="mt-4 rounded-xl border-[1.5px] border-crimson bg-[#FEF2F2] px-4 py-3 text-xs font-semibold text-crimson"
            >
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
              className="inline-flex items-center gap-1.5 text-xs font-semibold text-saffron hover:underline cursor-pointer"
            >
              <Sparkles className="h-3.5 w-3.5" aria-hidden="true" />
              <span>Fill sample excerpt</span>
            </button>

            <button
              type="submit"
              disabled={isGenerating}
              className="studio-btn-primary inline-flex items-center gap-2 px-6 py-2.5 text-sm whitespace-nowrap cursor-pointer"
            >
              {isGenerating ? (
                <>
                  <Loader2 className="h-4 w-4 animate-spin" aria-hidden="true" />
                  <span>Building chapter pack…</span>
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

        {/* RIGHT (5 cols): Live Interactive Study Pack Preview */}
        <aside className="studio-card-soft overflow-hidden p-6 lg:col-span-5">
          <div className="flex items-center justify-between gap-2 border-b border-line pb-3.5">
            <div>
              <h2 className="font-display text-lg font-semibold text-ink">
                Live Pack Preview
              </h2>
              <p className="text-xs text-ink-muted">
                Updates instantly as you paste or edit
              </p>
            </div>
            <span className="rounded-full bg-stone-soft px-2.5 py-1 text-[11px] font-semibold text-ink-muted">
              {SUPPORTED_LANGUAGES.find((l) => l.code === language)?.label}
            </span>
          </div>

          {!livePreview ? (
            <div className="paper-dot-grid mt-5 flex min-h-[300px] flex-col items-center justify-center rounded-xl border border-dashed border-line p-6 text-center">
              <BookOpen className="h-8 w-8 text-ink-subtle" aria-hidden="true" />
              <p className="mt-3 text-sm font-semibold text-ink">
                Paste 30+ characters to preview
              </p>
              <p className="mt-1 max-w-xs text-xs text-ink-muted">
                Granth will extract anchor concepts, draft a summary, and build sample flashcards
                in real time — even while offline.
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
                className="studio-btn-secondary mt-5 px-4 py-2 text-xs cursor-pointer"
              >
                Try with Deep Work sample
              </button>
            </div>
          ) : (
            <div className="mt-5 space-y-5">
              {/* Quick metrics */}
              <div className="flex flex-wrap items-center gap-4 text-xs text-ink-muted">
                <span className="inline-flex items-center gap-1.5 font-mono tabular-nums">
                  <Clock className="h-3.5 w-3.5 text-saffron" aria-hidden="true" />
                  {livePreview.chapter.readingMinutes} min read
                </span>
                <span className="inline-flex items-center gap-1.5 font-mono tabular-nums">
                  <Layers className="h-3.5 w-3.5 text-cobalt" aria-hidden="true" />
                  {livePreview.draftCards.length} draft cards
                </span>
              </div>

              {/* Extracted concepts */}
              <div>
                <p className="text-xs font-semibold text-ink">Extracted Anchor Concepts</p>
                <div className="mt-2 flex flex-wrap gap-1.5">
                  {livePreview.chapter.keyConcepts.map((c) => (
                    <span
                      key={c.id}
                      className="rounded-full border border-saffron/30 bg-saffron-soft px-3 py-1 text-xs font-semibold text-saffron"
                    >
                      {c.term}
                    </span>
                  ))}
                </div>
              </div>

              {/* Summary excerpt */}
              <div className="rounded-xl border border-line bg-paper p-3.5">
                <p className="text-[11px] font-semibold text-ink-muted">Draft Summary</p>
                <p className="mt-1.5 line-clamp-4 text-xs leading-relaxed text-ink">
                  {previewTranslation?.summary}
                </p>
              </div>

              {/* Interactive draft flashcard peek */}
              {previewCard && (
                <div className="rounded-xl border-[1.5px] border-ink bg-surface p-4 shadow-[0_3px_0_0_rgba(24,24,27,0.88)]">
                  <div className="flex items-center justify-between gap-2 text-[11px] font-semibold text-ink-muted">
                    <span>Draft Flashcard · {previewCard.conceptTerm}</span>
                    {livePreview.draftCards.length > 1 && (
                      <button
                        type="button"
                        onClick={() => setPreviewCardIdx((i) => i + 1)}
                        className="text-saffron hover:underline cursor-pointer"
                      >
                        Next ({(previewCardIdx % livePreview.draftCards.length) + 1}/
                        {livePreview.draftCards.length})
                      </button>
                    )}
                  </div>
                  <p className="mt-2 font-display text-base font-semibold leading-snug text-ink">
                    {previewCard.front}
                  </p>
                  <p className="mt-2 border-t border-line pt-2 text-xs leading-relaxed text-ink-muted">
                    {previewCard.back}
                  </p>
                </div>
              )}

              <p className="text-[11px] text-ink-subtle">
                {isOnline
                  ? 'Clicking Generate upgrades this pack with Sarvam 105B when configured.'
                  : 'Offline mode: this exact local study pack saves directly to your device.'}
              </p>
            </div>
          )}
        </aside>
      </div>
    </div>
  );
}
