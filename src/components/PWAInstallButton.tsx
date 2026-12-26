import { Download, Smartphone, X } from 'lucide-react';
import { useState } from 'react';
import { usePWAInstall } from '../hooks/usePWAInstall';

interface PWAInstallButtonProps {
  compact?: boolean;
}

export function PWAInstallButton({ compact = false }: PWAInstallButtonProps) {
  const { isInstallable, isInstalled, isIOS, install } = usePWAInstall();
  const [showGuide, setShowGuide] = useState(false);

  if (isInstalled) {
    return null;
  }

  const label = compact ? 'Install' : 'Install Offline App';

  if (isInstallable) {
    return (
      <button
        type="button"
        onClick={() => void install()}
        className="neo-btn-secondary inline-flex items-center gap-2 px-4 py-2 text-sm whitespace-nowrap shrink-0 cursor-pointer"
      >
        <Download className="h-4 w-4" aria-hidden="true" />
        <span>{label}</span>
      </button>
    );
  }

  return (
    <>
      <button
        type="button"
        onClick={() => setShowGuide(true)}
        className="neo-btn-secondary inline-flex items-center gap-2 px-4 py-2 text-sm whitespace-nowrap shrink-0 cursor-pointer"
      >
        <Smartphone className="h-4 w-4" aria-hidden="true" />
        <span>{isIOS ? 'Install on iOS' : label}</span>
      </button>

      {showGuide && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/55 p-4"
          role="dialog"
          aria-modal="true"
          aria-labelledby="pwa-guide-title"
        >
          <div className="neo-card w-full max-w-md p-6">
            <div className="flex items-start justify-between gap-4">
              <h3 id="pwa-guide-title" className="text-xl font-bold text-ink">
                Install Granth for Offline Reading
              </h3>
              <button
                type="button"
                aria-label="Close install instructions"
                onClick={() => setShowGuide(false)}
                className="flex h-9 w-9 items-center justify-center rounded-md border-2 border-ink bg-white hover:bg-canvas cursor-pointer shrink-0"
              >
                <X className="h-4 w-4" />
              </button>
            </div>
            <p className="mt-3 text-sm leading-relaxed text-ink-muted">
              Granth caches your chapters, flashcards, audio summaries, and Feynman practice queue
              on your device so you can keep studying on flights or the metro.
            </p>
            <ol className="mt-4 space-y-2.5 text-sm text-ink">
              {isIOS ? (
                <>
                  <li>1. Tap the <strong>Share</strong> icon in Safari&apos;s toolbar.</li>
                  <li>2. Choose <strong>Add to Home Screen</strong>.</li>
                  <li>3. Launch Granth from your home screen with full offline support.</li>
                </>
              ) : (
                <>
                  <li>1. Open your browser menu (⋮) or look for the install icon in the address bar.</li>
                  <li>2. Select <strong>Install Granth</strong> or <strong>Add to Home Screen</strong>.</li>
                  <li>3. All saved chapters and flashcards remain available without internet.</li>
                </>
              )}
            </ol>
            <button
              type="button"
              onClick={() => setShowGuide(false)}
              className="neo-btn-primary mt-6 w-full py-2.5 text-sm cursor-pointer"
            >
              Got it
            </button>
          </div>
        </div>
      )}
    </>
  );
}
