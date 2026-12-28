import { useEffect, useMemo, useRef, useState } from 'react';

/**
 * 5×7 bold modular pixel bitmap glyphs — engineered for giant edge-to-edge
 * Swiss brutalist kinetic poster displays inspired by RASTER/27.
 */
const GLYPHS: Record<string, string[]> = {
  '0': ['01110', '10001', '10011', '10101', '11001', '10001', '01110'],
  '1': ['00100', '01100', '00100', '00100', '00100', '00100', '01110'],
  '2': ['01110', '10001', '00001', '00110', '01000', '10000', '11111'],
  '3': ['11110', '00001', '00001', '01110', '00001', '00001', '11110'],
  '4': ['00010', '00110', '01010', '10010', '11111', '00010', '00010'],
  '5': ['11111', '10000', '10000', '11110', '00001', '00001', '11110'],
  '6': ['01110', '10000', '10000', '11110', '10001', '10001', '01110'],
  '7': ['11111', '00001', '00010', '00100', '01000', '01000', '01000'],
  '8': ['01110', '10001', '10001', '01110', '10001', '10001', '01110'],
  '9': ['01110', '10001', '10001', '01111', '00001', '00001', '01110'],
  '/': ['00001', '00010', '00010', '00100', '01000', '01000', '10000'],
  '%': ['11001', '11010', '00010', '00100', '01000', '01011', '10011'],
  ':': ['00000', '00100', '00100', '00000', '00100', '00100', '00000'],
  'G': ['01111', '10000', '10000', '10111', '10001', '10001', '01111'],
  'R': ['11110', '10001', '10001', '11110', '10100', '10010', '10001'],
  'A': ['01110', '10001', '10001', '11111', '10001', '10001', '10001'],
  'N': ['10001', '11001', '10101', '10011', '10001', '10001', '10001'],
  'T': ['11111', '00100', '00100', '00100', '00100', '00100', '00100'],
  'H': ['10001', '10001', '10001', '11111', '10001', '10001', '10001'],
  'S': ['01111', '10000', '10000', '01110', '00001', '00001', '11110'],
  'D': ['11110', '10001', '10001', '10001', '10001', '10001', '11110'],
  'O': ['01110', '10001', '10001', '10001', '10001', '10001', '01110'],
  'I': ['01110', '00100', '00100', '00100', '00100', '00100', '01110'],
  'C': ['01111', '10000', '10000', '10000', '10000', '10000', '01111'],
  'E': ['11111', '10000', '10000', '11110', '10000', '10000', '11111'],
  'F': ['11111', '10000', '10000', '11110', '10000', '10000', '10000'],
  'J': ['00111', '00010', '00010', '00010', '10010', '10010', '01100'],
  'K': ['10001', '10010', '10100', '11000', '10100', '10010', '10001'],
  'L': ['10000', '10000', '10000', '10000', '10000', '10000', '11111'],
  'M': ['10001', '11011', '10101', '10101', '10001', '10001', '10001'],
  'P': ['11110', '10001', '10001', '11110', '10000', '10000', '10000'],
  'U': ['10001', '10001', '10001', '10001', '10001', '10001', '01110'],
  'V': ['10001', '10001', '10001', '10001', '10001', '01010', '00100'],
  'W': ['10001', '10001', '10001', '10101', '10101', '11011', '10001'],
  'B': ['11110', '10001', '10001', '11110', '10001', '10001', '11110'],
  'Y': ['10001', '10001', '01010', '00100', '00100', '00100', '00100'],
  ' ': ['00000', '00000', '00000', '00000', '00000', '00000', '00000'],
};

interface KineticPixelGlyphsProps {
  text: string;
  motionEnabled: boolean;
  caption?: string;
  fillColor?: string;
  compact?: boolean;
}

interface SquareCell {
  key: string;
  gx: number;
  gy: number;
  seed: number;
}

/**
 * Giant edge-to-edge modular square-pixel SVG display.
 * Squares assemble smoothly on text change, scatter organically on cursor proximity,
 * and burst cleanly on click — honoring (Motion: on/off).
 */
export function KineticPixelGlyphs({
  text,
  motionEnabled,
  caption,
  fillColor = '#0A0A0A',
  compact = false,
}: KineticPixelGlyphsProps) {
  const containerRef = useRef<HTMLDivElement | null>(null);
  const [pointer, setPointer] = useState<{ x: number; y: number } | null>(null);
  const [burstTick, setBurstTick] = useState(0);
  const [mountedKey, setMountedKey] = useState(0);

  const upper = text.toUpperCase().slice(0, 8);
  const gapCols = 1;
  const rows = 7;
  const cols = upper.length * 5 + Math.max(0, upper.length - 1) * gapCols;

  const cells: SquareCell[] = useMemo(() => {
    const out: SquareCell[] = [];
    for (let ci = 0; ci < upper.length; ci += 1) {
      const ch = upper[ci]!;
      const bitmap = GLYPHS[ch] ?? GLYPHS[' ']!;
      const xOffset = ci * (5 + gapCols);
      for (let r = 0; r < rows; r += 1) {
        const line = bitmap[r]!;
        for (let c = 0; c < 5; c += 1) {
          if (line[c] === '1') {
            const gx = xOffset + c;
            const gy = r;
            const seed = ((gx * 37 + gy * 91 + ci * 13) % 100) / 100;
            out.push({ key: `${ci}-${r}-${c}`, gx, gy, seed });
          }
        }
      }
    }
    return out;
  }, [upper]);

  // Trigger crisp assembly wave whenever displayed text changes
  useEffect(() => {
    if (!motionEnabled) return;
    setMountedKey((k) => k + 1);
  }, [upper, motionEnabled]);

  // Brief click scatter-and-snap burst
  useEffect(() => {
    if (!motionEnabled || burstTick === 0) return;
    const t = window.setTimeout(() => setBurstTick(0), 280);
    return () => window.clearTimeout(t);
  }, [burstTick, motionEnabled]);

  const handlePointerMove = (e: React.PointerEvent<HTMLDivElement>) => {
    if (!motionEnabled || !containerRef.current) return;
    const rect = containerRef.current.getBoundingClientRect();
    const nx = ((e.clientX - rect.left) / Math.max(1, rect.width)) * cols;
    const ny = ((e.clientY - rect.top) / Math.max(1, rect.height)) * rows;
    setPointer({ x: nx, y: ny });
  };

  return (
    <div
      ref={containerRef}
      onPointerMove={handlePointerMove}
      onPointerLeave={() => setPointer(null)}
      onClick={() => {
        if (motionEnabled) setBurstTick((t) => t + 1);
      }}
      role="img"
      aria-label={`${upper}${caption ? ` — ${caption}` : ''}`}
      className={`relative w-full select-none cursor-crosshair overflow-hidden ${
        compact ? 'py-0.5' : 'py-2'
      }`}
    >
      <svg
        viewBox={`-0.6 -0.8 ${cols + 1.2} ${rows + 1.6}`}
        className="block h-auto w-full overflow-visible"
        preserveAspectRatio="xMidYMid meet"
      >
        {cells.map((cell) => {
          let dx = 0;
          let dy = 0;
          let scale = 1;

          if (motionEnabled && pointer) {
            const distX = cell.gx + 0.5 - pointer.x;
            const distY = cell.gy + 0.5 - pointer.y;
            const dist = Math.hypot(distX, distY);
            const radius = 3.8;
            if (dist < radius && dist > 0.01) {
              const force = (1 - dist / radius) * 1.35;
              dx = (distX / dist) * force;
              dy = (distY / dist) * force;
              scale = 0.84;
            }
          }

          if (motionEnabled && burstTick > 0) {
            const angle = cell.seed * Math.PI * 2;
            dx += Math.cos(angle) * 1.05;
            dy += Math.sin(angle) * 1.05;
            scale = 0.72;
          }

          const staggerMs = motionEnabled ? Math.round(cell.seed * 180) : 0;

          return (
            <rect
              key={`${mountedKey}-${cell.key}`}
              x={cell.gx}
              y={cell.gy}
              width={0.96}
              height={0.96}
              fill={fillColor}
              style={{
                transformOrigin: `${cell.gx + 0.48}px ${cell.gy + 0.48}px`,
                transform: `translate(${dx}px, ${dy}px) scale(${scale})`,
                transition: motionEnabled
                  ? `transform 260ms cubic-bezier(0.16, 1, 0.3, 1) ${staggerMs * 0.14}ms`
                  : 'none',
              }}
            />
          );
        })}
      </svg>
    </div>
  );
}
