import React from 'react';
import { GoldIcon } from '../Icons';
import type { ToastState } from '../../hooks/useToast';

export function Toast({
  toast,
  raised,
  onDismiss,
}: {
  toast: ToastState | null;
  /** Move to the top while the on-screen keyboard is open. */
  raised?: boolean;
  onDismiss?: () => void;
}) {
  if (!toast) return null;
  const isError = toast.tone === 'error';
  return (
    <div
      role={isError ? 'alert' : 'status'}
      aria-live={isError ? 'assertive' : 'polite'}
      onClick={onDismiss}
      className={`fixed left-1/2 -translate-x-1/2 z-50 max-w-[92vw] px-[var(--sp-4)] py-[var(--sp-3)] rounded-full bg-[var(--panel2)]/95 backdrop-blur-md text-[var(--ink)] border shadow-[0_16px_44px_rgba(0,0,0,0.78)] text-[length:var(--fs-sm)] font-medium flex items-center gap-[var(--sp-3)] cursor-pointer ${
        isError ? 'border-[var(--bad)]/70' : 'border-[color-mix(in_srgb,var(--gold2)_45%,transparent)]'
      } ${raised ? 'top-[calc(14px+env(safe-area-inset-top,0px))] md:top-auto md:bottom-20' : 'bottom-20'}`}
    >
      {isError ? (
        <span className="w-5 h-5 rounded-full bg-rose-500/20 text-rose-400 border border-rose-400/40 flex items-center justify-center shrink-0 text-[length:var(--fs-xs)] font-extrabold" aria-hidden="true">!</span>
      ) : (
        <span className="w-5 h-5 rounded-full gold-fill flex items-center justify-center shrink-0" aria-hidden="true">
          <GoldIcon name="check" className="w-3 h-3" />
        </span>
      )}
      <span className="truncate sm:whitespace-normal">{toast.message}</span>
    </div>
  );
}
