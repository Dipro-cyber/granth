interface LiveRecallRingProps {
  percent: number;
  size?: number;
  strokeWidth?: number;
  label?: string;
  sublabel?: string;
  colorClass?: string;
}

export function LiveRecallRing({
  percent,
  size = 64,
  strokeWidth = 6,
  label,
  sublabel,
  colorClass,
}: LiveRecallRingProps) {
  const clamped = Math.max(0, Math.min(100, Math.round(percent)));
  const radius = (size - strokeWidth) / 2;
  const circumference = 2 * Math.PI * radius;
  const offset = circumference - (clamped / 100) * circumference;

  const autoStroke =
    colorClass ??
    (clamped >= 75 ? 'stroke-sage' : clamped >= 40 ? 'stroke-saffron' : 'stroke-cobalt');

  return (
    <div className="inline-flex items-center gap-2.5">
      <div className="relative inline-flex items-center justify-center" style={{ width: size, height: size }}>
        <svg width={size} height={size} viewBox={`0 0 ${size} ${size}`} className="-rotate-90">
          <circle
            cx={size / 2}
            cy={size / 2}
            r={radius}
            fill="none"
            stroke="#E4E1D6"
            strokeWidth={strokeWidth}
          />
          <circle
            cx={size / 2}
            cy={size / 2}
            r={radius}
            fill="none"
            strokeWidth={strokeWidth}
            strokeLinecap="round"
            strokeDasharray={circumference}
            strokeDashoffset={offset}
            className={`${autoStroke} transition-[stroke-dashoffset,stroke] duration-500 ease-out`}
          />
        </svg>
        <span className="absolute font-mono text-xs font-semibold text-ink tabular-nums">
          {label ?? `${clamped}%`}
        </span>
      </div>
      {sublabel && <span className="text-xs font-medium text-ink-muted">{sublabel}</span>}
    </div>
  );
}
