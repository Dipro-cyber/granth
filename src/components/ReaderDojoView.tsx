import {
  ArrowLeft,
  Check,
  CheckCircle2,
  Languages,
  Loader2,
  Mic,
  Pause,
  Play,
  Plus,
  RotateCcw,
  Sparkles,
  Square,
  Volume2,
} from 'lucide-react';
import { useEffect, useMemo, useRef, useState } from 'react';
import {
  computeSentenceTimings,
  fetchAndCacheBulbulAudio,
  findSentenceAtFraction,
  formatAudioTime,
  pauseBrowserTTS,
  resumeBrowserTTS,
  speakWithBrowserTTS,
  stopBrowserTTS,
} from '../lib/audioService';
import { evaluateRecapOffline } from '../lib/offlineRubric';
import {
  buildSocraticHintLocally,
  cleanDictationLocally,
} from '../lib/sarvamWorkflows';
import type {
  Chapter,
  ChapterTranslation,
  DojoAttempt,
  DojoScoreResult,
  LanguageCode,
} from '../types';
import { SUPPORTED_LANGUAGES } from '../types';
import { DojoExtensions } from './DojoExtensions';
import { KineticPixelGlyphs } from './KineticPixelGlyphs';
import { KineticMarquee, PixelScrambleText } from './KineticPrimitives';
import { LiveRecallRing } from './LiveRecallRing';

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
  motionEnabled?: boolean;
  onBack: () => void;
  onSaveTranslation: (chapterId: string, lang: LanguageCode, translation: ChapterTranslation) => void;
  onMarkAudioCached: (chapterId: string, lang: LanguageCode) => void;
  onSaveAttempt: (attempt: DojoAttempt) => void;
  onAddMissedConceptsToCards: (chapter: Chapter, terms: string[]) => void;
}

function normalizeMatch(text: string): string {
  return text
    .toLowerCase()
    .replace(/[^\p{L}\p{N}\s'-]/gu, ' ')
    .replace(/\s+/g, ' ')
    .trim();
}

function pickInitialLanguage(chapter: Chapter): LanguageCode {
  const entries = Object.entries(chapter.translations) as Array<[LanguageCode, ChapterTranslation | undefined]>;
  const byEngine = (engine: ChapterTranslation['engine']) =>
    entries.find(([, tr]) => tr?.engine === engine)?.[0];

  return (
    byEngine('sarvam-105b') ??
    (chapter.translations['en-IN']?.engine === 'seed' ? 'en-IN' : undefined) ??
    byEngine('seed') ??
    byEngine('mayura-translate') ??
    (chapter.translations['en-IN'] ? 'en-IN' : undefined) ??
    entries[0]?.[0] ??
    'en-IN'
  );
}

export function ReaderDojoView({
  chapter,
  attempts,
  isOnline,
  motionEnabled = true,
  onBack,
  onSaveTranslation,
  onMarkAudioCached,
  onSaveAttempt,
  onAddMissedConceptsToCards,
}: ReaderDojoViewProps) {
  const initialLang: LanguageCode = pickInitialLanguage(chapter);
  const [selectedLang, setSelectedLang] = useState<LanguageCode>(initialLang);
  const [isTranslating, setIsTranslating] = useState(false);

  const [isPlaying, setIsPlaying] = useState(false);
  const [isPaused, setIsPaused] = useState(false);
  const [hasStartedAudio, setHasStartedAudio] = useState(false);
  const [isLoadingAudio, setIsLoadingAudio] = useState(false);
  const [audioEngineLabel, setAudioEngineLabel] = useState<string>('');
  const [playbackRate, setPlaybackRate] = useState(1.0);
  const [activeSentenceIdx, setActiveSentenceIdx] = useState(0);
  const [audioProgress, setAudioProgress] = useState(0);
  const [audioCurrentSec, setAudioCurrentSec] = useState(0);
  const [audioDurationSec, setAudioDurationSec] = useState(0);
  const audioRef = useRef<HTMLAudioElement | null>(null);
  const audioUrlRef = useRef<string | null>(null);
  const karaokeTimerRef = useRef<number | null>(null);
  const rafRef = useRef<number | null>(null);
  const usingBrowserTtsRef = useRef(false);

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
  const [isCleaningDictation, setIsCleaningDictation] = useState(false);
  const [socraticHint, setSocraticHint] = useState<string>('');
  const [isLoadingHint, setIsLoadingHint] = useState(false);

  const mediaRecorderRef = useRef<MediaRecorder | null>(null);
  const activeStreamRef = useRef<MediaStream | null>(null);
  const segmentTimerRef = useRef<number | null>(null);
  const recordingActiveRef = useRef<boolean>(false);
  const segmentSeqRef = useRef<number>(0);
  const segmentTextsRef = useRef<string[]>([]);
  const inFlightSttRef = useRef<number>(0);
  const chunksRef = useRef<Blob[]>([]);
  const speechRecRef = useRef<SpeechRecognitionInstance | null>(null);
  const timerRef = useRef<number | null>(null);

  const activeTranslation: ChapterTranslation =
    chapter.translations[selectedLang] ??
    chapter.translations['en-IN'] ??
    Object.values(chapter.translations)[0]!;

  const sentences = useMemo(() => {
    const raw = activeTranslation?.audioScript ?? activeTranslation?.summary ?? '';
    return raw
      .split(/(?<=[.!?।])\s+/)
      .map((s) => s.trim())
      .filter(Boolean);
  }, [activeTranslation?.audioScript, activeTranslation?.summary]);

  const sentenceTimings = useMemo(
    () => computeSentenceTimings(sentences),
    [sentences]
  );

  const displayedConcepts = useMemo(() => {
    const localized = activeTranslation?.concepts;
    return chapter.keyConcepts.map((c) => {
      const tr = localized?.find((item) => item.id === c.id);
      return {
        ...c,
        displayTerm: tr?.term || c.term,
        displayExplanation: tr?.explanation || c.explanation,
      };
    });
  }, [chapter.keyConcepts, activeTranslation?.concepts]);

  const liveCoveredTerms = useMemo(() => {
    const clean = normalizeMatch(transcript);
    const hitSet = new Set<string>();
    if (!clean) return hitSet;
    for (const concept of displayedConcepts) {
      const termsToCheck = [concept.term, concept.displayTerm, ...concept.keywords]
        .map((t) => normalizeMatch(t))
        .filter(Boolean);
      const hit = termsToCheck.some((kw) =>
        kw.includes(' ') ? clean.includes(kw) : kw.length >= 3 && clean.includes(kw)
      );
      if (hit) hitSet.add(concept.term);
    }
    return hitSet;
  }, [transcript, displayedConcepts]);

  const liveCoveragePct = Math.round(
    (liveCoveredTerms.size / Math.max(1, chapter.keyConcepts.length)) * 100
  );

  useEffect(() => {
    setLatestResult(attempts[0]?.result ?? null);
  }, [chapter.id, attempts]);

  const backfilledConceptsRef = useRef<Set<string>>(new Set());

  // Automatically backfill translated Anchor Concepts for previously saved translations
  useEffect(() => {
    if (!isOnline) return;
    const saved = chapter.translations[selectedLang];
    if (!saved || selectedLang === 'en-IN') return;
    if (saved.concepts && saved.concepts.length > 0) return;
    if (chapter.keyConcepts.length === 0) return;

    const key = `${chapter.id}:${selectedLang}`;
    if (backfilledConceptsRef.current.has(key)) return;
    backfilledConceptsRef.current.add(key);

    let cancelled = false;
    void (async () => {
      try {
        const res = await fetch('/api/concepts/translate', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            sourceLang: 'en-IN',
            targetLang: selectedLang,
            concepts: chapter.keyConcepts.map(({ id, term, explanation }) => ({ id, term, explanation })),
          }),
        });
        if (!res.ok || cancelled) return;
        const data = (await res.json()) as { concepts?: ChapterTranslation['concepts'] };
        if (!data.concepts || data.concepts.length === 0 || cancelled) return;
        onSaveTranslation(chapter.id, selectedLang, {
          ...saved,
          concepts: data.concepts,
        });
      } catch {
        // leave original concepts visible offline
      }
    })();

    return () => {
      cancelled = true;
    };
  }, [chapter.id, chapter.keyConcepts, chapter.translations, selectedLang, isOnline, onSaveTranslation]);

  useEffect(() => {
    stopAllAudio(true);
    setSelectedLang(pickInitialLanguage(chapter));
    setAudioEngineLabel('');
    setSocraticHint('');
  }, [chapter.id]);

  useEffect(() => {
    setSocraticHint('');
  }, [selectedLang]);

  useEffect(() => {
    return () => {
      stopAllAudio();
      stopRecordingCleanup();
    };
  }, []);

  const clearKaraokeTimer = () => {
    if (karaokeTimerRef.current !== null) {
      window.clearInterval(karaokeTimerRef.current);
      karaokeTimerRef.current = null;
    }
    if (rafRef.current !== null) {
      window.cancelAnimationFrame(rafRef.current);
      rafRef.current = null;
    }
  };

  const resetAudioState = () => {
    setHasStartedAudio(false);
    setIsPaused(false);
    setActiveSentenceIdx(0);
    setAudioProgress(0);
    setAudioCurrentSec(0);
  };

  const stopAllAudio = (resetProgress = true) => {
    clearKaraokeTimer();
    stopBrowserTTS();
    usingBrowserTtsRef.current = false;
    if (audioRef.current) {
      audioRef.current.pause();
      audioRef.current.currentTime = 0;
      audioRef.current = null;
    }
    if (audioUrlRef.current) {
      URL.revokeObjectURL(audioUrlRef.current);
      audioUrlRef.current = null;
    }
    setIsPlaying(false);
    if (resetProgress) {
      resetAudioState();
      setAudioDurationSec(0);
    }
  };

  const stopRecordingCleanup = () => {
    recordingActiveRef.current = false;
    if (timerRef.current !== null) {
      window.clearInterval(timerRef.current);
      timerRef.current = null;
    }
    if (segmentTimerRef.current !== null) {
      window.clearInterval(segmentTimerRef.current);
      segmentTimerRef.current = null;
    }
    try {
      if (mediaRecorderRef.current && mediaRecorderRef.current.state !== 'inactive') {
        mediaRecorderRef.current.stop();
      }
    } catch {
      // ignore
    }
    if (activeStreamRef.current) {
      activeStreamRef.current.getTracks().forEach((t) => t.stop());
      activeStreamRef.current = null;
    }
    try {
      speechRecRef.current?.stop();
    } catch {
      // ignore
    }
    setIsRecording(false);
  };

  const startHtmlAudioSyncLoop = (audio: HTMLAudioElement) => {
    clearKaraokeTimer();
    const tick = () => {
      if (!audioRef.current || audioRef.current !== audio) return;
      if (Number.isFinite(audio.duration) && audio.duration > 0) {
        const frac = Math.max(0, Math.min(1, audio.currentTime / audio.duration));
        setAudioCurrentSec(audio.currentTime);
        setAudioDurationSec(audio.duration);
        setAudioProgress(frac);
        setActiveSentenceIdx(findSentenceAtFraction(sentenceTimings, frac));
      }
      if (!audio.paused && !audio.ended) {
        rafRef.current = window.requestAnimationFrame(tick);
      }
    };
    rafRef.current = window.requestAnimationFrame(tick);
  };

  const startWeightedBrowserFallbackTimer = (startIdx: number, totalChars: number) => {
    clearKaraokeTimer();
    const startedAt = performance.now();
    // Typical speech pace ~14.5 chars/sec at 1.0x
    const estTotalMs = Math.max(3000, (totalChars / (14.5 * Math.max(0.6, playbackRate))) * 1000);
    const startFrac = sentenceTimings[startIdx]?.startFrac ?? 0;
    const spanFrac = Math.max(0.05, 1 - startFrac);

    karaokeTimerRef.current = window.setInterval(() => {
      const elapsed = performance.now() - startedAt;
      const frac = Math.min(1, startFrac + (elapsed / estTotalMs) * spanFrac);
      setAudioProgress(frac);
      setActiveSentenceIdx(findSentenceAtFraction(sentenceTimings, frac));
      if (frac >= 1) clearKaraokeTimer();
    }, 100);
  };

  const handleLanguageChange = async (lang: LanguageCode) => {
    stopAllAudio(true);
    setSelectedLang(lang);
    setAudioEngineLabel('');
    if (chapter.translations[lang] || !isOnline) return;

    const entries = Object.entries(chapter.translations) as Array<[LanguageCode, ChapterTranslation | undefined]>;
    const baseEntry =
      (chapter.translations['en-IN'] ? (['en-IN', chapter.translations['en-IN']] as const) : undefined) ??
      entries.find(([, tr]) => tr?.engine === 'sarvam-105b') ??
      entries.find(([, tr]) => tr?.engine === 'seed') ??
      entries.find(([, tr]) => Boolean(tr));
    if (!baseEntry || !baseEntry[1]) return;
    const [baseLang, base] = baseEntry;

    setIsTranslating(true);
    try {
      const res = await fetch('/api/translate', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          sourceLang: baseLang,
          targetLang: lang,
          summary: base.summary,
          audioScript: base.audioScript,
          feynmanPrompt: base.feynmanPrompt,
          takeaways: base.takeaways,
          concepts: chapter.keyConcepts.map(({ id, term, explanation }) => ({ id, term, explanation })),
        }),
      });
      if (res.ok) {
        const data = (await res.json()) as {
          fallback?: boolean;
          engine?: ChapterTranslation['engine'];
          summary?: string;
          audioScript?: string;
          feynmanPrompt?: string;
          takeaways?: string[];
          concepts?: ChapterTranslation['concepts'];
        };
        if (!data.fallback && data.summary) {
          onSaveTranslation(chapter.id, lang, {
            summary: data.summary,
            audioScript: data.audioScript || data.summary,
            feynmanPrompt: data.feynmanPrompt || base.feynmanPrompt,
            takeaways: data.takeaways || base.takeaways,
            ...(data.concepts && data.concepts.length > 0 ? { concepts: data.concepts } : {}),
            engine: data.engine || 'mayura-translate',
            updatedAt: Date.now(),
          });
        }
      }
    } finally {
      setIsTranslating(false);
    }
  };

  const handlePauseAudio = () => {
    if (audioRef.current && !audioRef.current.paused) {
      audioRef.current.pause();
      clearKaraokeTimer();
      setIsPlaying(false);
      setIsPaused(true);
      return;
    }
    if (usingBrowserTtsRef.current && isPlaying) {
      pauseBrowserTTS();
      clearKaraokeTimer();
      setIsPlaying(false);
      setIsPaused(true);
    }
  };

  const handleSeekFraction = (fraction: number) => {
    const clamped = Math.max(0, Math.min(1, fraction));
    setAudioProgress(clamped);
    setHasStartedAudio(clamped > 0 || isPlaying);
    setActiveSentenceIdx(findSentenceAtFraction(sentenceTimings, clamped));
    if (audioRef.current && Number.isFinite(audioRef.current.duration) && audioRef.current.duration > 0) {
      const targetSec = clamped * audioRef.current.duration;
      audioRef.current.currentTime = targetSec;
      setAudioCurrentSec(targetSec);
      if (!audioRef.current.paused) {
        startHtmlAudioSyncLoop(audioRef.current);
      }
    }
  };

  const handleToggleAudio = async (fromSentenceIdx?: number) => {
    // Pause in place when clicking the main button while playing
    if (isPlaying && fromSentenceIdx === undefined) {
      handlePauseAudio();
      return;
    }

    // Resume from exact paused position when clicking Play again
    if (isPaused && fromSentenceIdx === undefined) {
      if (audioRef.current) {
        audioRef.current.playbackRate = playbackRate;
        setIsPaused(false);
        setIsPlaying(true);
        await audioRef.current.play();
        startHtmlAudioSyncLoop(audioRef.current);
        return;
      }
      if (usingBrowserTtsRef.current) {
        resumeBrowserTTS();
        setIsPaused(false);
        setIsPlaying(true);
        return;
      }
    }

    // If audio is already loaded (e.g. Bulbul WAV) and user clicks a sentence, seek directly!
    if (
      fromSentenceIdx !== undefined &&
      audioRef.current &&
      Number.isFinite(audioRef.current.duration) &&
      audioRef.current.duration > 0
    ) {
      const frac = sentenceTimings[fromSentenceIdx]?.startFrac ?? 0;
      const targetSec = frac * audioRef.current.duration;
      audioRef.current.currentTime = targetSec;
      audioRef.current.playbackRate = playbackRate;
      setActiveSentenceIdx(fromSentenceIdx);
      setAudioProgress(frac);
      setAudioCurrentSec(targetSec);
      setHasStartedAudio(true);
      setIsPaused(false);
      setIsPlaying(true);
      await audioRef.current.play();
      startHtmlAudioSyncLoop(audioRef.current);
      return;
    }

    stopAllAudio(false);
    const startIdx = fromSentenceIdx ?? 0;
    const startFrac = sentenceTimings[startIdx]?.startFrac ?? 0;
    const scriptToRead =
      fromSentenceIdx !== undefined
        ? sentences.slice(fromSentenceIdx).join(' ')
        : activeTranslation.audioScript;

    setActiveSentenceIdx(startIdx);
    setAudioProgress(startFrac);
    setHasStartedAudio(true);
    setIsPaused(false);
    setIsLoadingAudio(true);
    setAudioEngineLabel('');

    try {
      const bulbul = await fetchAndCacheBulbulAudio({
        chapterId: chapter.id,
        language: selectedLang,
        text: activeTranslation.audioScript,
        pace: 1.0,
      });

      if (bulbul) {
        onMarkAudioCached(chapter.id, selectedLang);
        const url = URL.createObjectURL(bulbul.blob);
        audioUrlRef.current = url;
        const audio = new Audio(url);
        audio.playbackRate = playbackRate;
        audio.onloadedmetadata = () => {
          if (Number.isFinite(audio.duration) && audio.duration > 0) {
            setAudioDurationSec(audio.duration);
            if (startFrac > 0) {
              const targetSec = startFrac * audio.duration;
              audio.currentTime = targetSec;
              setAudioCurrentSec(targetSec);
            }
          }
        };
        audio.onplay = () => {
          setIsPlaying(true);
          setIsPaused(false);
          startHtmlAudioSyncLoop(audio);
        };
        audio.onended = () => {
          clearKaraokeTimer();
          setIsPlaying(false);
          setIsPaused(false);
          setAudioProgress(1);
          setActiveSentenceIdx(Math.max(0, sentences.length - 1));
          if (Number.isFinite(audio.duration)) setAudioCurrentSec(audio.duration);
        };
        audio.onerror = () => {
          clearKaraokeTimer();
          setIsPlaying(false);
          setIsPaused(false);
        };
        audioRef.current = audio;
        usingBrowserTtsRef.current = false;
        setAudioEngineLabel(
          bulbul.engine === 'cached' ? 'Cached Bulbul audio' : 'Sarvam Bulbul TTS'
        );
        setIsPlaying(true);
        try {
          await audio.play();
          if (audioRef.current === audio) {
            startHtmlAudioSyncLoop(audio);
          }
        } catch {
          if (audioRef.current === audio) {
            setIsPlaying(false);
          }
        }
        return;
      }

      const startCharOffset = sentenceTimings[startIdx]?.startChar ?? 0;
      const fullLen = Math.max(1, activeTranslation.audioScript.length);
      const started = speakWithBrowserTTS({
        text: scriptToRead,
        language: selectedLang,
        rate: playbackRate,
        onStart: () => {
          setIsPlaying(true);
          setIsPaused(false);
        },
        onBoundary: (charIndex) => {
          clearKaraokeTimer();
          const frac = Math.max(0, Math.min(1, (startCharOffset + charIndex) / fullLen));
          setAudioProgress(frac);
          setActiveSentenceIdx(findSentenceAtFraction(sentenceTimings, frac));
        },
        onEnd: () => {
          clearKaraokeTimer();
          usingBrowserTtsRef.current = false;
          setIsPlaying(false);
          setIsPaused(false);
          setAudioProgress(1);
          setActiveSentenceIdx(Math.max(0, sentences.length - 1));
        },
      });
      if (started) {
        usingBrowserTtsRef.current = true;
        setAudioEngineLabel('Offline device voice');
        setIsPlaying(true);
        startWeightedBrowserFallbackTimer(startIdx, scriptToRead.length);
      } else {
        setHasStartedAudio(false);
        setAudioProgress(0);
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

    const win = window as unknown as {
      SpeechRecognition?: new () => SpeechRecognitionInstance;
      webkitSpeechRecognition?: new () => SpeechRecognitionInstance;
    };
    const SpeechRecCtor = win.SpeechRecognition || win.webkitSpeechRecognition;

    if (isOnline && typeof navigator !== 'undefined' && navigator.mediaDevices?.getUserMedia) {
      try {
        const stream = await navigator.mediaDevices.getUserMedia({ audio: true });
        activeStreamRef.current = stream;
        recordingActiveRef.current = true;
        segmentSeqRef.current = 0;
        segmentTextsRef.current = [];
        inFlightSttRef.current = 0;
        const baseTranscript = transcript.trim();

        const blobToBase64 = (blob: Blob): Promise<string> =>
          new Promise((resolve, reject) => {
            const reader = new FileReader();
            reader.onloadend = () => {
              const dataUrl = typeof reader.result === 'string' ? reader.result : '';
              const commaIdx = dataUrl.indexOf(',');
              resolve(commaIdx >= 0 ? dataUrl.slice(commaIdx + 1) : '');
            };
            reader.onerror = () => reject(new Error('Failed to encode audio clip.'));
            reader.readAsDataURL(blob);
          });

        const startSegment = () => {
          if (!recordingActiveRef.current || !activeStreamRef.current) return;
          const segIndex = segmentSeqRef.current;
          segmentSeqRef.current += 1;
          const segChunks: Blob[] = [];
          const recorder = new MediaRecorder(activeStreamRef.current);
          recorder.ondataavailable = (ev) => {
            if (ev.data.size > 0) segChunks.push(ev.data);
          };
          recorder.onstop = async () => {
            const blob = new Blob(segChunks, { type: recorder.mimeType || 'audio/webm' });
            if (blob.size < 400) {
              if (!recordingActiveRef.current && inFlightSttRef.current === 0 && !segmentTextsRef.current.some(Boolean)) {
                setDojoError('Recording was too short or silent — please speak closer to your mic and try again.');
              }
              return;
            }

            inFlightSttRef.current += 1;
            setIsTranscribing(true);
            try {
              const audioBase64 = await blobToBase64(blob);
              const res = await fetch('/api/stt', {
                method: 'POST',
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify({
                  audioBase64,
                  mimeType: blob.type || 'audio/webm',
                  language: selectedLang,
                }),
              });
              const data = (await res.json().catch(() => ({}))) as {
                transcript?: string;
                empty?: boolean;
                error?: string;
              };
              if (!res.ok) {
                setDojoError(data.error || 'Could not transcribe audio with Saaras — please retry or type below.');
                return;
              }
              if (data.transcript && data.transcript.trim()) {
                segmentTextsRef.current[segIndex] = data.transcript.trim();
                const merged = [baseTranscript, ...segmentTextsRef.current]
                  .filter((part): part is string => Boolean(part && part.trim()))
                  .join(' ');
                setTranscript(merged);
                setTranscriptEngine('saaras');
                setDojoError('');
              } else if (
                data.empty &&
                !recordingActiveRef.current &&
                !segmentTextsRef.current.some(Boolean)
              ) {
                setDojoError('No speech detected — check your microphone input and try again.');
              }
            } catch {
              setDojoError('Network error while transcribing with Saaras — please retry or type below.');
            } finally {
              inFlightSttRef.current = Math.max(0, inFlightSttRef.current - 1);
              if (inFlightSttRef.current === 0) {
                setIsTranscribing(false);
              }
            }
          };

          recorder.start();
          mediaRecorderRef.current = recorder;
        };

        startSegment();
        // Rotate into a fresh standalone audio clip every 20s so every request stays
        // safely below Sarvam Saaras REST's 30-second maximum audio duration limit.
        segmentTimerRef.current = window.setInterval(() => {
          if (!recordingActiveRef.current) return;
          const prev = mediaRecorderRef.current;
          if (prev && prev.state !== 'inactive') {
            try {
              prev.stop();
            } catch {
              // ignore
            }
          }
          startSegment();
        }, 20_000);

        setIsRecording(true);
        return;
      } catch {
        stopRecordingCleanup();
        // Fall through to SpeechRecognition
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

  const handleCleanDictation = async () => {
    if (!transcript.trim()) return;
    setIsCleaningDictation(true);
    try {
      let cleaned = cleanDictationLocally(transcript, chapter.keyConcepts);
      let engine: DojoAttempt['transcriptEngine'] = 'dictate';
      if (isOnline) {
        try {
          const res = await fetch('/api/dictate', {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({
              rawText: transcript,
              language: selectedLang,
              concepts: chapter.keyConcepts,
            }),
          });
          if (res.ok) {
            const data = (await res.json()) as { text?: string; engine?: string };
            if (data.text) cleaned = data.text;
            if (data.engine === 'dictate') engine = 'dictate';
          }
        } catch {
          // Local cleanup applied
        }
      }
      setTranscript(cleaned);
      setTranscriptEngine(engine);
    } finally {
      setIsCleaningDictation(false);
    }
  };

  const handleGetSocraticHint = async () => {
    setIsLoadingHint(true);
    try {
      let hintText = buildSocraticHintLocally(
        chapter.chapterTitle,
        chapter.keyConcepts,
        transcript
      ).hint;
      if (isOnline) {
        try {
          const res = await fetch('/api/token-factory/hint', {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({
              model: 'sarvam-105b',
              chapterTitle: chapter.chapterTitle,
              transcript,
              targetLang: selectedLang,
              concepts: chapter.keyConcepts,
            }),
          });
          if (res.ok) {
            const data = (await res.json()) as { hint?: string };
            if (data.hint) hintText = data.hint;
          }
        } catch {
          // Local Socratic hint ready
        }
      }
      setSocraticHint(hintText);
    } finally {
      setIsLoadingHint(false);
    }
  };

  const isCachedAudio = chapter.offlineCachedAudioLangs.includes(selectedLang);
  const audioProgressPct = Math.round(Math.max(0, Math.min(1, audioProgress)) * 100);
  const displaySentenceCount = hasStartedAudio ? activeSentenceIdx + 1 : 0;
  const ringPct = Math.min(100, Math.round((elapsedSeconds / 60) * 100));
  const timerLabel = `${Math.min(60, elapsedSeconds)}s`;

  return (
    <div className="kinetic-enter">
      {/* Flat poster subheader band */}
      <div className="border-b border-ink bg-poster">
        <div className="mx-auto max-w-[1440px] px-4 py-6 sm:px-6">
          <div className="flex flex-wrap items-center justify-between gap-4">
            <button
              type="button"
              onClick={onBack}
              className="inline-flex items-center gap-1.5 font-mono text-xs font-semibold uppercase text-ink hover:underline cursor-pointer"
            >
              <ArrowLeft className="h-3.5 w-3.5" aria-hidden="true" />
              <span>(Back to Studio)</span>
            </button>

            <div className="flex items-center gap-2 font-mono text-xs">
              <Languages className="h-4 w-4 text-ink" aria-hidden="true" />
              <label htmlFor="reader-lang-select" className="font-semibold uppercase text-ink">
                Lang
              </label>
              <select
                id="reader-lang-select"
                value={selectedLang}
                onChange={(e) => void handleLanguageChange(e.target.value as LanguageCode)}
                className="border border-ink bg-surface px-2.5 py-1.5 text-xs font-semibold text-ink"
              >
                {SUPPORTED_LANGUAGES.map((l) => (
                  <option key={l.code} value={l.code}>
                    {l.label} ({l.nativeLabel})
                  </option>
                ))}
              </select>
            </div>
          </div>

          <div className="mt-4 flex flex-col gap-4 sm:flex-row sm:items-end sm:justify-between">
            <div>
              <p className="font-mono text-xs uppercase text-ink-muted">
                {chapter.bookTitle} · {chapter.author} · {chapter.readingMinutes} min read
                {chapter.translations[selectedLang] ? '' : ' · showing English base'}
              </p>
              <h1 className="mt-1 font-display text-3xl sm:text-5xl font-bold tracking-tight text-ink">
                <PixelScrambleText text={chapter.chapterTitle} motionEnabled={motionEnabled} />
              </h1>
            </div>
            <div className="hidden w-40 shrink-0 sm:block">
              <KineticPixelGlyphs
                text={latestResult ? `${latestResult.overallScore}%` : `${String(Math.min(60, elapsedSeconds)).padStart(2, '0')}S`}
                motionEnabled={motionEnabled}
                compact
                caption="Live Dojo readout"
              />
            </div>
          </div>
        </div>
      </div>

      <KineticMarquee
        direction="left"
        variant="ink"
        speed="fast"
        items={[
          '60S FEYNMAN DOJO',
          'BULBUL TTS',
          'MAYURA TRANSLATE',
          'SAARAS STT',
          'DICTATE CLEAN',
          'TOKEN FACTORY',
          'SAMVAAD VOICE TUTOR',
          'SARVAM PRISM',
          'CONTENT STUDIO',
          'INDUS COWORK',
        ]}
      />

      {/* Hairline-divided 2-zone workspace */}
      <div className="mx-auto max-w-[1440px] grid grid-cols-1 lg:grid-cols-12">
        {/* LEFT (7 cols) */}
        <div className="space-y-6 border-b border-ink p-4 sm:p-6 lg:col-span-7 lg:border-b-0 lg:border-r">
          <section className="border border-ink bg-surface p-4 sm:p-6">
            <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
              <div className="flex items-center gap-3 min-w-0">
                <button
                  type="button"
                  onClick={() => void handleToggleAudio()}
                  disabled={isLoadingAudio}
                  aria-label={
                    isPlaying
                      ? 'Pause audio brief'
                      : isPaused
                        ? 'Resume audio brief'
                        : 'Play audio brief'
                  }
                  className="poster-btn-vermilion flex h-12 w-12 items-center justify-center shrink-0 cursor-pointer"
                >
                  {isLoadingAudio ? (
                    <Loader2 className="h-5 w-5 animate-spin" aria-hidden="true" />
                  ) : isPlaying ? (
                    <Pause className="h-5 w-5" aria-hidden="true" />
                  ) : (
                    <Play className="h-5 w-5 translate-x-[1px]" aria-hidden="true" />
                  )}
                </button>
                <div className="min-w-0">
                  <h2 className="font-mono text-xs font-bold uppercase text-ink">
                    Audio Brief ({SUPPORTED_LANGUAGES.find((l) => l.code === selectedLang)?.label})
                  </h2>
                  <p className="text-xs text-ink-muted truncate">
                    {isPaused
                      ? 'Paused · tap play to resume'
                      : audioEngineLabel ||
                        (isCachedAudio
                          ? 'Cached on device for offline playback'
                          : 'Bulbul TTS with offline voice fallback')}
                  </p>
                </div>
              </div>

              <div className="flex items-center justify-between gap-2 sm:justify-end">
                <div className="flex items-center gap-2">
                  <div className="flex h-5 items-end gap-0.5" aria-hidden="true">
                    {[0, 120, 240, 80, 180].map((delay, idx) => (
                      <span
                        key={idx}
                        className={`w-1 bg-ink ${isPlaying ? 'audio-wave-bar h-4' : 'h-1.5 opacity-30'}`}
                        style={isPlaying ? { animationDelay: `${delay}ms` } : undefined}
                      />
                    ))}
                  </div>
                  <span className="font-mono text-[11px] font-semibold text-ink-muted tabular-nums">
                    {audioDurationSec > 0
                      ? `${formatAudioTime(audioCurrentSec)} / ${formatAudioTime(audioDurationSec)}`
                      : isPaused
                        ? 'Paused'
                        : 'Ready'}
                  </span>
                </div>

                <div className="flex items-center gap-2">
                  {(hasStartedAudio || isPaused || isPlaying) && (
                    <button
                      type="button"
                      onClick={() => stopAllAudio(true)}
                      aria-label="Restart audio brief"
                      title="Restart from beginning"
                      className="inline-flex h-8 w-8 items-center justify-center border border-ink bg-bone text-ink hover:bg-poster cursor-pointer"
                    >
                      <RotateCcw className="h-3.5 w-3.5" aria-hidden="true" />
                    </button>
                  )}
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
                    className="h-8 border border-ink bg-bone px-2 font-mono text-xs font-semibold text-ink tabular-nums"
                  >
                    <option value={0.85}>0.85x</option>
                    <option value={1}>1.0x</option>
                    <option value={1.25}>1.25x</option>
                    <option value={1.5}>1.5x</option>
                  </select>
                </div>
              </div>
            </div>

            <div className="mt-4 flex items-center gap-3">
              <div
                role="slider"
                tabIndex={0}
                aria-label="Audio brief progress"
                aria-valuemin={0}
                aria-valuemax={100}
                aria-valuenow={audioProgressPct}
                onClick={(e) => {
                  const rect = e.currentTarget.getBoundingClientRect();
                  if (rect.width > 0) {
                    handleSeekFraction((e.clientX - rect.left) / rect.width);
                  }
                }}
                onKeyDown={(e) => {
                  if (e.key === 'ArrowRight') handleSeekFraction(audioProgress + 0.1);
                  if (e.key === 'ArrowLeft') handleSeekFraction(audioProgress - 0.1);
                }}
                className="relative h-3 flex-1 border border-ink bg-bone cursor-pointer"
              >
                <div
                  className="h-full bg-vermilion transition-[width] duration-100 ease-linear"
                  style={{ width: `${audioProgressPct}%` }}
                />
              </div>
              <span className="font-mono text-xs font-semibold text-ink tabular-nums shrink-0">
                {displaySentenceCount}/{Math.max(1, sentences.length)}
              </span>
            </div>

            <div className="mt-4 divide-y divide-ink/15 border border-ink bg-bone">
              <p className="px-3.5 py-2 font-mono text-[10px] uppercase text-ink-subtle">
                Click any sentence to jump audio playback
              </p>
              {sentences.map((sentence, idx) => {
                const active = hasStartedAudio && idx === activeSentenceIdx;
                return (
                  <button
                    key={idx}
                    type="button"
                    onClick={() => void handleToggleAudio(idx)}
                    className={`block w-full border-l-4 px-3.5 py-2.5 text-left text-sm leading-relaxed transition-all duration-150 cursor-pointer ${
                      active
                        ? 'border-l-vermilion bg-poster pl-4 sm:pl-5 font-semibold text-ink'
                        : 'border-l-transparent text-ink-muted hover:bg-surface hover:pl-4 hover:text-ink'
                    }`}
                  >
                    {sentence}
                  </button>
                );
              })}
            </div>
          </section>

          <section className="border border-ink bg-surface p-6">
            <div className="flex items-center justify-between gap-2">
              <h2 className="font-mono text-xs font-bold uppercase text-ink">Core Summary</h2>
              {isTranslating && (
                <span className="inline-flex items-center gap-1.5 font-mono text-xs text-cobalt">
                  <Loader2 className="h-3.5 w-3.5 animate-spin" aria-hidden="true" />
                  Translating with Mayura…
                </span>
              )}
            </div>
            <p className="mt-3 text-[15px] leading-relaxed text-ink">
              {activeTranslation.summary}
            </p>

            <h3 className="mt-6 font-mono text-xs font-bold uppercase text-ink">Key Takeaways</h3>
            <ul className="mt-3 divide-y divide-ink/15 border-t border-ink">
              {activeTranslation.takeaways.map((item, idx) => (
                <li key={idx} className="flex items-start gap-3 py-3 text-sm leading-relaxed text-ink-muted">
                  <span className="font-mono text-xs font-bold text-vermilion tabular-nums shrink-0">
                    0{idx + 1}
                  </span>
                  <span>{item}</span>
                </li>
              ))}
            </ul>
          </section>

          <section>
            <div className="flex items-center justify-between gap-2">
              <h2 className="font-mono text-xs font-bold uppercase text-ink">Anchor Concepts</h2>
              <span className="font-mono text-xs text-ink-muted tabular-nums">
                [{liveCoveredTerms.size}/{chapter.keyConcepts.length} spotted]
              </span>
            </div>
            <div className="mt-3 grid grid-cols-1 gap-0 border-l border-t border-ink sm:grid-cols-2">
              {displayedConcepts.map((c) => {
                const liveHit = liveCoveredTerms.has(c.term);
                const scoredHit = latestResult?.coveredConcepts.includes(c.term);
                const highlighted = liveHit || scoredHit;
                return (
                  <div
                    key={c.id}
                    className={`border-b border-r border-ink p-4 transition-colors ${
                      highlighted ? 'bg-sage-soft' : 'bg-surface'
                    }`}
                  >
                    <div className="flex items-center justify-between gap-2">
                      <h3 className="font-mono text-xs font-bold uppercase text-ink">{c.displayTerm}</h3>
                      {highlighted && (
                        <CheckCircle2
                          className="h-4 w-4 text-sage shrink-0"
                          aria-label={liveHit ? 'Detected in draft' : 'Covered in recap'}
                        />
                      )}
                    </div>
                    <p className="mt-1.5 text-xs leading-relaxed text-ink-muted">
                      {c.displayExplanation}
                    </p>
                  </div>
                );
              })}
            </div>
          </section>
        </div>

        {/* RIGHT (5 cols) */}
        <aside className="space-y-6 p-4 sm:p-6 lg:col-span-5">
          <section className="border border-ink bg-surface p-5 sm:p-6">
            <div className="flex items-center justify-between gap-3">
              <div>
                <h2 className="font-display text-xl font-bold text-ink">
                  60s Feynman Dojo
                </h2>
                <p className="font-mono text-[11px] uppercase text-ink-muted">
                  Teach back aloud or in writing
                </p>
              </div>
              <LiveRecallRing
                percent={ringPct}
                size={48}
                label={timerLabel}
                colorClass={isRecording ? 'stroke-crimson' : 'stroke-saffron'}
              />
            </div>

            <p className="mt-4 border border-ink bg-poster p-3.5 text-sm font-medium leading-relaxed text-ink">
              {activeTranslation.feynmanPrompt}
            </p>

            {/* Real-time concept detector */}
            <div className="mt-4">
              <div className="flex items-center justify-between font-mono text-[11px] font-semibold uppercase text-ink-muted">
                <span>Live concept detector</span>
                <span className="tabular-nums text-ink">{liveCoveragePct}%</span>
              </div>
              <div className="mt-2 flex flex-wrap gap-1.5">
                {displayedConcepts.map((c) => {
                  const hit = liveCoveredTerms.has(c.term);
                  return (
                    <span
                      key={c.id}
                      className={`inline-flex items-center gap-1 border border-ink px-2 py-1 font-mono text-[11px] font-semibold transition-colors ${
                        hit ? 'bg-sage text-white border-sage' : 'bg-bone text-ink-muted'
                      }`}
                    >
                      {hit && <Check className="h-3 w-3 shrink-0" aria-hidden="true" />}
                      <span>{c.displayTerm}</span>
                    </span>
                  );
                })}
              </div>
            </div>

            <div className="mt-4 flex flex-wrap items-center gap-2">
              <button
                type="button"
                onClick={() => void handleToggleRecording()}
                className={`inline-flex items-center gap-2 border border-ink px-3.5 py-2 font-mono text-[11px] font-semibold uppercase transition-colors cursor-pointer whitespace-nowrap ${
                  isRecording
                    ? 'bg-crimson text-white'
                    : 'bg-ink text-poster hover:bg-vermilion hover:text-white'
                }`}
              >
                {isRecording ? (
                  <>
                    <Square className="h-3.5 w-3.5" aria-hidden="true" />
                    <span>Stop</span>
                  </>
                ) : (
                  <>
                    <Mic className="h-3.5 w-3.5" aria-hidden="true" />
                    <span>Record</span>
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
                className="inline-flex items-center gap-1 border border-vermilion bg-transparent px-2.5 py-2 font-mono text-[11px] font-semibold uppercase text-vermilion hover:bg-vermilion hover:text-white transition-colors cursor-pointer whitespace-nowrap"
              >
                <Sparkles className="h-3.5 w-3.5" aria-hidden="true" />
                <span>Sample</span>
              </button>

              <button
                type="button"
                disabled={isCleaningDictation || !transcript.trim()}
                onClick={() => void handleCleanDictation()}
                className="border border-cobalt bg-transparent px-2.5 py-2 font-mono text-[11px] font-semibold uppercase text-cobalt hover:bg-cobalt hover:text-white transition-colors disabled:opacity-40 cursor-pointer whitespace-nowrap"
              >
                {isCleaningDictation ? 'Cleaning…' : 'Clean fillers'}
              </button>

              <button
                type="button"
                disabled={isLoadingHint}
                onClick={() => void handleGetSocraticHint()}
                className="poster-btn-ghost px-2.5 py-2 font-mono text-[11px] font-semibold uppercase cursor-pointer whitespace-nowrap"
              >
                {isLoadingHint ? 'Thinking…' : 'Socratic hint'}
              </button>
            </div>

            {socraticHint && (
              <div className="mt-3 border border-ink bg-cobalt-soft px-3.5 py-2.5 text-xs leading-relaxed text-ink">
                <span className="font-mono font-bold uppercase text-cobalt">Token Factory hint: </span>
                {socraticHint}
              </div>
            )}

            {isTranscribing && (
              <p className="mt-3 inline-flex items-center gap-2 font-mono text-xs text-cobalt">
                <Loader2 className="h-3.5 w-3.5 animate-spin" aria-hidden="true" />
                Transcribing speech with Saaras…
              </p>
            )}

            <div className="mt-4">
              <label htmlFor="dojo-transcript" className="block font-mono text-[11px] font-bold uppercase text-ink">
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
                className="mt-1.5 w-full border border-ink bg-bone p-3 text-sm leading-relaxed text-ink placeholder:text-ink-subtle focus:bg-surface"
              />
            </div>

            {dojoError && (
              <p role="alert" className="mt-3 font-mono text-xs font-semibold text-crimson">
                {dojoError}
              </p>
            )}

            <button
              type="button"
              onClick={() => void handleScoreRecap()}
              disabled={isScoring}
              className="poster-btn-vermilion mt-4 inline-flex w-full items-center justify-center gap-2 py-2.5 font-mono text-xs uppercase tracking-wide cursor-pointer"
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

          {latestResult && (
            <section className="border border-ink bg-surface p-6" aria-live="polite">
              <div className="flex items-start justify-between gap-4 border-b border-ink pb-4">
                <div>
                  <p className="font-mono text-[10px] font-semibold uppercase text-ink-muted">
                    {latestResult.scoringEngine === 'sarvam-prism'
                      ? 'Sarvam Prism decision rubric'
                      : 'Local offline rubric · queued for Prism'}
                  </p>
                  <h3 className="mt-1 font-display text-2xl font-bold text-ink">
                    {latestResult.verdict}
                  </h3>
                </div>
                <LiveRecallRing percent={latestResult.overallScore} size={52} />
              </div>

              <div className="mt-5 space-y-2.5">
                {latestResult.probabilities.map((p) => {
                  const pct = Math.round(p.probability * 100);
                  const barColor =
                    p.label === 'Ready to teach'
                      ? 'bg-sage'
                      : p.label === 'Partial recall'
                      ? 'bg-vermilion'
                      : 'bg-crimson';
                  return (
                    <div key={p.label}>
                      <div className="flex items-center justify-between font-mono text-xs font-semibold">
                        <span className="text-ink">{p.label}</span>
                        <span className="tabular-nums text-ink">{pct}%</span>
                      </div>
                      <div className="mt-1 h-2.5 w-full border border-ink bg-bone">
                        <div
                          className={`h-full transition-all duration-500 ${barColor}`}
                          style={{ width: `${Math.max(2, pct)}%` }}
                        />
                      </div>
                    </div>
                  );
                })}
              </div>

              <div className="mt-6 space-y-3 border-t border-ink pt-4">
                {latestResult.dimensions.map((d) => (
                  <div key={d.dimension} className="text-xs">
                    <div className="flex items-center justify-between font-mono font-bold text-ink">
                      <span>{d.dimension}</span>
                      <span className="tabular-nums text-ink-muted">
                        {d.score}/100 · p={d.confidence.toFixed(2)}
                      </span>
                    </div>
                    <p className="mt-0.5 text-ink-muted">{d.rationale}</p>
                  </div>
                ))}
              </div>

              <p className="mt-5 border border-ink bg-poster p-3.5 text-xs font-medium leading-relaxed text-ink">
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
                    className="poster-btn-ghost inline-flex w-full items-center justify-center gap-1.5 py-2 font-mono text-xs uppercase cursor-pointer"
                  >
                    <Plus className="h-3.5 w-3.5" aria-hidden="true" />
                    <span>
                      Send {latestResult.missedConcepts.length} missed concept
                      {latestResult.missedConcepts.length === 1 ? '' : 's'} to Cards
                    </span>
                  </button>
                  {cardsAddedBanner && (
                    <p className="mt-2 text-center font-mono text-[11px] font-semibold text-sage">
                      Added to SM-2 flashcard queue.
                    </p>
                  )}
                </div>
              )}
            </section>
          )}

          {attempts.length > 0 && (
            <section className="border border-ink bg-surface p-5">
              <h3 className="font-mono text-xs font-bold uppercase text-ink">Recent Recaps</h3>
              <ul className="mt-3 divide-y divide-ink/20">
                {attempts.slice(0, 4).map((att) => (
                  <li key={att.id} className="flex items-center justify-between py-2.5 font-mono text-xs">
                    <span className="truncate pr-3 text-ink-muted">
                      {new Date(att.createdAt).toLocaleDateString()} · {att.result.verdict}
                    </span>
                    <span className="font-bold text-ink tabular-nums shrink-0">
                      {att.result.overallScore}%
                    </span>
                  </li>
                ))}
              </ul>
            </section>
          )}

          <DojoExtensions
            chapter={chapter}
            selectedLang={selectedLang}
            summary={activeTranslation.summary}
            audioScript={activeTranslation.audioScript}
            missedConcepts={latestResult?.missedConcepts ?? []}
            isOnline={isOnline}
          />
        </aside>
      </div>
    </div>
  );
}
