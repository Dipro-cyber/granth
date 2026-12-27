import type { ActiveView } from '../types';

interface TopBarProps {
  activeView: ActiveView;
  dueCount: number;
  onNavigate: (view: ActiveView) => void;
}

export function TopBar({ activeView, dueCount, onNavigate }: TopBarProps) {
  const navItems: Array<{ id: ActiveView; label: string }> = [
    { id: 'library', label: 'Studio' },
    { id: 'reader', label: 'Dojo' },
    { id: 'flashcards', label: dueCount > 0 ? `Cards (${dueCount})` : 'Cards' },
    { id: 'ingest', label: 'Import' },
  ];

  return (
    <header className="sticky top-0 z-40 border-b border-line bg-paper/90 backdrop-blur-md">
      <div className="mx-auto flex h-16 max-w-6xl items-center justify-between gap-2 px-3 sm:gap-8 sm:px-6">
        <button
          type="button"
          onClick={() => onNavigate('library')}
          className="font-display text-xl sm:text-2xl font-bold tracking-tight text-ink whitespace-nowrap shrink-0 cursor-pointer hover:text-saffron transition-colors"
        >
          Granth
        </button>

        <nav className="flex items-center gap-0.5 rounded-full border border-line bg-stone-soft/80 p-0.5 sm:gap-1 sm:p-1" aria-label="Primary navigation">
          {navItems.map((item) => {
            const isActive = activeView === item.id;
            return (
              <button
                key={item.id}
                type="button"
                onClick={() => onNavigate(item.id)}
                aria-current={isActive ? 'page' : undefined}
                className={`rounded-full px-2.5 py-1 text-xs font-medium transition-all whitespace-nowrap shrink-0 cursor-pointer sm:px-3.5 sm:py-1.5 sm:text-sm ${
                  isActive
                    ? 'bg-surface text-ink border border-ink/15 shadow-xs font-semibold'
                    : 'text-ink-muted hover:text-ink border border-transparent'
                }`}
              >
                {item.label}
              </button>
            );
          })}
        </nav>

        <button
          type="button"
          onClick={() => onNavigate('ingest')}
          className="studio-btn-primary hidden sm:inline-flex items-center justify-center px-5 py-2 text-sm whitespace-nowrap shrink-0 cursor-pointer"
        >
          Add chapter
        </button>
      </div>
    </header>
  );
}
