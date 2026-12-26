import { ArrowLeft, FileText, Loader2, Sparkles, Upload } from 'lucide-react';
import { useRef, useState } from 'react';
import { buildChapterPackLocally } from '../lib/offlineRubric';
import { createInitialFlashcard } from '../lib/sm2';
import type { Chapter, Flashcard, LanguageCode } from '../types';
import { SUPPORTED_LANGUAGES } from '../types';

interface IngestViewProps {
  isOnline: boolean;
  onChapterCreated: (chapter: Chapter, cards: Flashcard[], engineLabel: string) => void;
  onBack: () => void;
}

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
  const fileInputRef = useRef<HTMLInputElement | null>(null);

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

  return (
    <div className="mx-auto max-w-4xl px-4 py-10 sm:px-6">
      <button
        type="button"
        onClick={onBack}
        className="inline-flex items-center gap-1.5 text-sm font-semibold text-indigo-deep hover:text-saffron cursor-pointer"
      >
        <ArrowLeft className="h-4 w-4" aria-hidden="true" />
        <span>Back to Library</span>
      </button>

      <h1 className="mt-4 text-3xl font-bold tracking-tight text-ink">
        Import a Book Chapter
      </h1>
      <p className="mt-1.5 text-sm text-ink-muted">
        Upload a photo, PDF, or text file via Document AI — or paste an excerpt directly. Granth builds your vernacular summary, audio script, concepts, and SM-2 flashcards.
      </p>

      <form onSubmit={(e) => void handleSubmit(e)} className="neo-card mt-8 p-6 sm:p-8">
        {/* Upload dropzone */}
        <div className="rounded-[6px] border-2 border-dashed border-ink/50 bg-canvas p-5 text-center">
          <Upload className="mx-auto h-7 w-7 text-indigo-deep" aria-hidden="true" />
          <p className="mt-2 text-sm font-semibold text-ink">
            Upload a book page photo, PDF, TXT, or Markdown file
          </p>
          <p className="mt-1 text-xs text-ink-muted">
            Uses Sarvam Document AI for images/PDFs when online · .txt and .md work fully offline
          </p>
          <div className="mt-4">
            <button
              type="button"
              disabled={isParsing}
              onClick={() => fileInputRef.current?.click()}
              className="neo-btn-secondary inline-flex items-center gap-2 px-4 py-2 text-sm cursor-pointer"
            >
              {isParsing ? (
                <>
                  <Loader2 className="h-4 w-4 animate-spin" aria-hidden="true" />
                  <span>Parsing document…</span>
                </>
              ) : (
                <>
                  <FileText className="h-4 w-4" aria-hidden="true" />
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
            <p className="mt-3 text-xs font-medium text-emerald-ok">{fileStatus}</p>
          )}
        </div>

        {/* Metadata fields */}
        <div className="mt-6 grid grid-cols-1 gap-5 sm:grid-cols-2">
          <div>
            <label htmlFor="book-title" className="block text-sm font-semibold text-ink">
              Book title
            </label>
            <input
              id="book-title"
              type="text"
              value={bookTitle}
              onChange={(e) => setBookTitle(e.target.value)}
              placeholder="e.g., Deep Work"
              className="mt-1.5 w-full rounded-[6px] border-2 border-ink bg-white px-3.5 py-2.5 text-sm text-ink placeholder:text-ink-muted/60"
            />
          </div>
          <div>
            <label htmlFor="book-author" className="block text-sm font-semibold text-ink">
              Author
            </label>
            <input
              id="book-author"
              type="text"
              value={author}
              onChange={(e) => setAuthor(e.target.value)}
              placeholder="e.g., Cal Newport"
              className="mt-1.5 w-full rounded-[6px] border-2 border-ink bg-white px-3.5 py-2.5 text-sm text-ink placeholder:text-ink-muted/60"
            />
          </div>
        </div>

        <div className="mt-5 grid grid-cols-1 gap-5 sm:grid-cols-2">
          <div>
            <label htmlFor="chapter-title" className="block text-sm font-semibold text-ink">
              Chapter title
            </label>
            <input
              id="chapter-title"
              type="text"
              value={chapterTitle}
              onChange={(e) => setChapterTitle(e.target.value)}
              placeholder="e.g., Embrace Boredom"
              className="mt-1.5 w-full rounded-[6px] border-2 border-ink bg-white px-3.5 py-2.5 text-sm text-ink placeholder:text-ink-muted/60"
            />
          </div>
          <div>
            <label htmlFor="target-lang" className="block text-sm font-semibold text-ink">
              Explanation language
            </label>
            <select
              id="target-lang"
              value={language}
              onChange={(e) => setLanguage(e.target.value as LanguageCode)}
              className="mt-1.5 w-full rounded-[6px] border-2 border-ink bg-white px-3.5 py-2.5 text-sm text-ink"
            >
              {SUPPORTED_LANGUAGES.map((lang) => (
                <option key={lang.code} value={lang.code}>
                  {lang.label} ({lang.nativeLabel})
                </option>
              ))}
            </select>
          </div>
        </div>

        <div className="mt-5">
          <label htmlFor="chapter-text" className="block text-sm font-semibold text-ink">
            Chapter excerpt or highlights
          </label>
          <textarea
            id="chapter-text"
            rows={7}
            value={sourceText}
            onChange={(e) => {
              setSourceText(e.target.value);
              if (sourceKind === 'seed') setSourceKind('paste');
            }}
            placeholder="Paste a chapter excerpt, Kindle highlights, or scanned text here…"
            className="mt-1.5 w-full rounded-[6px] border-2 border-ink bg-white p-3.5 text-sm leading-relaxed text-ink placeholder:text-ink-muted/60"
          />
          <p className="mt-1 text-right font-mono text-xs text-ink-muted tabular-nums">
            {sourceText.trim().length} characters
          </p>
        </div>

        {error && (
          <div role="alert" className="mt-4 rounded-[6px] border-2 border-crimson-miss bg-[#FEF2F2] px-4 py-3 text-sm font-medium text-crimson-miss">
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
              setSourceText(
                'When you switch from some Task A to another Task B, your attention does not immediately follow — a residue of your attention remains stuck thinking about the original task. People experiencing attention residue after switching tasks perform significantly worse on the next task. Scheduling long unbroken blocks of deep work protects focus, reduces context-switching fatigue, and builds rare cognitive skill faster than fragmented shallow busyness.'
              );
              setError('');
            }}
            className="text-sm font-semibold text-indigo-deep underline underline-offset-4 hover:text-saffron cursor-pointer"
          >
            Fill sample excerpt
          </button>

          <button
            type="submit"
            disabled={isGenerating}
            className="neo-btn-primary inline-flex items-center gap-2 px-6 py-3 text-sm whitespace-nowrap cursor-pointer"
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
    </div>
  );
}
