import {
  Bot,
  CalendarClock,
  ChevronRight,
  Download,
  Loader2,
  Mic,
  PhoneCall,
  Sparkles,
  Square,
  Volume2,
} from 'lucide-react';
import { useEffect, useRef, useState } from 'react';
import { speakWithBrowserTTS, stopBrowserTTS } from '../lib/audioService';
import {
  buildCoworkStudyPlan,
  buildSrtPreview,
  buildVoiceAgentTurns,
  type TokenFactoryModel,
  type VoiceTutorTurn,
} from '../lib/sarvamWorkflows';
import type { Chapter, LanguageCode } from '../types';

interface DojoExtensionsProps {
  chapter: Chapter;
  selectedLang: LanguageCode;
  summary: string;
  audioScript: string;
  missedConcepts: string[];
  isOnline: boolean;
}

function downloadJson(filename: string, data: unknown) {
  const blob = new Blob([JSON.stringify(data, null, 2)], { type: 'application/json' });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = filename;
  a.click();
  URL.revokeObjectURL(url);
}

function downloadText(filename: string, content: string, mimeType = 'text/plain;charset=utf-8') {
  const blob = new Blob([content], { type: mimeType });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = filename;
  a.click();
  URL.revokeObjectURL(url);
}

export function DojoExtensions({
  chapter,
  selectedLang,
  summary,
  audioScript,
  missedConcepts,
  isOnline,
}: DojoExtensionsProps) {
  const [turns, setTurns] = useState<VoiceTutorTurn[] | null>(null);
  const [turnIndex, setTurnIndex] = useState(0);
  const [showHint, setShowHint] = useState(false);
  const [isLoadingVoice, setIsLoadingVoice] = useState(false);
  const [voiceEngineLabel, setVoiceEngineLabel] = useState('');

  // Spoken/typed reply for the active Voice Tutor turn
  const [replyText, setReplyText] = useState('');
  const [isRecordingReply, setIsRecordingReply] = useState(false);
  const [isTranscribingReply, setIsTranscribingReply] = useState(false);
  const [replyError, setReplyError] = useState('');
  const [turnFeedback, setTurnFeedback] = useState<{ hit: boolean; message: string } | null>(null);
  const mediaRecorderRef = useRef<MediaRecorder | null>(null);
  const mediaStreamRef = useRef<MediaStream | null>(null);
  const audioChunksRef = useRef<Blob[]>([]);

  const [isExportingStudio, setIsExportingStudio] = useState(false);
  const [studioStatus, setStudioStatus] = useState('');
  const [isSendingCowork, setIsSendingCowork] = useState(false);
  const [coworkStatus, setCoworkStatus] = useState('');

  const [tfModel, setTfModel] = useState<TokenFactoryModel>('sarvam-105b');

  const cleanupMic = () => {
    if (mediaRecorderRef.current && mediaRecorderRef.current.state !== 'inactive') {
      mediaRecorderRef.current.stop();
    }
    mediaRecorderRef.current = null;
    if (mediaStreamRef.current) {
      mediaStreamRef.current.getTracks().forEach((t) => t.stop());
      mediaStreamRef.current = null;
    }
    setIsRecordingReply(false);
  };

  useEffect(() => {
    cleanupMic();
    setTurns(null);
    setTurnIndex(0);
    setShowHint(false);
    setReplyText('');
    setReplyError('');
    setTurnFeedback(null);
    setVoiceEngineLabel('');
  }, [chapter.id, selectedLang]);

  useEffect(() => {
    return () => {
      cleanupMic();
    };
  }, []);

  const handleStartVoiceTutor = async () => {
    cleanupMic();
    setIsLoadingVoice(true);
    setShowHint(false);
    setTurnIndex(0);
    setReplyText('');
    setReplyError('');
    setTurnFeedback(null);

    try {
      let nextTurns = buildVoiceAgentTurns(chapter);
      let engine = 'Samvaad offline drill';

      if (isOnline) {
        try {
          const res = await fetch('/api/voice-agents/session', {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({
              chapterTitle: chapter.chapterTitle,
              language: selectedLang,
              concepts: chapter.keyConcepts,
            }),
          });
          if (res.ok) {
            const data = (await res.json()) as {
              turns?: VoiceTutorTurn[];
              engine?: string;
            };
            if (Array.isArray(data.turns) && data.turns.length > 0) {
              nextTurns = data.turns;
              engine =
                data.engine === 'voice-agents'
                  ? 'Samvaad Voice Agent'
                  : 'Samvaad local Socratic script';
            }
          }
        } catch {
          // Local turns ready
        }
      }

      setTurns(nextTurns);
      setVoiceEngineLabel(engine);
      if (nextTurns[0]) {
        speakWithBrowserTTS({
          text: nextTurns[0].prompt,
          language: selectedLang,
          rate: 1.0,
        });
      }
    } finally {
      setIsLoadingVoice(false);
    }
  };

  const transcribeReplyBlob = async (blob: Blob) => {
    if (blob.size < 200) {
      setReplyError('Recording was empty — hold/speak clearly and try again.');
      return;
    }
    setIsTranscribingReply(true);
    setReplyError('');
    try {
      const base64 = await new Promise<string>((resolve, reject) => {
        const reader = new FileReader();
        reader.onloadend = () => {
          const result = typeof reader.result === 'string' ? reader.result : '';
          resolve(result.includes(',') ? result.split(',')[1] || '' : result);
        };
        reader.onerror = () => reject(new Error('Failed to read audio clip'));
        reader.readAsDataURL(blob);
      });
      const res = await fetch('/api/stt', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          audioBase64: base64,
          mimeType: blob.type || 'audio/webm',
          language: selectedLang,
        }),
      });
      const data = (await res.json()) as { transcript?: string; error?: string; empty?: boolean };
      if (!res.ok) {
        setReplyError(data.error || 'Saaras could not transcribe your answer.');
        return;
      }
      const text = (data.transcript || '').trim();
      if (!text) {
        setReplyError('No speech detected — please speak closer to the mic and try again.');
        return;
      }
      setReplyText((prev) => (prev ? `${prev} ${text}` : text));
    } catch {
      setReplyError('Could not reach Saaras STT. You can type your answer instead.');
    } finally {
      setIsTranscribingReply(false);
    }
  };

  const handleToggleReplyMic = async () => {
    if (isRecordingReply) {
      cleanupMic();
      return;
    }
    setReplyError('');
    stopBrowserTTS();
    try {
      const stream = await navigator.mediaDevices.getUserMedia({ audio: true });
      mediaStreamRef.current = stream;
      audioChunksRef.current = [];
      const recorder = new MediaRecorder(stream);
      mediaRecorderRef.current = recorder;

      recorder.ondataavailable = (ev) => {
        if (ev.data && ev.data.size > 0) audioChunksRef.current.push(ev.data);
      };
      recorder.onstop = () => {
        const blob = new Blob(audioChunksRef.current, { type: recorder.mimeType || 'audio/webm' });
        audioChunksRef.current = [];
        if (mediaStreamRef.current) {
          mediaStreamRef.current.getTracks().forEach((t) => t.stop());
          mediaStreamRef.current = null;
        }
        setIsRecordingReply(false);
        void transcribeReplyBlob(blob);
      };
      recorder.start();
      setIsRecordingReply(true);
    } catch {
      setReplyError('Microphone access was blocked. Allow mic permission or type your answer below.');
    }
  };

  const handleCheckTurnAnswer = () => {
    if (!turns) return;
    const current = turns[turnIndex];
    const cleanReply = replyText.trim().toLowerCase();
    if (!cleanReply) {
      setReplyError('Speak or type a short answer first.');
      return;
    }
    setReplyError('');
    const sourceConcept = chapter.keyConcepts[turnIndex] || chapter.keyConcepts[0];
    const checks = [
      current.targetConcept,
      sourceConcept?.term || '',
      ...(sourceConcept?.keywords || []),
    ]
      .map((s) => s.trim().toLowerCase())
      .filter((s) => s.length >= 2);
    const matched = checks.some((kw) => cleanReply.includes(kw)) || cleanReply.split(/\s+/).length >= 6;
    setTurnFeedback(
      matched
        ? { hit: true, message: `Nice recall! You addressed "${current.targetConcept}".` }
        : { hit: false, message: `Good start — try mentioning "${current.targetConcept}" or tap Reveal hint.` }
    );
  };

  const handleExportContentStudio = async () => {
    setIsExportingStudio(true);
    setStudioStatus('');

    try {
      let srtContent = buildSrtPreview(audioScript);
      let engineLabel = 'offline-studio';

      if (isOnline) {
        try {
          const res = await fetch('/api/content-studio/export', {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({
              chapterId: chapter.id,
              bookTitle: chapter.bookTitle,
              chapterTitle: chapter.chapterTitle,
              scriptText: audioScript,
              sourceLanguage: selectedLang,
              targetLanguages: ['hi-IN', 'ta-IN', 'te-IN', 'bn-IN', 'mr-IN'],
            }),
          });
          if (res.ok) {
            const payload = (await res.json()) as { srtPreview?: string; engine?: string };
            if (typeof payload.srtPreview === 'string' && payload.srtPreview.trim()) {
              srtContent = payload.srtPreview;
            }
            if (payload.engine) engineLabel = payload.engine;
          }
        } catch {
          // Use offline SRT cues
        }
      }

      const filename = `${chapter.id}-${selectedLang}.srt`;
      downloadText(filename, srtContent, 'application/x-subrip;charset=utf-8');
      setStudioStatus(`Downloaded ${filename} (${engineLabel === 'offline-studio' ? 'offline SRT cues' : `live via ${engineLabel}`}).`);
    } finally {
      setIsExportingStudio(false);
    }
  };

  const handleSendCowork = async () => {
    setIsSendingCowork(true);
    setCoworkStatus('');

    try {
      let payload: unknown = buildCoworkStudyPlan({
        bookTitle: chapter.bookTitle,
        chapterTitle: chapter.chapterTitle,
        readingMinutes: chapter.readingMinutes,
        missedConcepts,
        summary,
      });
      let delivered = false;

      if (isOnline) {
        try {
          const res = await fetch('/api/cowork/handoff', {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({
              bookTitle: chapter.bookTitle,
              chapterTitle: chapter.chapterTitle,
              readingMinutes: chapter.readingMinutes,
              missedConcepts,
              summary,
            }),
          });
          if (res.ok) {
            const data = (await res.json()) as { delivered?: boolean };
            payload = data;
            delivered = Boolean(data.delivered);
          }
        } catch {
          // Fallback to manifest download
        }
      }

      if (!delivered) {
        downloadJson(`${chapter.id}-cowork-plan.json`, payload);
        setCoworkStatus('Saved Cowork task manifest (Calendar, Notes, Gmail).');
      } else {
        setCoworkStatus('Dispatched study plan directly to Cowork webhook.');
      }
    } finally {
      setIsSendingCowork(false);
    }
  };

  const activeTurn = turns ? turns[turnIndex] : null;

  return (
    <div className="space-y-4">
      {/* Voice Agents (Samvaad) Socratic Drill */}
      <section className="border border-ink bg-surface p-5">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-2.5">
            <div className="flex h-9 w-9 items-center justify-center border border-ink bg-cobalt-soft text-cobalt">
              <PhoneCall className="h-4 w-4" aria-hidden="true" />
            </div>
            <div>
              <h3 className="font-mono text-xs font-bold uppercase text-ink">
                Voice Tutor (Samvaad)
              </h3>
              <p className="text-xs text-ink-muted">
                {voiceEngineLabel || '3-turn spoken Socratic recall drill'}
              </p>
            </div>
          </div>
          <button
            type="button"
            disabled={isLoadingVoice}
            onClick={() => void handleStartVoiceTutor()}
            className="poster-btn-ghost inline-flex items-center gap-1.5 px-3 py-1.5 font-mono text-[11px] uppercase cursor-pointer"
          >
            {isLoadingVoice ? (
              <Loader2 className="h-3.5 w-3.5 animate-spin" aria-hidden="true" />
            ) : (
              <Bot className="h-3.5 w-3.5" aria-hidden="true" />
            )}
            <span>{turns ? 'Restart' : 'Start drill'}</span>
          </button>
        </div>

        {activeTurn && (
          <div className="mt-4 border border-ink bg-bone p-4 space-y-3">
            <div className="flex items-center justify-between font-mono text-[11px] font-semibold uppercase text-ink-muted">
              <span>
                Turn {activeTurn.step}/{turns!.length} · {activeTurn.targetConcept}
              </span>
              <button
                type="button"
                aria-label="Read tutor prompt aloud"
                onClick={() =>
                  speakWithBrowserTTS({
                    text: activeTurn.prompt,
                    language: selectedLang,
                    rate: 1.0,
                  })
                }
                className="inline-flex items-center gap-1 text-cobalt hover:underline cursor-pointer"
              >
                <Volume2 className="h-3.5 w-3.5" aria-hidden="true" />
                <span>Replay Q</span>
              </button>
            </div>

            <p className="text-sm font-medium leading-relaxed text-ink">
              {activeTurn.prompt}
            </p>

            {/* Answer by voice or typing */}
            <div className="space-y-2 border-t border-ink/20 pt-3">
              <div className="flex flex-wrap items-center gap-2">
                <button
                  type="button"
                  disabled={isTranscribingReply}
                  onClick={() => void handleToggleReplyMic()}
                  className={
                    isRecordingReply
                      ? 'poster-btn-vermilion inline-flex items-center gap-1.5 px-3 py-1.5 font-mono text-[11px] uppercase cursor-pointer'
                      : 'poster-btn-ink inline-flex items-center gap-1.5 px-3 py-1.5 font-mono text-[11px] uppercase cursor-pointer'
                  }
                >
                  {isTranscribingReply ? (
                    <Loader2 className="h-3.5 w-3.5 animate-spin" aria-hidden="true" />
                  ) : isRecordingReply ? (
                    <Square className="h-3 w-3" aria-hidden="true" />
                  ) : (
                    <Mic className="h-3.5 w-3.5" aria-hidden="true" />
                  )}
                  <span>
                    {isTranscribingReply
                      ? 'Transcribing…'
                      : isRecordingReply
                        ? 'Stop & send'
                        : 'Speak answer'}
                  </span>
                </button>
                <button
                  type="button"
                  onClick={handleCheckTurnAnswer}
                  className="poster-btn-ghost px-3 py-1.5 font-mono text-[11px] uppercase cursor-pointer"
                >
                  Check reply
                </button>
              </div>
              <textarea
                rows={2}
                value={replyText}
                onChange={(e) => setReplyText(e.target.value)}
                placeholder="Speak with the mic button above or type your answer here…"
                className="w-full border border-ink bg-surface px-3 py-2 text-xs text-ink placeholder:text-ink-muted focus:outline-none focus:ring-1 focus:ring-vermilion"
              />
              {replyError && (
                <p className="font-mono text-[11px] font-semibold text-vermilion">{replyError}</p>
              )}
              {turnFeedback && (
                <p
                  className={`border px-3 py-2 text-xs font-medium ${
                    turnFeedback.hit
                      ? 'border-sage bg-surface text-sage'
                      : 'border-ink bg-poster text-ink'
                  }`}
                >
                  {turnFeedback.message}
                </p>
              )}
            </div>

            {showHint && (
              <p className="border border-ink bg-poster px-3 py-2 text-xs text-ink">
                {activeTurn.hint}
              </p>
            )}

            <div className="flex flex-wrap items-center justify-between gap-2 font-mono text-[11px]">
              <button
                type="button"
                onClick={() => setShowHint((v) => !v)}
                className="font-semibold uppercase text-vermilion hover:underline cursor-pointer"
              >
                {showHint ? 'Hide hint' : 'Reveal hint'}
              </button>
              <button
                type="button"
                onClick={() => {
                  cleanupMic();
                  stopBrowserTTS();
                  setShowHint(false);
                  setReplyText('');
                  setReplyError('');
                  setTurnFeedback(null);
                  const nextIdx = (turnIndex + 1) % turns!.length;
                  setTurnIndex(nextIdx);
                  speakWithBrowserTTS({
                    text: turns![nextIdx]!.prompt,
                    language: selectedLang,
                    rate: 1.0,
                  });
                }}
                className="inline-flex items-center gap-1 font-semibold uppercase text-ink hover:text-vermilion cursor-pointer"
              >
                <span>{turnIndex + 1 < turns!.length ? 'Next' : 'Loop'}</span>
                <ChevronRight className="h-3.5 w-3.5" aria-hidden="true" />
              </button>
            </div>
          </div>
        )}
      </section>

      {/* Content Studio & Indus Cowork Quick Exports */}
      <section className="border border-ink bg-surface p-5">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div>
            <h3 className="font-mono text-xs font-bold uppercase text-ink">
              Export & Automations
            </h3>
            <p className="text-xs text-ink-muted">
              Content Studio SRT · Indus Cowork MCP
            </p>
          </div>
          <div className="flex items-center gap-1.5 text-[11px] text-ink-muted">
            <Sparkles className="h-3.5 w-3.5 text-vermilion" aria-hidden="true" />
            <select
              aria-label="Token Factory model"
              value={tfModel}
              onChange={(e) => setTfModel(e.target.value as TokenFactoryModel)}
              className="border border-ink bg-bone px-2 py-0.5 font-mono text-[11px] text-ink"
            >
              <option value="sarvam-105b">sarvam-105b</option>
              <option value="deepseek">deepseek</option>
              <option value="gemma-3-27b-it">gemma-3-27b-it</option>
            </select>
          </div>
        </div>

        <div className="mt-4 grid grid-cols-1 gap-2 sm:grid-cols-2">
          <button
            type="button"
            disabled={isExportingStudio}
            onClick={() => void handleExportContentStudio()}
            className="poster-btn-ghost inline-flex items-center justify-center gap-1.5 px-3 py-2 font-mono text-[11px] uppercase cursor-pointer"
          >
            {isExportingStudio ? (
              <Loader2 className="h-3.5 w-3.5 animate-spin" aria-hidden="true" />
            ) : (
              <Download className="h-3.5 w-3.5" aria-hidden="true" />
            )}
            <span>Content Studio SRT</span>
          </button>

          <button
            type="button"
            disabled={isSendingCowork}
            onClick={() => void handleSendCowork()}
            className="poster-btn-ghost inline-flex items-center justify-center gap-1.5 px-3 py-2 font-mono text-[11px] uppercase cursor-pointer"
          >
            {isSendingCowork ? (
              <Loader2 className="h-3.5 w-3.5 animate-spin" aria-hidden="true" />
            ) : (
              <CalendarClock className="h-3.5 w-3.5" aria-hidden="true" />
            )}
            <span>Send to Cowork</span>
          </button>
        </div>

        {(studioStatus || coworkStatus) && (
          <p className="mt-3 font-mono text-[11px] font-semibold text-sage">
            {[studioStatus, coworkStatus].filter(Boolean).join(' · ')}
          </p>
        )}
      </section>
    </div>
  );
}
