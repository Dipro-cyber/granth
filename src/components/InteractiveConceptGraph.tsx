import { Check, Circle, HelpCircle } from 'lucide-react';
import { useState } from 'react';
import type { KeyConcept } from '../types';

export type ConceptStatus = 'unseen' | 'fuzzy' | 'got-it';

interface InteractiveConceptGraphProps {
  centerTitle: string;
  concepts: KeyConcept[];
  statuses: Record<string, ConceptStatus>;
  motionEnabled?: boolean;
  onCycleStatus: (conceptId: string) => void;
  onJumpToDojo: () => void;
}

const NODE_POSITIONS = [
  { x: 22, y: 22 },
  { x: 78, y: 22 },
  { x: 22, y: 78 },
  { x: 78, y: 78 },
];

export function InteractiveConceptGraph({
  centerTitle,
  concepts,
  statuses,
  motionEnabled = true,
  onCycleStatus,
  onJumpToDojo,
}: InteractiveConceptGraphProps) {
  const displayConcepts = concepts.slice(0, 4);
  const [selectedId, setSelectedId] = useState<string>(displayConcepts[0]?.id ?? '');
  const [coords, setCoords] = useState<{ x: number; y: number } | null>(null);

  const activeConcept =
    displayConcepts.find((c) => c.id === selectedId) ?? displayConcepts[0];

  const gotItCount = displayConcepts.filter((c) => statuses[c.id] === 'got-it').length;

  return (
    <div className="flex flex-col gap-0 border border-ink bg-surface">
      {/* Crisp Swiss coordinate grid playground with live crosshair */}
      <div
        className="swiss-grid-bg relative h-[256px] w-full overflow-hidden border-b border-ink bg-surface cursor-crosshair"
        onPointerMove={(e) => {
          if (!motionEnabled) return;
          const rect = e.currentTarget.getBoundingClientRect();
          const px = Math.max(0, Math.min(100, ((e.clientX - rect.left) / Math.max(1, rect.width)) * 100));
          const py = Math.max(0, Math.min(100, ((e.clientY - rect.top) / Math.max(1, rect.height)) * 100));
          setCoords({ x: Math.round(px), y: Math.round(py) });
        }}
        onPointerLeave={() => setCoords(null)}
      >
        {/* Live cursor crosshair guide hairlines */}
        {motionEnabled && coords && (
          <>
            <div
              aria-hidden="true"
              className="pointer-events-none absolute top-0 bottom-0 w-px bg-vermilion/30"
              style={{ left: `${coords.x}%` }}
            />
            <div
              aria-hidden="true"
              className="pointer-events-none absolute left-0 right-0 h-px bg-vermilion/30"
              style={{ top: `${coords.y}%` }}
            />
            <div
              aria-hidden="true"
              className="pointer-events-none absolute bottom-1.5 right-2 z-20 border border-ink bg-ink px-1.5 py-0.5 font-mono text-[9px] font-bold text-poster tabular-nums"
            >
              X:{String(coords.x).padStart(3, '0')} Y:{String(coords.y).padStart(3, '0')}
            </div>
          </>
        )}

        <svg
          className="pointer-events-none absolute inset-0 h-full w-full"
          viewBox="0 0 100 100"
          preserveAspectRatio="none"
          aria-hidden="true"
        >
          {displayConcepts.map((concept, idx) => {
            const pos = NODE_POSITIONS[idx] ?? { x: 50, y: 80 };
            const status = statuses[concept.id] ?? 'unseen';
            const isSelected = activeConcept?.id === concept.id;
            const stroke =
              status === 'got-it'
                ? '#0B6B44'
                : status === 'fuzzy'
                ? '#A65A00'
                : isSelected
                ? '#E63E0B'
                : '#0A0A0A';
            return (
              <line
                key={concept.id}
                x1="50"
                y1="50"
                x2={pos.x}
                y2={pos.y}
                stroke={stroke}
                strokeWidth={isSelected || status === 'got-it' ? '0.85' : '0.45'}
                strokeDasharray="1.8 1.8"
                className={motionEnabled ? 'dash-flow' : undefined}
              />
            );
          })}
        </svg>

        {/* Center anchor block */}
        <div className="pointer-events-none absolute left-1/2 top-1/2 z-10 w-[144px] -translate-x-1/2 -translate-y-1/2 border border-ink bg-ink px-3 py-2 text-center">
          <p className="truncate font-mono text-[11px] font-bold uppercase tracking-wide text-poster">
            {centerTitle}
          </p>
          <p className="mt-0.5 font-mono text-[10px] text-bone tabular-nums">
            [{gotItCount}/{displayConcepts.length} locked]
          </p>
        </div>

        {/* Clickable sharp-edged concept nodes with staggered entrance */}
        {displayConcepts.map((concept, idx) => {
          const pos = NODE_POSITIONS[idx] ?? { x: 50, y: 80 };
          const status = statuses[concept.id] ?? 'unseen';
          const isSelected = activeConcept?.id === concept.id;

          const toneClass =
            status === 'got-it'
              ? 'border-sage bg-sage text-white'
              : status === 'fuzzy'
              ? 'border-ink bg-poster text-ink'
              : isSelected
              ? 'border-vermilion bg-vermilion text-white'
              : 'border-ink bg-bone text-ink hover:bg-ink hover:text-poster';

          return (
            <button
              key={concept.id}
              type="button"
              onClick={() => setSelectedId(concept.id)}
              style={{
                left: `${pos.x}%`,
                top: `${pos.y}%`,
                animationDelay: motionEnabled ? `${idx * 65}ms` : undefined,
              }}
              className={`${motionEnabled ? 'kinetic-enter' : ''} absolute z-10 inline-flex max-w-[140px] sm:max-w-[210px] -translate-x-1/2 -translate-y-1/2 items-center gap-1.5 border px-2.5 py-1.5 text-left font-mono text-[10px] sm:text-[11px] font-semibold leading-tight transition-transform duration-150 hover:scale-[1.06] cursor-pointer ${toneClass}`}
            >
              {status === 'got-it' ? (
                <Check className="h-3 w-3 shrink-0" aria-hidden="true" />
              ) : status === 'fuzzy' ? (
                <HelpCircle className="h-3 w-3 shrink-0" aria-hidden="true" />
              ) : (
                <Circle className="h-2.5 w-2.5 shrink-0 opacity-60" aria-hidden="true" />
              )}
              <span>{concept.term}</span>
            </button>
          );
        })}
      </div>

      {/* Live Concept Inspector strip */}
      {activeConcept && (
        <div
          key={activeConcept.id}
          className={`${motionEnabled ? 'kinetic-enter' : ''} flex flex-col justify-between gap-3 bg-bone p-4 sm:flex-row sm:items-center`}
        >
          <div className="min-w-0 flex-1">
            <p className="font-mono text-[10px] font-semibold uppercase tracking-wider text-vermilion">
              (Selected concept · click status to self-check)
            </p>
            <h4 className="mt-1 font-display text-base font-bold text-ink">
              {activeConcept.term}
            </h4>
            <p className="mt-1 text-xs leading-relaxed text-ink-muted">
              {activeConcept.explanation}
            </p>
          </div>
          <div className="flex items-center gap-2 shrink-0">
            <button
              type="button"
              onClick={() => onCycleStatus(activeConcept.id)}
              className={`poster-snap-hover border border-ink px-3 py-1.5 font-mono text-[11px] font-semibold uppercase whitespace-nowrap cursor-pointer ${
                statuses[activeConcept.id] === 'got-it'
                  ? 'bg-sage text-white border-sage'
                  : statuses[activeConcept.id] === 'fuzzy'
                  ? 'bg-poster text-ink'
                  : 'bg-surface text-ink hover:bg-ink hover:text-poster'
              }`}
            >
              {statuses[activeConcept.id] === 'got-it'
                ? 'Got it'
                : statuses[activeConcept.id] === 'fuzzy'
                ? 'Still fuzzy'
                : 'Mark confidence'}
            </button>
            <button
              type="button"
              onClick={onJumpToDojo}
              className="poster-btn-ink poster-snap-hover px-3.5 py-1.5 font-mono text-[11px] uppercase whitespace-nowrap cursor-pointer"
            >
              Recap →
            </button>
          </div>
        </div>
      )}
    </div>
  );
}
