import { Check, Circle, HelpCircle } from 'lucide-react';
import { useState } from 'react';
import type { KeyConcept } from '../types';

export type ConceptStatus = 'unseen' | 'fuzzy' | 'got-it';

interface InteractiveConceptGraphProps {
  centerTitle: string;
  concepts: KeyConcept[];
  statuses: Record<string, ConceptStatus>;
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
  onCycleStatus,
  onJumpToDojo,
}: InteractiveConceptGraphProps) {
  const displayConcepts = concepts.slice(0, 4);
  const [selectedId, setSelectedId] = useState<string>(displayConcepts[0]?.id ?? '');

  const activeConcept =
    displayConcepts.find((c) => c.id === selectedId) ?? displayConcepts[0];

  const gotItCount = displayConcepts.filter((c) => statuses[c.id] === 'got-it').length;

  return (
    <div className="flex flex-col gap-4">
      {/* Interactive SVG + HTML node playground */}
      <div className="paper-dot-grid relative h-[250px] w-full overflow-hidden rounded-xl border-[1.5px] border-line bg-[#FCFBFA]">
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
                ? '#059669'
                : status === 'fuzzy'
                ? '#D97706'
                : isSelected
                ? '#EA580C'
                : '#C9C4B6';
            return (
              <line
                key={concept.id}
                x1="50"
                y1="50"
                x2={pos.x}
                y2={pos.y}
                stroke={stroke}
                strokeWidth={isSelected || status === 'got-it' ? '0.9' : '0.55'}
                strokeDasharray={status === 'unseen' && !isSelected ? '2 2' : undefined}
              />
            );
          })}
        </svg>

        {/* Center anchor hub */}
        <div
          className="pointer-events-none absolute left-1/2 top-1/2 z-10 w-[138px] -translate-x-1/2 -translate-y-1/2 rounded-full border-[1.5px] border-ink bg-ink px-3.5 py-2 text-center shadow-[0_3px_0_0_rgba(234,88,12,0.9)]"
        >
          <p className="truncate font-display text-xs font-semibold text-white">
            {centerTitle}
          </p>
          <p className="mt-0.5 font-mono text-[10px] text-[#D4D4D8] tabular-nums">
            {gotItCount}/{displayConcepts.length} locked
          </p>
        </div>

        {/* Clickable outer concept nodes */}
        {displayConcepts.map((concept, idx) => {
          const pos = NODE_POSITIONS[idx] ?? { x: 50, y: 80 };
          const status = statuses[concept.id] ?? 'unseen';
          const isSelected = activeConcept?.id === concept.id;

          const toneClass =
            status === 'got-it'
              ? 'border-sage bg-sage-soft text-sage'
              : status === 'fuzzy'
              ? 'border-amber-warm bg-[#FFFBEB] text-amber-warm'
              : isSelected
              ? 'border-saffron bg-saffron-soft text-ink'
              : 'border-ink/80 bg-white text-ink hover:border-saffron';

          return (
            <button
              key={concept.id}
              type="button"
              onClick={() => {
                setSelectedId(concept.id);
              }}
              style={{ left: `${pos.x}%`, top: `${pos.y}%` }}
              className={`absolute z-10 inline-flex max-w-[138px] sm:max-w-[205px] -translate-x-1/2 -translate-y-1/2 items-center gap-1.5 rounded-full border-[1.5px] px-3 py-1.5 text-left text-[11px] sm:text-xs font-semibold leading-tight shadow-[0_2px_0_0_rgba(24,24,27,0.8)] transition-all hover:scale-105 cursor-pointer ${toneClass} ${
                isSelected ? 'ring-2 ring-saffron/35 scale-105' : ''
              }`}
            >
              {status === 'got-it' ? (
                <Check className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
              ) : status === 'fuzzy' ? (
                <HelpCircle className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
              ) : (
                <Circle className="h-3 w-3 shrink-0 opacity-45" aria-hidden="true" />
              )}
              <span>{concept.term}</span>
            </button>
          );
        })}
      </div>

      {/* Live Inspector Drawer for selected concept node */}
      {activeConcept && (
        <div className="flex flex-col justify-between gap-3 rounded-xl border-[1.5px] border-line bg-stone-soft/75 p-4 sm:flex-row sm:items-center">
          <div className="min-w-0 flex-1">
            <p className="text-xs font-semibold text-saffron">
              Selected concept · click status to self-check
            </p>
            <h4 className="mt-0.5 font-display text-base font-semibold text-ink">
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
              className={`rounded-full border-[1.5px] px-3.5 py-1.5 text-xs font-semibold whitespace-nowrap cursor-pointer transition-colors ${
                statuses[activeConcept.id] === 'got-it'
                  ? 'border-sage bg-sage text-white'
                  : statuses[activeConcept.id] === 'fuzzy'
                  ? 'border-amber-warm bg-amber-warm text-white'
                  : 'border-ink bg-white text-ink hover:bg-saffron-soft'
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
              className="studio-btn-dark px-3.5 py-1.5 text-xs whitespace-nowrap cursor-pointer"
            >
              Recap
            </button>
          </div>
        </div>
      )}
    </div>
  );
}
