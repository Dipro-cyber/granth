import type { ActiveView } from '../types';

interface TopBarProps {
  activeView: ActiveView;
  dueCount: number;
  onNavigate: (view: ActiveView) => void;
}

export function TopBar({ activeView, dueCount, onNavigate }: TopBarProps) {
  const navItems: Array<{ id: ActiveView; label: string }> = [
    { id: 'library', label: 'Library' },
    { id: 'reader', label: 'Dojo' },
    { id: 'flashcards', label: dueCount > 0 ? `Cards (${dueCount})` : 'Cards' },
    { id: 'ingest', label: 'Ingest' },
  ];

  return (
    <header className="sticky top-0 z-40 border-b-2 border-ink bg-indigo-deep text-[#FBFAFA]">
      <div className="mx-auto flex h-16 max-w-6xl items-center justify-between gap-4 px-4 sm:gap-8 sm:px-6">
        <button
          type="button"
          onClick={() => onNavigate('library')}
          className="text-xl font-bold tracking-tight text-[#FBFAFA] whitespace-nowrap shrink-0 cursor-pointer hover:text-saffron transition-colors"
        >
          Granth
        </button>

        <nav className="flex items-center gap-1 sm:gap-3" aria-label="Primary navigation">
          {navItems.map((item) => {
            const isActive = activeView === item.id;
            return (
              <button
                key={item.id}
                type="button"
                onClick={() => onNavigate(item.id)}
                aria-current={isActive ? 'page' : undefined}
                className={`px-3 py-1.5 text-sm font-medium rounded-md transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                  isActive
                    ? 'bg-white/15 text-[#FBFAFA] border border-white/25'
                    : 'text-[#D7DAF2] hover:text-white hover:bg-white/10'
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
          className="neo-btn-primary hidden sm:inline-flex items-center justify-center px-5 py-2 text-sm whitespace-nowrap shrink-0 cursor-pointer"
        >
          Add chapter
        </button>
      </div>
    </header>
  );
}
