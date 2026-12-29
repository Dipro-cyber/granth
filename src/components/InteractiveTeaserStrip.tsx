import {
  ArrowRight,
  Check,
  FileText,
  Headphones,
  Mic,
  Pause,
  Play,
  Sparkles,
} from 'lucide-react';
import { useEffect, useMemo, useState } from 'react';
import { speakWithBrowserTTS, stopBrowserTTS } from '../lib/audioService';
import { evaluateRecapOffline } from '../lib/offlineRubric';
import type { KeyConcept, LanguageCode } from '../types';

type TeaserStep = 1 | 2 | 3;

interface InteractiveTeaserStripProps {
  onOpenDojo: () => void;
  onGoIngest: () => void;
}

const TEASER_CONCEPTS: KeyConcept[] = [
  {
    id: 't1',
    term: 'Habit Loop',
    explanation: 'Every habit follows four stages: Cue, Craving, Response, and Reward.',
    keywords: ['loop', 'cue', 'craving', 'response', 'reward'],
  },
  {
    id: 't2',
    term: '1% Compounding',
    explanation: 'Tiny daily improvements stack into massive long-term gains.',
    keywords: ['1%', 'tiny', 'small', 'compound', 'daily'],
  },
  {
    id: 't3',
    term: 'Systems over Goals',
    explanation: 'Goals pick a direction; daily systems drive the actual progress.',
    keywords: ['system', 'systems', 'goal', 'goals', 'process'],
  },
];

const RAW_OCR_SAMPLE = `[image] Diagram showing a curved upward line labeled "1% better every day"...
[header] CHAPTER 1 · THE SURPRISING POWER OF ATOMIC HABITS
<table><thead><tr><th>Stage</th><th>Habit Law</th></tr></thead><tbody>...
[footer] Copyright © Avery Publishing · Page 24`;

const CLEAN_OCR_SAMPLE = `Habits are the compound interest of self-improvement.
Improving by 1 percent each day makes you 37 times better after one year.
You do not rise to the level of your goals — you fall to the level of your systems.
Every habit runs on a loop: cue, craving, response, and reward.`;

const AUDIO_SAMPLES: Record<
  'en-IN' | 'hinglish' | 'hi-IN',
  { label: string; script: string; caption: string }
> = {
  'en-IN': {
    label: 'English',
    script:
      'Every habit runs on a four-step loop: cue, craving, response, and reward. Improve by just one percent daily and your system compounds all year.',
    caption: 'Atomic Habits · Ch. 01 · English',
  },
  hinglish: {
    label: 'Hinglish',
    script:
      'Har habit ek 4-step loop pe chalti hai: cue, craving, response, aur reward. Sirf 1% daily better bano — goals se zyada daily systems kaam karte hain.',
    caption: 'Atomic Habits · Ch. 01 · Hinglish',
  },
  'hi-IN': {
    label: 'हिन्दी',
    script:
      'हर आदत चार चरणों में चलती है: संकेत, इच्छा, प्रतिक्रिया और इनाम। रोज़ सिर्फ एक प्रतिशत बेहतर बनो और आपका सिस्टम पूरे साल परिणाम बढ़ाता रहता है।',
    caption: 'Atomic Habits · Ch. 01 · हिन्दी',
  },
};

const QUICK_RECAPS = [
  {
    label: 'Weak',
    text: 'I think the chapter is about waking up early and being motivated.',
  },
  {
    label: 'Partial',
    text: 'Habits use a cue, craving, response, and reward loop to stick over time.',
  },
  {
    label: 'Strong',
    text: 'Every habit follows the habit loop of cue, craving, response, and reward. Tiny 1% daily systems compound way faster than chasing goals alone.',
  },
] as const;

export function InteractiveTeaserStrip({
  onOpenDojo,
  onGoIngest,
}: InteractiveTeaserStripProps) {
  const [step, setStep] = useState<TeaserStep>(1);
  const [cleaned, setCleaned] = useState(false);
  const [lang, setLang] = useState<'en-IN' | 'hinglish' | 'hi-IN'>('en-IN');
  const [isSpeaking, setIsSpeaking] = useState(false);
  const [recapText, setRecapText] = useState<string>(QUICK_RECAPS[1].text);

  const score = useMemo(
    () => evaluateRecapOffline(recapText, TEASER_CONCEPTS),
    [recapText]
  );

  useEffect(() => {
    return () => {
      stopBrowserTTS();
    };
  }, []);

  const stopAudio = () => {
    stopBrowserTTS();
    setIsSpeaking(false);
  };

  const handleTogglePlay = () => {
    if (isSpeaking) {
      stopAudio();
      return;
    }
    const sample = AUDIO_SAMPLES[lang];
    setIsSpeaking(true);
    speakWithBrowserTTS({
      text: sample.script,
      language: lang as LanguageCode,
      rate: 1.0,
      onEnd: () => setIsSpeaking(false),
    });
  };

  const switchStep = (next: TeaserStep) => {
    if (next !== 2) stopAudio();
    setStep(next);
  };

  const steps: Array<{ id: TeaserStep; num: string; title: string; icon: typeof FileText }> = [
    { id: 1, num: '01', title: 'Clean', icon: FileText },
    { id: 2, num: '02', title: 'Hear', icon: Headphones },
    { id: 3, num: '03', title: 'Recall', icon: Mic },
  ];

  return (
    <section
      aria-label="Interactive 3-step product walkthrough"
      className="scroll-mt-16 border-b border-ink bg-ink text-bone"
    >
      <div className="mx-auto max-w-[1440px] px-4 py-6 sm:px-6 sm:py-7">
        {/* Header row */}
        <div className="flex flex-col gap-3 border-b border-poster/25 pb-4 md:flex-row md:items-end md:justify-between">
          <div className="min-w-0">
            <p className="font-mono text-[11px] font-semibold uppercase tracking-wider text-poster">
              (Try it in 10 seconds · No sign-in)
            </p>
            <h2 className="mt-1 font-display text-2xl font-bold tracking-tight text-bone sm:text-[1.75rem]">
              From messy PDF to spoken recall<span className="text-vermilion">.</span>
            </h2>
          </div>

          <div
            className="grid shrink-0 grid-cols-3 border border-poster/35"
            role="tablist"
            aria-label="3-step Granth walkthrough"
          >
            {steps.map((s) => {
              const Icon = s.icon;
              const active = step === s.id;
              return (
                <button
                  key={s.id}
                  type="button"
                  role="tab"
                  aria-selected={active}
                  onClick={() => switchStep(s.id)}
                  className={`flex items-center justify-center gap-1.5 border-r border-poster/25 px-3 py-2 font-mono text-[11px] font-bold uppercase whitespace-nowrap last:border-r-0 cursor-pointer transition-colors ${
                    active
                      ? 'bg-vermilion text-bone'
                      : 'bg-ink text-poster hover:bg-poster/15'
                  }`}
                >
                  <Icon className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
                  <span className="hidden sm:inline">
                    {s.num} / {s.title}
                  </span>
                  <span className="sm:hidden">{s.num}</span>
                </button>
              );
            })}
          </div>
        </div>

        {/* Active interactive panel */}
        <div className="mt-5 grid grid-cols-1 gap-5 md:grid-cols-12 md:items-center">
          {/* Step 01: Tactile Document AI cleaner */}
          {step === 1 && (
            <>
              <div className="space-y-3.5 md:col-span-5">
                <p className="font-mono text-xs uppercase text-poster/80">
                  01 / Document AI cleanup
                </p>
                <p className="font-display text-lg font-semibold leading-snug text-bone sm:text-xl">
                  Flip the switch to strip raw HTML tables, picture descriptions, and footer junk from a real scanned PDF.
                </p>
                <div className="flex flex-wrap items-center gap-3">
                  <button
                    type="button"
                    onClick={() => setCleaned((prev) => !prev)}
                    className={`inline-flex items-center gap-2 border px-4 py-2 font-mono text-xs font-bold uppercase cursor-pointer transition-colors ${
                      cleaned
                        ? 'border-poster bg-poster text-ink hover:bg-bone'
                        : 'border-vermilion bg-vermilion text-bone hover:bg-poster hover:text-ink hover:border-poster'
                    }`}
                  >
                    {cleaned ? (
                      <>
                        <Check className="h-3.5 w-3.5" aria-hidden="true" />
                        <span>Show raw scan</span>
                      </>
                    ) : (
                      <>
                        <Sparkles className="h-3.5 w-3.5" aria-hidden="true" />
                        <span>Clean PDF scan →</span>
                      </>
                    )}
                  </button>
                  <span className="font-mono text-xs tabular-nums text-poster/85">
                    {cleaned ? `${CLEAN_OCR_SAMPLE.length} clean chars · 0 HTML tags` : 'Raw scan · HTML + image noise'}
                  </span>
                </div>
              </div>

              <div className="border border-poster/35 bg-[#141414] p-4 sm:p-5 md:col-span-7">
                <div className="mb-3 flex items-center justify-between border-b border-poster/20 pb-2 font-mono text-[11px] uppercase">
                  <span className={cleaned ? 'text-poster font-bold' : 'text-vermilion font-bold'}>
                    {cleaned ? 'After · Clean Chapter Excerpt' : 'Before · Raw Document AI Output'}
                  </span>
                  <span className="text-bone/60">atomic-habits-ch01.pdf (sample)</span>
                </div>
                <pre className="whitespace-pre-wrap break-words font-mono text-xs leading-relaxed text-bone/90 sm:text-[13px]">
                  {cleaned ? CLEAN_OCR_SAMPLE : RAW_OCR_SAMPLE}
                </pre>
              </div>
            </>
          )}

          {/* Step 02: Instant Indian-language playback */}
          {step === 2 && (
            <>
              <div className="space-y-3.5 md:col-span-5">
                <p className="font-mono text-xs uppercase text-poster/80">
                  02 / Mayura + Bulbul Voice Brief
                </p>
                <p className="font-display text-lg font-semibold leading-snug text-bone sm:text-xl">
                  Switch language and hear the same chapter explained aloud — offline fallback included.
                </p>
                <div className="flex flex-wrap items-center gap-1.5">
                  {(['en-IN', 'hinglish', 'hi-IN'] as const).map((code) => (
                    <button
                      key={code}
                      type="button"
                      onClick={() => {
                        stopAudio();
                        setLang(code);
                      }}
                      className={`border px-3 py-1.5 font-mono text-xs font-bold uppercase cursor-pointer transition-colors ${
                        lang === code
                          ? 'border-poster bg-poster text-ink'
                          : 'border-poster/35 bg-transparent text-bone hover:border-poster'
                      }`}
                    >
                      {AUDIO_SAMPLES[code].label}
                    </button>
                  ))}
                </div>
              </div>

              <div className="border border-poster/35 bg-[#141414] p-4 sm:p-5 md:col-span-7">
                <div className="flex items-start gap-4">
                  <button
                    type="button"
                    onClick={handleTogglePlay}
                    aria-label={isSpeaking ? 'Pause teaser voice brief' : 'Play teaser voice brief'}
                    className="flex h-12 w-12 shrink-0 items-center justify-center border border-vermilion bg-vermilion text-bone hover:bg-poster hover:text-ink hover:border-poster cursor-pointer transition-colors"
                  >
                    {isSpeaking ? (
                      <Pause className="h-5 w-5" aria-hidden="true" />
                    ) : (
                      <Play className="h-5 w-5 translate-x-[1px]" aria-hidden="true" />
                    )}
                  </button>
                  <div className="min-w-0 flex-1">
                    <div className="flex items-center justify-between gap-2 font-mono text-[11px] uppercase text-poster/75">
                      <span>{AUDIO_SAMPLES[lang].caption}</span>
                      <div className="flex h-3.5 items-end gap-0.5" aria-hidden="true">
                        {[0, 120, 220, 80, 160].map((delay, i) => (
                          <span
                            key={i}
                            className={`w-1 bg-poster ${
                              isSpeaking ? 'audio-wave-bar h-3.5' : 'h-1 opacity-35'
                            }`}
                            style={isSpeaking ? { animationDelay: `${delay}ms` } : undefined}
                          />
                        ))}
                      </div>
                    </div>
                    <p className="mt-2.5 text-sm leading-relaxed text-bone sm:text-base">
                      {AUDIO_SAMPLES[lang].script}
                    </p>
                  </div>
                </div>
              </div>
            </>
          )}

          {/* Step 03: Live Feynman recall test */}
          {step === 3 && (
            <>
              <div className="space-y-3.5 md:col-span-5">
                <p className="font-mono text-xs uppercase text-poster/80">
                  03 / Feynman Retention Scorer
                </p>
                <p className="font-display text-lg font-semibold leading-snug text-bone sm:text-xl">
                  Test how a thin vs. complete recap gets scored immediately — edit the line or tap a preset.
                </p>
                <div className="flex flex-wrap items-center gap-1.5">
                  {QUICK_RECAPS.map((preset) => {
                    const selected = recapText === preset.text;
                    return (
                      <button
                        key={preset.label}
                        type="button"
                        onClick={() => setRecapText(preset.text)}
                        className={`border px-3 py-1.5 font-mono text-xs font-bold uppercase cursor-pointer transition-colors ${
                          selected
                            ? 'border-vermilion bg-vermilion text-bone'
                            : 'border-poster/35 bg-transparent text-poster hover:border-poster'
                        }`}
                      >
                        {preset.label}
                      </button>
                    );
                  })}
                </div>
              </div>

              <div className="border border-poster/35 bg-[#141414] p-4 sm:p-5 md:col-span-7">
                <label htmlFor="teaser-recap" className="block font-mono text-[11px] uppercase text-poster/80">
                  Explain Atomic Habits in one line:
                </label>
                <textarea
                  id="teaser-recap"
                  rows={2}
                  value={recapText}
                  onChange={(e) => setRecapText(e.target.value)}
                  className="mt-2 w-full border border-poster/30 bg-ink p-3 text-sm text-bone placeholder:text-bone/40 focus:border-poster focus:outline-none"
                />

                <div className="mt-4 flex flex-wrap items-center justify-between gap-4 border-t border-poster/20 pt-3.5">
                  <div className="flex items-baseline gap-2.5">
                    <span className="font-display text-3xl font-bold tabular-nums text-poster">
                      {score.overallScore}%
                    </span>
                    <span className="font-mono text-[11px] uppercase text-bone/75">
                      {score.coveredConcepts.length}/{TEASER_CONCEPTS.length} concepts hit
                    </span>
                  </div>
                  <div className="flex flex-wrap gap-1.5 font-mono text-[10px] uppercase">
                    {score.coveredConcepts.map((term) => (
                      <span
                        key={term}
                        className="border border-poster/60 bg-poster/15 px-2 py-0.5 text-poster"
                      >
                        ✓ {term}
                      </span>
                    ))}
                    {score.missedConcepts.map((term) => (
                      <span
                        key={term}
                        className="border border-vermilion/70 px-2 py-0.5 text-vermilion"
                      >
                        × {term}
                      </span>
                    ))}
                  </div>
                </div>
              </div>
            </>
          )}
        </div>

        {/* Footer step controls */}
        <div className="mt-6 flex flex-wrap items-center justify-between gap-3 border-t border-poster/20 pt-4 font-mono text-xs">
          <span className="uppercase text-poster/70 tabular-nums">
            0{step} / 03 · Interactive preview
          </span>
          <div className="flex flex-wrap items-center gap-3">
            {step < 3 ? (
              <button
                type="button"
                onClick={() => switchStep((step + 1) as TeaserStep)}
                className="inline-flex items-center gap-1.5 border border-poster px-4 py-1.5 font-bold uppercase text-poster hover:bg-poster hover:text-ink cursor-pointer transition-colors"
              >
                <span>Next step</span>
                <ArrowRight className="h-3.5 w-3.5" aria-hidden="true" />
              </button>
            ) : (
              <button
                type="button"
                onClick={onOpenDojo}
                className="inline-flex items-center gap-1.5 border border-vermilion bg-vermilion px-4 py-1.5 font-bold uppercase text-bone hover:bg-poster hover:text-ink hover:border-poster cursor-pointer transition-colors"
              >
                <span>Open full Dojo</span>
                <ArrowRight className="h-3.5 w-3.5" aria-hidden="true" />
              </button>
            )}
            <button
              type="button"
              onClick={onGoIngest}
              className="underline underline-offset-4 text-bone/85 hover:text-poster uppercase cursor-pointer"
            >
              Try your own PDF →
            </button>
          </div>
        </div>
      </div>
    </section>
  );
}
