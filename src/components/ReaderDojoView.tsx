import {
  ArrowLeft,
  CheckCircle2,
  Languages,
  Loader2,
  Mic,
  Pause,
  Play,
  Plus,
  Square,
  Volume2,
} from 'lucide-react';
import { useEffect, useRef, useState } from 'react';
import {
  fetchAndCacheBulbulAudio,
  speakWithBrowserTTS,
  stopBrowserTTS,
} from '../lib/audioService';
import { evaluateRecapOffline } from '../lib/offlineRubric';
import type {
  Chapter,
  ChapterTranslation,
  DojoAttempt,
  DojoScoreResult,
  LanguageCode,
} from '../types';
import { SUPPORTED_LANGUAGES } from '../types';

interface SpeechRecognitionInstance {
  continuous: boolean;
  interimResults: boolean;
  lang: string;
  onresult: ((event: { results: ArrayLike<{ 0: { transcript: string } }> }) => void) | null;
  onerror: (() => void) | null;
  onend: (() => void) | null;
  start: () => void;
  stop: () => void;
}

interface ReaderDojoViewProps {
  chapter: Chapter;
  attempts: DojoAttempt[];
  isOnline: boolean;
  onBack: () => void;
  onSaveTranslation: (chapterId: string, lang: LanguageCode, translation: ChapterTranslation) => void;
  onMarkAudioCached: (chapterId: string, lang: LanguageCode) => void;
  onSaveAttempt: (attempt: DojoAttempt) => void;
  onAddMissedConceptsToCards: (chapter: Chapter, terms: string[]) => void;
}

export function ReaderDojoView({
  chapter,
  attempts,
  isOnline,
  onBack,
  onSaveTranslation,
  onMarkAudioCached,
  onSaveAttempt,
  onAddMissedConceptsToCards,
}: ReaderDojoViewProps) {
  const initialLang: LanguageCode = chapter.translations['en-IN']
    ? 'en-IN'
    : (Object.keys(chapter.translations)[0] as LanguageCode) || 'en-IN';
  const [selectedLang, setSelectedLang] = useState<LanguageCode>(initialLang);
  const [isTranslating, setIsTranslating] = useState(false);

  // Audio playback state
  const [isPlaying, setIsPlaying] = useState(false);
  const [isLoadingAudio, setIsLoadingAudio] = useState(false);
  const [audioEngineLabel, setAudioEngineLabel] = useState<string>('');
  const [playbackRate, setPlaybackRate] = useState(1.0);
  const audioRef = useRef<HTMLAudioElement | null>(null);
  const audioUrlRef = useRef<string | null>(null);

  // Dojo recording & scoring state
  const [transcript, setTranscript] = useState('');
  const [transcriptEngine, setTranscriptEngine] = useState<DojoAttempt['transcriptEngine']>('typed');
  const [isRecording, setIsRecording] = useState(false);
  const [isTranscribing, setIsTranscribing] = useState(false);
  const [elapsedSeconds, setElapsedSeconds] = useState(0);
  const [isScoring, setIsScoring] = useState(false);
  const [dojoError, setDojoError] = useState('');
  const [latestResult, setLatestResult] = useState<DojoScoreResult | null>(
    attempts[0]?.result ?? null
  );
  const [cardsAddedBanner, setCardsAddedBanner] = useState(false);

  const mediaRecorderRef = useRef<MediaRecorder | null>(null);
  const chunksRef = useRef<Blob[]>([]);
  const speechRecRef = useRef<SpeechRecognitionInstance | null>(null);
  const timerRef = useRef<number | null>(null);

  const activeTranslation: ChapterTranslation =
    chapter.translations[selectedLang] ??
    chapter.translations['en-IN'] ??
    Object.values(chapter.translations)[0]!;

  useEffect(() => {
    setLatestResult(attempts[0]?.result ?? null);
  }, [chapter.id, attempts]);

  useEffect(() => {
    return () => {
      stopAllAudio();
      stopRecordingCleanup();
    };
  }, []);

  const stopAllAudio = () => {
    stopBrowserTTS();
    if (audioRef.current) {
      audioRef.current.pause();
      audioRef.current = null;
    }
    if (audioUrlRef.current) {
      URL.revokeObjectURL(audioUrlRef.current);
      audioUrlRef.current = null;
    }
    setIsPlaying(false);
  };

  const stopRecordingCleanup = () => {
    if (timerRef.current !== null) {
      window.clearInterval(timerRef.current);
      timerRef.current = null;
    }
    try {
      mediaRecorderRef.current?.stop();
    } catch {
      // ignore
    }
    try {
      speechRecRef.current?.stop();
    } catch {
      // ignore
    }
    setIsRecording(false);
  };

  const handleLanguageChange = async (lang: LanguageCode) => {
    stopAllAudio();
    setSelectedLang(lang);
    setAudioEngineLabel('');
    if (chapter.translations[lang] || !isOnline) return;

    const base = chapter.translations['en-IN'] ?? Object.values(chapter.translations)[0];
    if (!base) return;

    setIsTranslating(true);
    try {
      const res = await fetch('/api/translate', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          sourceLang: 'en-IN',
          targetLang: lang,
          summary: base.summary,
          audioScript: base.audioScript,
          feynmanPrompt: base.feynmanPrompt,
          takeaways: base.takeaways,
        }),
      });
      if (res.ok) {
        const data = (await res.json()) as {
          fallback?: boolean;
          engine?: string;
          summary?: string;
          audioScript?: string;
          feynmanPrompt?: string;
          takeaways?: string[];
        };
        if (!data.fallback && data.summary) {
          onSaveTranslation(chapter.id, lang, {
            summary: data.summary,
            audioScript: data.audioScript || data.summary,
            feynmanPrompt: data.feynmanPrompt || base.feynmanPrompt,
            takeaways: data.takeaways || base.takeaways,
            engine: 'mayura-translate',
            updatedAt: Date.now(),
          });
        }
      }
    } finally {
      setIsTranslating(false);
    }
  };

  const handleToggleAudio = async () => {
    if (isPlaying) {
      stopAllAudio();
      return;
    }

    setIsLoadingAudio(true);
    setAudioEngineLabel('');

    try {
      const bulbul = await fetchAndCacheBulbulAudio({
        chapterId: chapter.id,
        language: selectedLang,
        text: activeTranslation.audioScript,
        pace: playbackRate,
      });

      if (bulbul) {
        onMarkAudioCached(chapter.id, selectedLang);
        const url = URL.createObjectURL(bulbul.blob);
        audioUrlRef.current = url;
        const audio = new Audio(url);
        audio.playbackRate = playbackRate;
        audio.onended = () => setIsPlaying(false);
        audio.onerror = () => setIsPlaying(false);
        audioRef.current = audio;
        setAudioEngineLabel(
          bulbul.engine === 'cached' ? 'Cached Bulbul audio' : 'Sarvam Bulbul TTS'
        );
        setIsPlaying(true);
        await audio.play();
        return;
      }

      const started = speakWithBrowserTTS({
        text: activeTranslation.audioScript,
        language: selectedLang,
        rate: playbackRate,
        onStart: () => setIsPlaying(true),
        onEnd: () => setIsPlaying(false),
      });
      if (started) {
        setAudioEngineLabel('Offline device voice');
        setIsPlaying(true);
      } else {
        setAudioEngineLabel('Audio playback unavailable in this browser');
      }
    } finally {
      setIsLoadingAudio(false);
    }
  };

  const handleToggleRecording = async () => {
    setDojoError('');
    if (isRecording) {
      stopRecordingCleanup();
      return;
    }

    setElapsedSeconds(0);
    setTranscriptEngine('browser-stt');
    timerRef.current = window.setInterval(() => {
      setElapsedSeconds((prev) => prev + 1);
    }, 1000);

    // Prefer MediaRecorder + Sarvam Saaras STT when online; pair with browser live dictation
    const win = window as unknown as {
      SpeechRecognition?: new () => SpeechRecognitionInstance;
      webkitSpeechRecognition?: new () => SpeechRecognitionInstance;
    };
    const SpeechRecCtor = win.SpeechRecognition || win.webkitSpeechRecognition;

    if (isOnline && typeof navigator !== 'undefined' && navigator.mediaDevices?.getUserMedia) {
      try {
        const stream = await navigator.mediaDevices.getUserMedia({ audio: true });
        chunksRef.current = [];
        const recorder = new MediaRecorder(stream);
        recorder.ondataavailable = (ev) => {
          if (ev.data.size > 0) chunksRef.current.push(ev.data);
        };
        recorder.onstop = async () => {
          stream.getTracks().forEach((t) => t.stop());
          const blob = new Blob(chunksRef.current, { type: recorder.mimeType || 'audio/webm' });
          if (blob.size < 500) return;

          setIsTranscribing(true);
          try {
            const buf = await blob.arrayBuffer();
            const bytes = new Uint8Array(buf);
            let binary = '';
            for (let i = 0; i < bytes.length; i += 1) binary += String.fromCharCode(bytes[i]);
            const res = await fetch('/api/stt', {
              method: 'POST',
              headers: { 'Content-Type': 'application/json' },
              body: JSON.stringify({
                audioBase64: btoa(binary),
                mimeType: blob.type || 'audio/webm',
                language: selectedLang,
              }),
            });
            if (res.ok) {
              const data = (await res.json()) as { transcript?: string };
              if (data.transcript) {
                setTranscript(data.transcript);
                setTranscriptEngine('saaras');
              }
            }
          } catch {
            // Keep any live dictation or let user type
          } finally {
            setIsTranscribing(false);
          }
        };
        recorder.start();
        mediaRecorderRef.current = recorder;
        setIsRecording(true);
        return;
      } catch {
        // Fall through to SpeechRecognition if mic denied or unavailable
      }
    }

    if (SpeechRecCtor) {
      try {
        const rec = new SpeechRecCtor();
        const langMeta = SUPPORTED_LANGUAGES.find((l) => l.code === selectedLang);
        rec.continuous = true;
        rec.interimResults = true;
        rec.lang = langMeta?.speechLang ?? 'en-IN';
        rec.onresult = (event) => {
          let combined = '';
          for (let i = 0; i < event.results.length; i += 1) {
            combined += `${event.results[i][0].transcript} `;
          }
          setTranscript(combined.trim());
          setTranscriptEngine('browser-stt');
        };
        rec.onerror = () => stopRecordingCleanup();
        rec.onend = () => stopRecordingCleanup();
        rec.start();
        speechRecRef.current = rec;
        setIsRecording(true);
      } catch {
        stopRecordingCleanup();
        setDojoError('Microphone unavailable in this browser — type your 60-second recap directly below.');
      }
    } else {
      stopRecordingCleanup();
      setDojoError('Voice recording is not supported in this browser — type your 60-second recap below.');
    }
  };

  const handleScoreRecap = async () => {
    setDojoError('');
    setCardsAddedBanner(false);
    if (transcript.trim().length < 10) {
      setDojoError('Share at least one full sentence explaining the chapter before scoring.');
      return;
    }

    setIsScoring(true);
    let scoreResult: DojoScoreResult;
    let needsPrismSync = false;

    try {
      if (isOnline) {
        try {
          const res = await fetch('/api/dojo/score', {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({
              chapterTitle: chapter.chapterTitle,
              transcript,
              concepts: chapter.keyConcepts,
            }),
          });
          if (res.ok) {
            scoreResult = (await res.json()) as DojoScoreResult;
            needsPrismSync = scoreResult.scoringEngine !== 'sarvam-prism';
          } else {
            scoreResult = evaluateRecapOffline(transcript, chapter.keyConcepts);
            needsPrismSync = true;
          }
        } catch {
          scoreResult = evaluateRecapOffline(transcript, chapter.keyConcepts);
          needsPrismSync = true;
        }
      } else {
        scoreResult = evaluateRecapOffline(transcript, chapter.keyConcepts);
        needsPrismSync = true;
      }

      setLatestResult(scoreResult);
      onSaveAttempt({
        id: `att-${Date.now()}`,
        chapterId: chapter.id,
        language: selectedLang,
        transcript: transcript.trim(),
        inputMode: transcriptEngine === 'typed' ? 'text' : 'voice',
        transcriptEngine,
        durationSeconds: elapsedSeconds,
        result: scoreResult,
        needsPrismSync,
        createdAt: Date.now(),
      });
    } finally {
      setIsScoring(false);
    }
  };

  const isCachedAudio = chapter.offlineCachedAudioLangs.includes(selectedLang);

  return (
    <div className="mx-auto max-w-6xl px-4 py-8 sm:px-6">
      <div className="flex flex-wrap items-center justify-between gap-4">
        <button
          type="button"
          onClick={onBack}
          className="inline-flex items-center gap-1.5 text-sm font-semibold text-indigo-deep hover:text-saffron cursor-pointer"
        >
          <ArrowLeft className="h-4 w-4" aria-hidden="true" />
          <span>Back to Library</span>
        </button>

        <div className="flex items-center gap-2 text-xs text-ink-muted">
          <Languages className="h-4 w-4 text-indigo-deep" aria-hidden="true" />
          <label htmlFor="reader-lang-select" className="font-medium text-ink">
            Language
          </label>
          <select
            id="reader-lang-select"
            value={selectedLang}
            onChange={(e) => void handleLanguageChange(e.target.value as LanguageCode)}
            className="rounded-[6px] border-2 border-ink bg-white px-2.5 py-1.5 text-xs font-semibold text-ink"
          >
            {SUPPORTED_LANGUAGES.map((l) => (
              <option key={l.code} value={l.code}>
                {l.label} ({l.nativeLabel})
              </option>
            ))}
          </select>
        </div>
      </div>

      {/* Chapter header */}
      <div className="mt-5">
        <p className="text-xs font-medium text-ink-muted">
          {chapter.bookTitle} · {chapter.author} · {chapter.readingMinutes} min read
          {chapter.translations[selectedLang] ? '' : ' · showing English base'}
        </p>
        <h1 className="mt-1 text-3xl font-bold tracking-tight text-ink">
          {chapter.chapterTitle}
        </h1>
      </div>

      {/* Two-zone Reader + Retention Dojo workspace */}
      <div className="mt-7 grid grid-cols-1 items-start gap-7 lg:grid-cols-12">
        {/* LEFT (7 cols): Vernacular Audio Brief & Anchor Concepts */}
        <div className="space-y-6 lg:col-span-7">
          {/* Audio player card */}
          <section className="neo-card-indigo p-5">
            <div className="flex flex-wrap items-center justify-between gap-4">
              <div className="flex items-center gap-3">
                <button
                  type="button"
                  onClick={() => void handleToggleAudio()}
                  disabled={isLoadingAudio}
                  aria-label={isPlaying ? 'Pause audio brief' : 'Play audio brief'}
                  className="neo-btn-primary flex h-12 w-12 items-center justify-center rounded-full shrink-0 cursor-pointer"
                >
                  {isLoadingAudio ? (
                    <Loader2 className="h-5 w-5 animate-spin" aria-hidden="true" />
                  ) : isPlaying ? (
                    <Pause className="h-5 w-5" aria-hidden="true" />
                  ) : (
                    <Play className="h-5 w-5 translate-x-[1px]" aria-hidden="true" />
                  )}
                </button>
                <div>
                  <h2 className="text-base font-bold text-[#FBFAFA]">
                    Audio Summary ({SUPPORTED_LANGUAGES.find((l) => l.code === selectedLang)?.label})
                  </h2>
                  <p className="text-xs text-[#C8CEEC]">
                    {audioEngineLabel ||
                      (isCachedAudio
                        ? 'Cached on device for offline playback'
                        : 'Bulbul TTS with offline voice fallback')}
                  </p>
                </div>
              </div>

              <div className="flex items-center gap-3">
                {/* Equalizer animation */}
                <div className="flex h-6 items-end gap-1" aria-hidden="true">
                  {[0, 120, 240, 80, 180].map((delay, idx) => (
                    <span
                      key={idx}
                      className={`w-1.5 rounded-sm bg-saffron ${isPlaying ? 'audio-bar' : 'h-2 opacity-50'}`}
                      style={isPlaying ? { height: '24px', animationDelay: `${delay}ms` } : undefined}
                    />
                  ))}
                </div>
                <label htmlFor="audio-speed" className="sr-only">
                  Playback speed
                </label>
                <select
                  id="audio-speed"
                  value={playbackRate}
                  onChange={(e) => {
                    const rate = Number(e.target.value);
                    setPlaybackRate(rate);
                    if (audioRef.current) audioRef.current.playbackRate = rate;
                  }}
                  className="rounded-md border border-white/30 bg-[#121633] px-2 py-1 font-mono text-xs text-white tabular-nums"
                >
                  <option value={0.85}>0.85x</option>
                  <option value={1}>1.0x</option>
                  <option value={1.25}>1.25x</option>
                  <option value={1.5}>1.5x</option>
                </select>
              </div>
            </div>
          </section>

          {/* Summary & Takeaways */}
          <section className="neo-card p-6">
            <div className="flex items-center justify-between gap-2">
              <h2 className="text-lg font-bold text-ink">Core Summary</h2>
              {isTranslating && (
                <span className="inline-flex items-center gap-1.5 text-xs font-medium text-indigo-deep">
                  <Loader2 className="h-3.5 w-3.5 animate-spin" aria-hidden="true" />
                  Translating with Mayura…
                </span>
              )}
            </div>
            <p className="mt-3 text-[15px] leading-relaxed text-ink">
              {activeTranslation.summary}
            </p>

            <h3 className="mt-6 text-sm font-bold text-ink">Key Takeaways</h3>
            <ul className="mt-3 space-y-2.5">
              {activeTranslation.takeaways.map((item, idx) => (
                <li key={idx} className="flex items-start gap-3 text-sm leading-relaxed text-ink-muted">
                  <span className="mt-0.5 font-mono text-xs font-semibold text-saffron tabular-nums shrink-0">
                    0{idx + 1}
                  </span>
                  <span>{item}</span>
                </li>
              ))}
            </ul>
          </section>

          {/* Key Anchor Concepts */}
          <section>
            <h2 className="text-lg font-bold text-ink">Anchor Concepts Tested</h2>
            <div className="mt-3 grid grid-cols-1 gap-4 sm:grid-cols-2">
              {chapter.keyConcepts.map((c) => {
                const covered = latestResult?.coveredConcepts.includes(c.term);
                return (
                  <div key={c.id} className="neo-card p-4">
                    <div className="flex items-center justify-between gap-2">
                      <h3 className="text-sm font-bold text-ink">{c.term}</h3>
                      {covered && (
                        <CheckCircle2
                          className="h-4 w-4 text-emerald-ok shrink-0"
                          aria-label="Covered in latest recap"
                        />
                      )}
                    </div>
                    <p className="mt-1.5 text-xs leading-relaxed text-ink-muted">
                      {c.explanation}
                    </p>
                  </div>
                );
              })}
            </div>
          </section>
        </div>

        {/* RIGHT (5 cols): 60-Second Feynman Retention Dojo & Prism Probability Breakdown */}
        <aside className="space-y-6 lg:col-span-5">
          <section className="neo-card-peach p-6">
            <div className="flex items-center justify-between gap-2">
              <h2 className="text-lg font-bold text-ink">60-Second Feynman Dojo</h2>
              <span className="font-mono text-xs font-semibold text-ink tabular-nums">
                {String(Math.floor(elapsedSeconds / 60)).padStart(2, '0')}:
                {String(elapsedSeconds % 60).padStart(2, '0')}
              </span>
            </div>

            <p className="mt-2 text-sm leading-relaxed text-ink-muted">
              {activeTranslation.feynmanPrompt}
            </p>

            <div className="mt-4 flex flex-wrap items-center gap-2.5">
              <button
                type="button"
                onClick={() => void handleToggleRecording()}
                className={`inline-flex items-center gap-2 rounded-full border-2 border-ink px-4 py-2 text-sm font-bold shadow-[2px_2px_0px_#131313] cursor-pointer whitespace-nowrap ${
                  isRecording
                    ? 'bg-crimson-miss text-white'
                    : 'bg-white text-ink hover:bg-canvas'
                }`}
              >
                {isRecording ? (
                  <>
                    <Square className="h-4 w-4" aria-hidden="true" />
                    <span>Stop recording</span>
                  </>
                ) : (
                  <>
                    <Mic className="h-4 w-4" aria-hidden="true" />
                    <span>Record recap</span>
                  </>
                )}
              </button>

              <button
                type="button"
                onClick={() => {
                  const sample = chapter.keyConcepts
                    .map((c) => `${c.term}: ${c.explanation}`)
                    .join(' For example, because ');
                  setTranscript(
                    `Here is how I explain ${chapter.chapterTitle} in my own words. ${sample}`
                  );
                  setTranscriptEngine('typed');
                  setDojoError('');
                }}
                className="text-xs font-semibold text-indigo-deep underline underline-offset-4 hover:text-saffron cursor-pointer"
              >
                Try sample answer
              </button>
            </div>

            {isTranscribing && (
              <p className="mt-3 inline-flex items-center gap-2 text-xs font-medium text-indigo-deep">
                <Loader2 className="h-3.5 w-3.5 animate-spin" aria-hidden="true" />
                Transcribing speech with Saaras…
              </p>
            )}

            <div className="mt-4">
              <label htmlFor="dojo-transcript" className="block text-xs font-semibold text-ink">
                Your recap transcript
              </label>
              <textarea
                id="dojo-transcript"
                rows={5}
                value={transcript}
                onChange={(e) => {
                  setTranscript(e.target.value);
                  setTranscriptEngine('typed');
                }}
                placeholder="Explain the chapter like you are teaching a friend…"
                className="mt-1.5 w-full rounded-[6px] border-2 border-ink bg-white p-3 text-sm leading-relaxed text-ink placeholder:text-ink-muted/60"
              />
            </div>

            {dojoError && (
              <p role="alert" className="mt-3 text-xs font-semibold text-crimson-miss">
                {dojoError}
              </p>
            )}

            <button
              type="button"
              onClick={() => void handleScoreRecap()}
              disabled={isScoring}
              className="neo-btn-primary mt-4 inline-flex w-full items-center justify-center gap-2 py-2.5 text-sm cursor-pointer"
            >
              {isScoring ? (
                <>
                  <Loader2 className="h-4 w-4 animate-spin" aria-hidden="true" />
                  <span>Scoring recall…</span>
                </>
              ) : (
                <>
                  <Volume2 className="h-4 w-4" aria-hidden="true" />
                  <span>Score recap</span>
                </>
              )}
            </button>
          </section>

          {/* Calibrated Probability Score Card (Sarvam Prism shape) */}
          {latestResult && (
            <section className="neo-card p-6" aria-live="polite">
              <div className="flex items-start justify-between gap-4">
                <div>
                  <p className="text-xs font-medium text-ink-muted">
                    {latestResult.scoringEngine === 'sarvam-prism'
                      ? 'Sarvam Prism decision rubric'
                      : 'Local offline rubric · queued for Prism'}
                  </p>
                  <h3 className="mt-1 text-xl font-bold text-ink">
                    {latestResult.verdict}
                  </h3>
                </div>
                <div className="rounded-[6px] border-2 border-ink bg-indigo-deep px-3 py-1.5 font-pixel text-lg text-[#FF9B62] tabular-nums shadow-[2px_2px_0px_#131313]">
                  {latestResult.overallScore}%
                </div>
              </div>

              {/* Verdict Probabilities */}
              <div className="mt-5 space-y-2.5">
                {latestResult.probabilities.map((p) => {
                  const pct = Math.round(p.probability * 100);
                  const barColor =
                    p.label === 'Ready to teach'
                      ? 'bg-emerald-ok'
                      : p.label === 'Partial recall'
                      ? 'bg-saffron'
                      : 'bg-crimson-miss';
                  return (
                    <div key={p.label}>
                      <div className="flex items-center justify-between text-xs font-medium">
                        <span className="text-ink">{p.label}</span>
                        <span className="font-mono font-semibold text-ink tabular-nums">
                          {pct}%
                        </span>
                      </div>
                      <div className="mt-1 h-2.5 w-full overflow-hidden rounded-[3px] border border-ink bg-canvas">
                        <div className={`h-full ${barColor}`} style={{ width: `${Math.max(2, pct)}%` }} />
                      </div>
                    </div>
                  );
                })}
              </div>

              {/* Dimension Breakdown */}
              <div className="mt-6 space-y-3 border-t border-ink/10 pt-4">
                {latestResult.dimensions.map((d) => (
                  <div key={d.dimension} className="text-xs">
                    <div className="flex items-center justify-between font-semibold text-ink">
                      <span>{d.dimension}</span>
                      <span className="font-mono tabular-nums">
                        {d.score}/100 · p={d.confidence.toFixed(2)}
                      </span>
                    </div>
                    <p className="mt-0.5 text-ink-muted">{d.rationale}</p>
                  </div>
                ))}
              </div>

              <p className="mt-5 rounded-[6px] border border-ink/20 bg-canvas p-3 text-xs leading-relaxed text-ink">
                {latestResult.coachingNote}
              </p>

              {latestResult.missedConcepts.length > 0 && (
                <div className="mt-4">
                  <button
                    type="button"
                    onClick={() => {
                      onAddMissedConceptsToCards(chapter, latestResult.missedConcepts);
                      setCardsAddedBanner(true);
                    }}
                    className="neo-btn-secondary inline-flex w-full items-center justify-center gap-1.5 py-2 text-xs cursor-pointer"
                  >
                    <Plus className="h-3.5 w-3.5" aria-hidden="true" />
                    <span>
                      Send {latestResult.missedConcepts.length} missed concept
                      {latestResult.missedConcepts.length === 1 ? '' : 's'} to Flashcards
                    </span>
                  </button>
                  {cardsAddedBanner && (
                    <p className="mt-2 text-center text-xs font-medium text-emerald-ok">
                      Added to your SM-2 flashcard queue.
                    </p>
                  )}
                </div>
              )}
            </section>
          )}

          {/* Recent recap history */}
          {attempts.length > 0 && (
            <section className="neo-card p-5">
              <h3 className="text-sm font-bold text-ink">Recent Recaps</h3>
              <ul className="mt-3 divide-y divide-ink/10">
                {attempts.slice(0, 4).map((att) => (
                  <li key={att.id} className="flex items-center justify-between py-2.5 text-xs">
                    <span className="truncate pr-3 text-ink-muted">
                      {new Date(att.createdAt).toLocaleDateString()} · {att.result.verdict}
                    </span>
                    <span className="font-mono font-semibold text-ink tabular-nums shrink-0">
                      {att.result.overallScore}%
                    </span>
                  </li>
                ))}
              </ul>
            </section>
          )}
        </aside>
      </div>
    </div>
  );
}
