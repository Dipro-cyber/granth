import {
  Bot,
  CalendarClock,
  ChevronRight,
  Download,
  Loader2,
  PhoneCall,
  Sparkles,
  Volume2,
} from 'lucide-react';
import { useState } from 'react';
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

  const [isExportingStudio, setIsExportingStudio] = useState(false);
  const [studioStatus, setStudioStatus] = useState('');
  const [isSendingCowork, setIsSendingCowork] = useState(false);
  const [coworkStatus, setCoworkStatus] = useState('');

  const [tfModel, setTfModel] = useState<TokenFactoryModel>('sarvam-105b');

  const handleStartVoiceTutor = async () => {
    setIsLoadingVoice(true);
    setShowHint(false);
    setTurnIndex(0);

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
          // Local turns already prepared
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

  const handleExportContentStudio = async () => {
    setIsExportingStudio(true);
    setStudioStatus('');

    try {
      let payload: unknown = {
        product: 'content-studio',
        model: 'bulbul:v4-flash',
        chapterId: chapter.id,
        bookTitle: chapter.bookTitle,
        chapterTitle: chapter.chapterTitle,
        sourceLanguage: selectedLang,
        targetLanguages: ['hi-IN', 'ta-IN', 'te-IN', 'bn-IN', 'mr-IN'],
        scriptText: audioScript,
        srtPreview: buildSrtPreview(audioScript),
        engine: 'offline-studio',
        exportedAt: new Date().toISOString(),
      };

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
          if (res.ok) payload = await res.json();
        } catch {
          // Use offline bundle
        }
      }

      downloadJson(`${chapter.id}-content-studio-pack.json`, payload);
      setStudioStatus('Downloaded dubbing bundle + SRT cues.');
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
      <section className="studio-card-soft p-5">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-2.5">
            <div className="flex h-9 w-9 items-center justify-center rounded-full bg-cobalt-soft text-cobalt">
              <PhoneCall className="h-4 w-4" aria-hidden="true" />
            </div>
            <div>
              <h3 className="text-sm font-bold text-ink">Voice Tutor (Samvaad)</h3>
              <p className="text-xs text-ink-muted">
                {voiceEngineLabel || '3-turn spoken Socratic recall drill'}
              </p>
            </div>
          </div>
          <button
            type="button"
            disabled={isLoadingVoice}
            onClick={() => void handleStartVoiceTutor()}
            className="studio-btn-secondary inline-flex items-center gap-1.5 px-3.5 py-1.5 text-xs cursor-pointer"
          >
            {isLoadingVoice ? (
              <Loader2 className="h-3.5 w-3.5 animate-spin" aria-hidden="true" />
            ) : (
              <Bot className="h-3.5 w-3.5" aria-hidden="true" />
            )}
            <span>{turns ? 'Restart drill' : 'Start drill'}</span>
          </button>
        </div>

        {activeTurn && (
          <div className="mt-4 rounded-xl border border-line bg-paper p-4">
            <div className="flex items-center justify-between text-[11px] font-semibold text-ink-muted">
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
                <span>Speak</span>
              </button>
            </div>
            <p className="mt-2 text-sm font-medium leading-relaxed text-ink">
              {activeTurn.prompt}
            </p>
            {showHint && (
              <p className="mt-2 rounded-lg bg-saffron-soft px-3 py-2 text-xs text-ink">
                {activeTurn.hint}
              </p>
            )}
            <div className="mt-3 flex flex-wrap items-center justify-between gap-2">
              <button
                type="button"
                onClick={() => setShowHint((v) => !v)}
                className="text-xs font-semibold text-saffron hover:underline cursor-pointer"
              >
                {showHint ? 'Hide hint' : 'Reveal hint'}
              </button>
              <button
                type="button"
                onClick={() => {
                  stopBrowserTTS();
                  setShowHint(false);
                  const nextIdx = (turnIndex + 1) % turns!.length;
                  setTurnIndex(nextIdx);
                  speakWithBrowserTTS({
                    text: turns![nextIdx]!.prompt,
                    language: selectedLang,
                    rate: 1.0,
                  });
                }}
                className="inline-flex items-center gap-1 text-xs font-semibold text-ink hover:text-saffron cursor-pointer"
              >
                <span>{turnIndex + 1 < turns!.length ? 'Next question' : 'Loop back'}</span>
                <ChevronRight className="h-3.5 w-3.5" aria-hidden="true" />
              </button>
            </div>
          </div>
        )}
      </section>

      {/* Content Studio & Indus Cowork Quick Exports */}
      <section className="studio-card-soft p-5">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div>
            <h3 className="text-sm font-bold text-ink">Export & Automations</h3>
            <p className="text-xs text-ink-muted">
              Content Studio dubbing SRT · Indus Cowork study plan
            </p>
          </div>
          <div className="flex items-center gap-1.5 text-[11px] text-ink-muted">
            <Sparkles className="h-3.5 w-3.5 text-saffron" aria-hidden="true" />
            <select
              aria-label="Token Factory model"
              value={tfModel}
              onChange={(e) => setTfModel(e.target.value as TokenFactoryModel)}
              className="rounded-full border border-line bg-surface px-2 py-0.5 font-mono text-[11px] text-ink"
            >
              <option value="sarvam-105b">sarvam-105b</option>
              <option value="deepseek">deepseek</option>
              <option value="gemma-3-27b-it">gemma-3-27b-it</option>
            </select>
          </div>
        </div>

        <div className="mt-4 grid grid-cols-1 gap-2.5 sm:grid-cols-2">
          <button
            type="button"
            disabled={isExportingStudio}
            onClick={() => void handleExportContentStudio()}
            className="studio-btn-secondary inline-flex items-center justify-center gap-1.5 px-3 py-2 text-xs cursor-pointer"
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
            className="studio-btn-secondary inline-flex items-center justify-center gap-1.5 px-3 py-2 text-xs cursor-pointer"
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
          <p className="mt-3 text-xs font-medium text-sage">
            {[studioStatus, coworkStatus].filter(Boolean).join(' · ')}
          </p>
        )}
      </section>
    </div>
  );
}
