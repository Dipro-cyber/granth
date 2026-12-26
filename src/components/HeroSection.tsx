import { ArrowRight } from 'lucide-react';

interface HeroSectionProps {
  streakDays: number;
  chaptersCount: number;
  dueCardsCount: number;
  avgMastery: number;
  onStartDojo: () => void;
  onAddChapter: () => void;
}

export function HeroSection({
  streakDays,
  chaptersCount,
  dueCardsCount,
  avgMastery,
  onStartDojo,
  onAddChapter,
}: HeroSectionProps) {
  return (
    <section className="relative bg-indigo-deep text-[#FBFAFA]">
      <div className="mx-auto grid max-w-6xl grid-cols-1 items-center gap-10 px-4 py-12 sm:px-6 lg:grid-cols-12 lg:py-16">
        <div className="lg:col-span-7">
          <h1 className="text-balance text-[clamp(2.3rem,4.3vw,3.65rem)] font-bold leading-[1.04] tracking-[-0.03em] text-[#FBFAFA]">
            Read More Books.
            <br />
            Remember Every Idea.
          </h1>
          <p className="mt-3 text-lg font-semibold text-saffron">
            Listen. Recap in your language. Lock it in offline.
          </p>
          <p className="mt-4 max-w-xl text-base leading-relaxed text-[#D7DAF2]">
            Turn book chapters or scanned pages into crisp vernacular audio summaries,
            spaced-repetition flashcards, and 60-second Feynman recaps scored with calibrated
            probabilities — built to work even on a plane or metro.
          </p>

          <p className="mt-4 text-xs text-[#B6BBE0]">
            Document AI · Sarvam 105B · Mayura Translate · Bulbul TTS · Saaras STT · Sarvam Prism
          </p>

          <div className="mt-7 flex flex-wrap items-center gap-3">
            <span className="text-sm font-medium text-[#D7DAF2]">Your pace</span>
            <div className="flex items-center gap-2">
              <div className="min-w-[68px] rounded-[6px] border-2 border-ink bg-[#121633] px-3 py-2 text-center shadow-[3px_3px_0px_#0B0D20]">
                <div className="font-pixel text-xl leading-none text-saffron tabular-nums">
                  {String(streakDays).padStart(2, '0')}
                </div>
                <div className="mt-1 text-[11px] text-[#C2C7E8]">streak</div>
              </div>
              <div className="min-w-[68px] rounded-[6px] border-2 border-ink bg-[#121633] px-3 py-2 text-center shadow-[3px_3px_0px_#0B0D20]">
                <div className="font-pixel text-xl leading-none text-[#FBFAFA] tabular-nums">
                  {String(dueCardsCount).padStart(2, '0')}
                </div>
                <div className="mt-1 text-[11px] text-[#C2C7E8]">due</div>
              </div>
              <div className="min-w-[68px] rounded-[6px] border-2 border-ink bg-[#121633] px-3 py-2 text-center shadow-[3px_3px_0px_#0B0D20]">
                <div className="font-pixel text-xl leading-none text-[#FBFAFA] tabular-nums">
                  {String(avgMastery).padStart(2, '0')}%
                </div>
                <div className="mt-1 text-[11px] text-[#C2C7E8]">recall</div>
              </div>
              <div className="hidden min-w-[68px] rounded-[6px] border-2 border-ink bg-[#121633] px-3 py-2 text-center shadow-[3px_3px_0px_#0B0D20] sm:block">
                <div className="font-pixel text-xl leading-none text-[#FBFAFA] tabular-nums">
                  {String(chaptersCount).padStart(2, '0')}
                </div>
                <div className="mt-1 text-[11px] text-[#C2C7E8]">books</div>
              </div>
            </div>
          </div>

          <div className="mt-8 flex flex-wrap items-center gap-4">
            <button
              type="button"
              onClick={onStartDojo}
              className="neo-btn-primary inline-flex items-center gap-2 px-6 py-3 text-sm whitespace-nowrap shrink-0 cursor-pointer"
            >
              <span>Open Retention Dojo</span>
              <ArrowRight className="h-4 w-4" aria-hidden="true" />
            </button>
            <button
              type="button"
              onClick={onAddChapter}
              className="inline-flex items-center justify-center rounded-full border-2 border-[#7E89CE] bg-transparent px-6 py-3 text-sm font-semibold text-[#FBFAFA] transition-colors hover:bg-white/10 whitespace-nowrap shrink-0 cursor-pointer"
            >
              Import a chapter
            </button>
          </div>
        </div>

        {/* Custom Retro-Crisp Book Arcade SVG Graphic echoing the hackathon claw machine */}
        <div className="flex justify-center lg:col-span-5 lg:justify-end">
          <div className="w-full max-w-[360px]">
            <div className="mx-auto mb-[-10px] w-fit rounded-[6px] border-2 border-ink bg-saffron px-4 py-1 text-center font-pixel text-xs tracking-wide text-ink shadow-[3px_3px_0px_#131313] relative z-10">
              Retention Dojo
            </div>
            <div className="rounded-[12px] border-[3px] border-ink bg-[#252D66] p-4 shadow-[6px_6px_0px_#0B0D20]">
              <svg
                viewBox="0 0 320 230"
                className="w-full rounded-[6px] border-2 border-ink bg-[#151B42]"
                role="img"
                aria-label="Illustration of book chapters feeding into audio playback and retention mastery bars"
              >
                {/* Grid lines */}
                <g stroke="#283372" strokeWidth="1">
                  <line x1="0" y1="46" x2="320" y2="46" />
                  <line x1="0" y1="92" x2="320" y2="92" />
                  <line x1="0" y1="138" x2="320" y2="138" />
                  <line x1="0" y1="184" x2="320" y2="184" />
                  <line x1="64" y1="0" x2="64" y2="230" />
                  <line x1="128" y1="0" x2="128" y2="230" />
                  <line x1="192" y1="0" x2="192" y2="230" />
                  <line x1="256" y1="0" x2="256" y2="230" />
                </g>

                {/* Open Book Card at Top Center */}
                <g transform="translate(106, 20)">
                  <rect x="4" y="4" width="108" height="68" rx="4" fill="#0B0D20" />
                  <rect width="108" height="68" rx="4" fill="#E96C2F" stroke="#131313" strokeWidth="3" />
                  <rect x="10" y="10" width="42" height="46" rx="2" fill="#FBFAFA" stroke="#131313" strokeWidth="2.5" />
                  <rect x="56" y="10" width="42" height="46" rx="2" fill="#FBFAFA" stroke="#131313" strokeWidth="2.5" />
                  <rect x="17" y="20" width="28" height="4" fill="#1B2358" />
                  <rect x="17" y="30" width="24" height="4" fill="#1B2358" />
                  <rect x="17" y="40" width="20" height="4" fill="#3B4CC0" />
                  <rect x="63" y="20" width="28" height="4" fill="#1B2358" />
                  <rect x="63" y="30" width="22" height="4" fill="#1B2358" />
                  <rect x="63" y="40" width="26" height="4" fill="#E96C2F" />
                  <path d="M48 0 H60 V26 L54 20 L48 26 Z" fill="#FBBF24" stroke="#131313" strokeWidth="2" />
                </g>

                {/* Connector Path */}
                <path d="M160 92 L160 116 M90 116 L230 116 M90 116 L90 132 M160 116 L160 132 M230 116 L230 132" stroke="#7E89CE" strokeWidth="3" strokeLinecap="square" />

                {/* Bottom 3 Stage Tiles */}
                <g transform="translate(36, 132)">
                  <rect x="3" y="3" width="76" height="72" rx="4" fill="#0B0D20" />
                  <rect width="76" height="72" rx="4" fill="#FBFAFA" stroke="#131313" strokeWidth="3" />
                  <rect x="14" y="16" width="8" height="24" rx="2" fill="#3B4CC0" />
                  <rect x="26" y="10" width="8" height="36" rx="2" fill="#E96C2F" />
                  <rect x="38" y="20" width="8" height="16" rx="2" fill="#3B4CC0" />
                  <rect x="50" y="14" width="8" height="28" rx="2" fill="#1B2358" />
                  <text x="38" y="61" textAnchor="middle" fill="#131313" fontSize="11" fontWeight="700" fontFamily="Figtree, sans-serif">Listen</text>
                </g>

                <g transform="translate(122, 132)">
                  <rect x="3" y="3" width="76" height="72" rx="4" fill="#0B0D20" />
                  <rect width="76" height="72" rx="4" fill="#FFF3EC" stroke="#E96C2F" strokeWidth="3" />
                  <circle cx="38" cy="27" r="14" fill="#E96C2F" stroke="#131313" strokeWidth="2.5" />
                  <rect x="34" y="19" width="8" height="14" rx="4" fill="#FBFAFA" />
                  <path d="M29 31 C29 37 47 37 47 31" fill="none" stroke="#131313" strokeWidth="2.5" strokeLinecap="round" />
                  <text x="38" y="61" textAnchor="middle" fill="#131313" fontSize="11" fontWeight="700" fontFamily="Figtree, sans-serif">Recap</text>
                </g>

                <g transform="translate(208, 132)">
                  <rect x="3" y="3" width="76" height="72" rx="4" fill="#0B0D20" />
                  <rect width="76" height="72" rx="4" fill="#FBFAFA" stroke="#131313" strokeWidth="3" />
                  <rect x="14" y="18" width="48" height="8" rx="2" fill="#E2E5F4" />
                  <rect x="14" y="18" width="40" height="8" rx="2" fill="#15803D" />
                  <rect x="14" y="32" width="48" height="8" rx="2" fill="#E2E5F4" />
                  <rect x="14" y="32" width="28" height="8" rx="2" fill="#E96C2F" />
                  <text x="38" y="61" textAnchor="middle" fill="#131313" fontSize="11" fontWeight="700" fontFamily="Figtree, sans-serif">Retain</text>
                </g>
              </svg>

              <div className="mt-3 flex items-center justify-between px-1">
                <span className="font-pixel text-[11px] text-[#D7DAF2]">
                  OFFLINE READY
                </span>
                <div className="flex items-center gap-2">
                  <span className="h-3.5 w-3.5 rounded-full border-2 border-ink bg-[#3B4CC0]" />
                  <span className="h-3.5 w-3.5 rounded-full border-2 border-ink bg-saffron" />
                </div>
              </div>
            </div>
          </div>
        </div>
      </div>

      {/* Crisp Striped Cobalt Band echoing the hackathon visual divider */}
      <div className="hero-stripe-band relative h-7 w-full" aria-hidden="true">
        <div className="mx-auto flex h-full max-w-6xl items-center justify-between px-10">
          <span className="h-3 w-3 border-2 border-ink bg-saffron" />
          <span className="h-3 w-3 border-2 border-ink bg-[#FBFAFA]" />
          <span className="h-3 w-3 border-2 border-ink bg-saffron" />
          <span className="h-3 w-3 border-2 border-ink bg-[#FBFAFA]" />
        </div>
      </div>
    </section>
  );
}
