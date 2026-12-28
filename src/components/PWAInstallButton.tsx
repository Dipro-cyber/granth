import { Download, Smartphone, X } from 'lucide-react';
import { useState } from 'react';
import { usePWAInstall } from '../hooks/usePWAInstall';

interface PWAInstallButtonProps {
  compact?: boolean;
}

export function PWAInstallButton({ compact = false }: PWAInstallButtonProps) {
  const { isInstallable, isInstalled, isIOS, install } = usePWAInstall();
  const [showGuide, setShowGuide] = useState(false);

  if (isInstalled) return null;

  const label = compact ? 'Install app' : 'Install Offline App';

  if (isInstallable) {
    return (
      <button
        type="button"
        onClick={() => void install()}
        className="poster-btn-vermilion inline-flex items-center gap-1.5 px-3.5 py-2 font-mono text-[11px] uppercase whitespace-nowrap shrink-0 cursor-pointer"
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
        className="poster-btn-ghost inline-flex items-center gap-1.5 px-3.5 py-2 font-mono text-[11px] uppercase whitespace-nowrap shrink-0 cursor-pointer"
      >
        <Smartphone className="h-3.5 w-3.5" aria-hidden="true" />
        <span>{isIOS ? 'Install iOS' : label}</span>
      </button>

      {showGuide && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-ink/70 p-4"
          role="dialog"
          aria-modal="true"
          aria-labelledby="pwa-guide-title"
        >
          <div className="w-full max-w-md border border-ink bg-bone p-6">
            <div className="flex items-start justify-between gap-4 border-b border-ink pb-3">
              <h3 id="pwa-guide-title" className="font-display text-xl font-bold text-ink">
                Install Granth Offline
              </h3>
              <button
                type="button"
                aria-label="Close install instructions"
                onClick={() => setShowGuide(false)}
                className="flex h-8 w-8 items-center justify-center border border-ink bg-surface hover:bg-ink hover:text-poster cursor-pointer shrink-0"
              >
                <X className="h-4 w-4" />
              </button>
            </div>
            <p className="mt-3 text-sm leading-relaxed text-ink-muted">
              Chapters, flashcards, cached audio briefs, and Feynman queue stay stored privately
              on your device for flights and metro commutes.
            </p>
            <ol className="mt-4 space-y-2 font-mono text-xs text-ink">
              {isIOS ? (
                <>
                  <li>01. Tap <strong>Share</strong> in Safari toolbar.</li>
                  <li>02. Choose <strong>Add to Home Screen</strong>.</li>
                  <li>03. Launch Granth anytime with offline access.</li>
                </>
              ) : (
                <>
                  <li>01. Open browser menu (⋮) or address bar install icon.</li>
                  <li>02. Choose <strong>Install Granth</strong> / <strong>Add to Home Screen</strong>.</li>
                  <li>03. All saved chapters remain ready offline.</li>
                </>
              )}
            </ol>
            <button
              type="button"
              onClick={() => setShowGuide(false)}
              className="poster-btn-ink mt-6 w-full py-2.5 font-mono text-xs uppercase cursor-pointer"
            >
              Got it
            </button>
          </div>
        </div>
      )}
    </>
  );
}
