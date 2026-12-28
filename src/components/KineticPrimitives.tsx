import { type ReactNode, useEffect, useRef, useState } from 'react';

/**
 * Razor-thin scroll progress bar pinned beneath the sticky TopBar.
 */
export function ScrollProgressBar({ motionEnabled }: { motionEnabled: boolean }) {
  const [pct, setPct] = useState(0);

  useEffect(() => {
    const update = () => {
      const max = Math.max(
        1,
        document.documentElement.scrollHeight - window.innerHeight
      );
      setPct(Math.min(100, Math.max(0, (window.scrollY / max) * 100)));
    };
    update();
    window.addEventListener('scroll', update, { passive: true });
    window.addEventListener('resize', update);
    return () => {
      window.removeEventListener('scroll', update);
      window.removeEventListener('resize', update);
    };
  }, []);

  return (
    <div
      aria-hidden="true"
      className="fixed left-0 right-0 top-14 z-40 h-[3px] bg-transparent pointer-events-none"
    >
      <div
        className="h-full bg-vermilion"
        style={{
          width: `${pct}%`,
          transition: motionEnabled ? 'width 60ms linear' : 'none',
        }}
      />
    </div>
  );
}

/**
 * IntersectionObserver brutalist shutter reveal — slides elements up with a crisp mechanical snap
 * as they scroll into the viewport. Stays visible immediately when motion is off.
 */
export function KineticReveal({
  children,
  motionEnabled,
  delayMs = 0,
  className = '',
}: {
  children: ReactNode;
  motionEnabled: boolean;
  delayMs?: number;
  className?: string;
}) {
  const ref = useRef<HTMLDivElement | null>(null);
  const [visible, setVisible] = useState(!motionEnabled);

  useEffect(() => {
    if (!motionEnabled) {
      setVisible(true);
      return;
    }
    const el = ref.current;
    if (!el || typeof IntersectionObserver === 'undefined') {
      setVisible(true);
      return;
    }
    const observer = new IntersectionObserver(
      (entries) => {
        for (const entry of entries) {
          if (entry.isIntersecting) {
            setVisible(true);
            observer.disconnect();
            break;
          }
        }
      },
      { threshold: 0.08, rootMargin: '0px 0px -24px 0px' }
    );
    observer.observe(el);
    return () => observer.disconnect();
  }, [motionEnabled]);

  if (!motionEnabled) {
    return <div className={className}>{children}</div>;
  }

  return (
    <div
      ref={ref}
      className={className}
      style={{
        opacity: visible ? 1 : 0,
        transform: visible ? 'translateY(0px)' : 'translateY(22px)',
        transition: `opacity 380ms cubic-bezier(0.16, 1, 0.3, 1) ${delayMs}ms, transform 420ms cubic-bezier(0.16, 1, 0.3, 1) ${delayMs}ms`,
        willChange: visible ? 'auto' : 'opacity, transform',
      }}
    >
      {children}
    </div>
  );
}

const SCRAMBLE_CHARS = '01/#*+=X';

/**
 * Flip-board glyph scramble decode on hover — gives titles and buttons a tactile kinetic feel.
 */
export function PixelScrambleText({
  text,
  motionEnabled,
  className = '',
}: {
  text: string;
  motionEnabled: boolean;
  className?: string;
}) {
  const [display, setDisplay] = useState(text);
  const timerRef = useRef<number | null>(null);

  useEffect(() => {
    setDisplay(text);
  }, [text]);

  useEffect(() => {
    return () => {
      if (timerRef.current !== null) window.clearInterval(timerRef.current);
    };
  }, []);

  const trigger = () => {
    if (!motionEnabled) return;
    if (timerRef.current !== null) window.clearInterval(timerRef.current);
    let step = 0;
    const target = text;
    timerRef.current = window.setInterval(() => {
      step += 1;
      const revealed = Math.floor(step * 0.75);
      if (revealed >= target.length) {
        setDisplay(target);
        if (timerRef.current !== null) {
          window.clearInterval(timerRef.current);
          timerRef.current = null;
        }
        return;
      }
      const next = target
        .split('')
        .map((ch, i) => {
          if (ch === ' ' || ch === '·' || ch === '/') return ch;
          if (i < revealed) return ch;
          return SCRAMBLE_CHARS[(step * 7 + i * 3) % SCRAMBLE_CHARS.length];
        })
        .join('');
      setDisplay(next);
    }, 28);
  };

  return (
    <span className={className} onMouseEnter={trigger}>
      {display}
    </span>
  );
}

/**
 * Reusable full-bleed kinetic ticker strip in ink, marigold poster, or vermilion.
 */
export function KineticMarquee({
  items,
  direction = 'left',
  variant = 'ink',
  speed = 'normal',
}: {
  items: string[];
  direction?: 'left' | 'right';
  variant?: 'ink' | 'poster' | 'vermilion';
  speed?: 'normal' | 'fast';
}) {
  const tone =
    variant === 'poster'
      ? 'bg-poster text-ink'
      : variant === 'vermilion'
      ? 'bg-vermilion text-white'
      : 'bg-ink text-poster';

  const trackClass =
    direction === 'right'
      ? 'marquee-track-reverse'
      : speed === 'fast'
      ? 'marquee-track-fast'
      : 'marquee-track';

  return (
    <div
      className={`marquee-paused overflow-hidden border-b border-ink py-2 select-none ${tone}`}
      aria-hidden="true"
    >
      <div className={`${trackClass} font-mono text-[11px] font-semibold uppercase tracking-[0.14em]`}>
        {Array.from({ length: 2 }).map((_, loopIdx) => (
          <div key={loopIdx} className="flex items-center gap-7 pr-7 whitespace-nowrap">
            {items.map((label, idx) => (
              <span key={`${loopIdx}-${idx}`} className="inline-flex items-center gap-7">
                <span>{label}</span>
                <span className="opacity-55">/</span>
              </span>
            ))}
          </div>
        ))}
      </div>
    </div>
  );
}
