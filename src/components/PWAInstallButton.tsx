import React, { useState } from 'react';
import { Download } from 'lucide-react';
import { usePWAInstall } from '../hooks/usePWAInstall';

export const PWAInstallButton: React.FC<{ compact?: boolean }> = ({ compact = false }) => {
  const { isInstallable, isInstalled, isIOS, install } = usePWAInstall();
  const [showGuide, setShowGuide] = useState(false);

  if (isInstalled) return null;

  if (isInstallable) {
    return (
      <button
        type="button"
        onClick={install}
        className={`inline-flex items-center justify-center gap-2 rounded-md font-medium bg-[var(--accent)] text-[var(--panel)] hover:opacity-95 transition-opacity whitespace-nowrap shrink-0 cursor-pointer ${
          compact ? 'min-h-[38px] px-3 py-1.5 text-xs' : 'w-full min-h-[42px] px-3.5 py-2 text-sm'
        }`}
      >
        <Download className="w-4 h-4 shrink-0" aria-hidden="true" />
        Install App
      </button>
    );
  }

  if (isIOS) {
    return (
      <>
        <button
          type="button"
          onClick={() => setShowGuide(true)}
          className={`inline-flex items-center justify-center gap-2 rounded-md font-medium border border-[var(--line)] bg-[var(--panel)] text-[var(--ink)] whitespace-nowrap shrink-0 cursor-pointer ${
            compact ? 'min-h-[38px] px-3 py-1.5 text-xs' : 'w-full min-h-[42px] px-3.5 py-2 text-sm'
          }`}
        >
          <Download className="w-4 h-4 shrink-0" aria-hidden="true" />
          Install on iOS
        </button>

        {showGuide && (
          <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 p-4">
            <div
              role="dialog"
              aria-modal="true"
              aria-labelledby="ios-install-title"
              className="w-full max-w-sm rounded-lg border border-[var(--line)] bg-[var(--panel)] p-5 shadow-xl"
            >
              <h3 id="ios-install-title" className="font-display text-base font-semibold m-0">
                Install on iPhone or iPad
              </h3>
              <ol className="text-sm text-[var(--muted)] mt-3 mb-4 pl-5 space-y-1.5">
                <li>Tap the Share icon in the Safari toolbar.</li>
                <li>Scroll down and tap Add to Home Screen.</li>
              </ol>
              <button
                type="button"
                onClick={() => setShowGuide(false)}
                className="w-full min-h-[42px] rounded-md bg-[var(--accent)] text-[var(--panel)] text-sm font-semibold cursor-pointer"
              >
                Close
              </button>
            </div>
          </div>
        )}
      </>
    );
  }

  return null;
};
