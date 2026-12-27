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

  const label = compact ? 'Install app' : 'Install Offline App';

  if (isInstallable) {
    return (
      <button
        type="button"
        onClick={() => void install()}
        className="studio-btn-secondary inline-flex items-center gap-1.5 px-4 py-2 text-xs whitespace-nowrap shrink-0 cursor-pointer"
      >
        <Download className="h-3.5 w-3.5" aria-hidden="true" />
        <span>{label}</span>
      </button>
    );
  }

  return (
    <>
      <button
        type="button"
        onClick={() => setShowGuide(true)}
        className="studio-btn-secondary inline-flex items-center gap-1.5 px-4 py-2 text-xs whitespace-nowrap shrink-0 cursor-pointer"
      >
        <Smartphone className="h-3.5 w-3.5" aria-hidden="true" />
        <span>{isIOS ? 'Install on iOS' : label}</span>
      </button>

      {showGuide && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-ink/45 p-4 backdrop-blur-xs"
          role="dialog"
          aria-modal="true"
          aria-labelledby="pwa-guide-title"
        >
          <div className="studio-card w-full max-w-md p-6">
            <div className="flex items-start justify-between gap-4">
              <h3 id="pwa-guide-title" className="font-display text-xl font-semibold text-ink">
                Install Granth for Offline Study
              </h3>
              <button
                type="button"
                aria-label="Close install instructions"
                onClick={() => setShowGuide(false)}
                className="flex h-8 w-8 items-center justify-center rounded-full border border-line bg-stone-soft hover:bg-white cursor-pointer shrink-0"
              >
                <X className="h-4 w-4" />
              </button>
            </div>
            <p className="mt-3 text-sm leading-relaxed text-ink-muted">
              Your chapters, flashcards, cached audio briefs, and Feynman queue stay stored privately
              on your device for flights and metro commutes.
            </p>
            <ol className="mt-4 space-y-2 text-sm text-ink">
              {isIOS ? (
                <>
                  <li>1. Tap <strong>Share</strong> in Safari&apos;s toolbar.</li>
                  <li>2. Choose <strong>Add to Home Screen</strong>.</li>
                  <li>3. Open Granth from your home screen with offline access.</li>
                </>
              ) : (
                <>
                  <li>1. Open your browser menu (⋮) or click the install icon in the address bar.</li>
                  <li>2. Choose <strong>Install Granth</strong> or <strong>Add to Home Screen</strong>.</li>
                  <li>3. All saved chapters remain ready offline.</li>
                </>
              )}
            </ol>
            <button
              type="button"
              onClick={() => setShowGuide(false)}
              className="studio-btn-primary mt-6 w-full py-2.5 text-sm cursor-pointer"
            >
              Got it
            </button>
          </div>
        </div>
      )}
    </>
  );
}
