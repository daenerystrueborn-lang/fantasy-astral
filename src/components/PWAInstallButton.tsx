import React, { useState } from 'react';
import { useOnlineStatus, usePWAInstall } from '../hooks/usePWAInstall';

export const PWAInstallButton: React.FC<{ compact?: boolean }> = ({ compact = false }) => {
  const { isInstallable, isInstalled, isIOS, install } = usePWAInstall();
  const [showIOSGuide, setShowIOSGuide] = useState(false);

  if (isInstalled) {
    return null;
  }

  if (isInstallable) {
    return (
      <button
        type="button"
        onClick={() => void install()}
        aria-label="Install Astral Fantasy App"
        title="Install App"
        className={
          compact
            ? 'w-9 h-9 rounded-full bg-[var(--panel)]/75 hover:bg-[var(--panel)]/95 backdrop-blur-md border border-[var(--gold2)]/40 inline-flex items-center justify-center text-[var(--gold-ink)] shadow-[0_6px_18px_rgba(0,0,0,0.45)] cursor-pointer'
            : 'inline-flex items-center gap-2 px-3 py-2 rounded-lg bg-[var(--surface)] hover:bg-[var(--card-hover)] border border-[var(--gold2)]/40 text-xs font-semibold text-[var(--gold-ink)] cursor-pointer transition-colors whitespace-nowrap shrink-0'
        }
      >
        <svg className="w-3.5 h-3.5 shrink-0" fill="none" stroke="currentColor" viewBox="0 0 24 24" aria-hidden="true">
          <path
            strokeLinecap="round"
            strokeLinejoin="round"
            strokeWidth="2"
            d="M4 16v1a3 3 0 003 3h10a3 3 0 003-3v-1m-4-4l-4 4m0 0l-4-4m4 4V4"
          />
        </svg>
        {!compact && <span>Install App</span>}
      </button>
    );
  }

  if (isIOS) {
    return (
      <>
        <button
          type="button"
          onClick={() => setShowIOSGuide(true)}
          aria-label="Install on iOS"
          title="Install on iOS"
          className={
            compact
              ? 'w-9 h-9 rounded-full bg-[var(--panel)]/75 hover:bg-[var(--panel)]/95 backdrop-blur-md border border-[var(--border-soft)] inline-flex items-center justify-center text-[var(--gold-ink)] shadow-[0_6px_18px_rgba(0,0,0,0.45)] cursor-pointer'
              : 'inline-flex items-center gap-2 px-3 py-2 rounded-lg bg-[var(--surface)] hover:bg-[var(--card-hover)] border border-[var(--border-soft)] text-xs font-semibold text-[var(--gold-ink)] cursor-pointer transition-colors whitespace-nowrap shrink-0'
          }
        >
          <svg className="w-3.5 h-3.5 shrink-0" fill="none" stroke="currentColor" viewBox="0 0 24 24" aria-hidden="true">
            <path
              strokeLinecap="round"
              strokeLinejoin="round"
              strokeWidth="2"
              d="M4 16v1a3 3 0 003 3h10a3 3 0 003-3v-1m-4-4l-4 4m0 0l-4-4m4 4V4"
            />
          </svg>
          {!compact && <span>Install</span>}
        </button>

        {showIOSGuide && (
          <div
            role="dialog"
            aria-modal="true"
            aria-label="Install on iPhone or iPad"
            className="fixed inset-0 z-50 flex items-center justify-center bg-black/65 backdrop-blur-sm p-4"
          >
            <div className="w-full max-w-sm rounded-2xl bg-[var(--panel)] border border-[var(--line)] p-6 shadow-2xl text-[var(--ink)]">
              <h3 className="text-base font-extrabold text-[var(--gold-ink)]">
                Install on iPhone / iPad
              </h3>
              <p className="mt-2 text-xs leading-relaxed text-[var(--muted)]">
                1. Tap the <strong className="text-[var(--ink)]">Share</strong> button in Safari&apos;s toolbar.
                <br />
                2. Scroll down and tap <strong className="text-[var(--ink)]">Add to Home Screen</strong>.
              </p>
              <button
                type="button"
                onClick={() => setShowIOSGuide(false)}
                className="mt-4 w-full btn-gold py-2 text-xs cursor-pointer"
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

export const OfflineIndicator: React.FC = () => {
  const isOnline = useOnlineStatus();

  if (isOnline) return null;

  return (
    <div
      role="status"
      aria-live="polite"
      className="fixed bottom-20 md:bottom-4 left-4 z-50 flex items-center gap-2 rounded-full bg-[#0c0c0c]/95 px-4 py-2 text-xs font-bold text-[var(--gold-ink)] border border-[color-mix(in_srgb,var(--gold2)_38%,transparent)] shadow-[0_10px_30px_rgba(0,0,0,0.7)] backdrop-blur-md"
    >
      <span className="h-2 w-2 rounded-full bg-[var(--gold2)] animate-pulse" aria-hidden="true" />
      <span>Offline Mode — Cached data active</span>
    </div>
  );
};
