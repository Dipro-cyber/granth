import type { ActiveView } from '../types';

interface TopBarProps {
  activeView: ActiveView;
  dueCount: number;
  motionEnabled: boolean;
  onToggleMotion: () => void;
  onNavigate: (view: ActiveView) => void;
}

export function TopBar({
  activeView,
  dueCount,
  motionEnabled,
  onToggleMotion,
  onNavigate,
}: TopBarProps) {
  const navItems: Array<{ id: ActiveView; label: string }> = [
    { id: 'library', label: 'Studio' },
    { id: 'reader', label: 'Dojo' },
    { id: 'flashcards', label: dueCount > 0 ? `Cards:${dueCount}` : 'Cards' },
    { id: 'ingest', label: 'Import' },
  ];

  return (
    <header className="sticky top-0 z-40 border-b border-ink bg-poster">
      <div className="mx-auto flex h-14 max-w-[1440px] items-center justify-between gap-1.5 px-2.5 sm:gap-6 sm:px-6">
        <button
          type="button"
          onClick={() => onNavigate('library')}
          className="font-pixel text-[13px] sm:text-xl font-bold text-ink whitespace-nowrap shrink-0 cursor-pointer hover:text-vermilion transition-colors"
        >
          GRANTH/01
        </button>

        <nav
          className="flex items-center gap-0.5 sm:gap-4"
          aria-label="Primary navigation"
        >
          {navItems.map((item) => {
            const isActive = activeView === item.id;
            return (
              <button
                key={item.id}
                type="button"
                onClick={() => onNavigate(item.id)}
                aria-current={isActive ? 'page' : undefined}
                className={`font-mono text-[10px] sm:text-xs tracking-tight sm:tracking-normal whitespace-nowrap shrink-0 cursor-pointer px-1 sm:px-1.5 py-0.5 transition-colors ${
                  isActive
                    ? 'bg-ink text-poster font-semibold'
                    : 'text-ink hover:bg-ink hover:text-poster'
                }`}
              >
                ({item.label})
              </button>
            );
          })}
        </nav>

        <div className="hidden md:flex items-center gap-4 shrink-0">
          <button
            type="button"
            onClick={onToggleMotion}
            aria-pressed={motionEnabled}
            className="font-mono text-xs text-ink whitespace-nowrap cursor-pointer hover:underline underline-offset-4"
          >
            (Motion: {motionEnabled ? 'on' : 'off'})
          </button>

          <button
            type="button"
            onClick={() => onNavigate('ingest')}
            className="poster-btn-ink px-4 py-2 font-mono text-xs uppercase tracking-wide whitespace-nowrap cursor-pointer"
          >
            Add chapter
          </button>
        </div>
      </div>
    </header>
  );
}
