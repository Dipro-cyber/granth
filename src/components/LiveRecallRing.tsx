interface LiveRecallRingProps {
  percent: number;
  size?: number;
  strokeWidth?: number;
  label?: string;
  sublabel?: string;
  colorClass?: string;
}

/**
 * Stark Swiss geometric mastery gauge — sharp square frame, zero rounded caps,
 * crisp tabular monospace readout.
 */
export function LiveRecallRing({
  percent,
  size = 52,
  label,
  sublabel,
  colorClass,
}: LiveRecallRingProps) {
  const clamped = Math.max(0, Math.min(100, Math.round(percent)));
  const fillClass =
    colorClass === 'stroke-crimson'
      ? 'bg-crimson'
      : colorClass === 'stroke-saffron'
      ? 'bg-vermilion'
      : clamped >= 75
      ? 'bg-sage'
      : clamped >= 40
      ? 'bg-vermilion'
      : 'bg-ink';

  return (
    <div className="inline-flex items-center gap-2.5 shrink-0">
      <div
        className="relative flex flex-col justify-end overflow-hidden border border-ink bg-surface"
        style={{ width: size, height: size }}
        aria-label={sublabel ? `${sublabel}: ${clamped}%` : `${clamped}%`}
      >
        <div
          className={`w-full transition-all duration-300 ${fillClass} opacity-25`}
          style={{ height: `${clamped}%` }}
        />
        <span className="absolute inset-0 flex items-center justify-center font-mono text-xs font-bold text-ink tabular-nums">
          {label ?? `${clamped}%`}
        </span>
      </div>
      {sublabel && (
        <span className="font-mono text-[11px] font-medium uppercase tracking-wide text-ink-muted">
          {sublabel}
        </span>
      )}
    </div>
  );
}
