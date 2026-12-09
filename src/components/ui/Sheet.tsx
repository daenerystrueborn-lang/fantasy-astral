import React, { useEffect } from 'react';

export function Sheet({
  open,
  title,
  onClose,
  children,
}: {
  open: boolean;
  title: string;
  onClose: () => void;
  children: React.ReactNode;
}) {
  useEffect(() => {
    if (!open) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [open, onClose]);

  if (!open) return null;
  return (
    <div className="fixed inset-0 z-[90] flex items-end sm:items-center justify-center" role="dialog" aria-modal="true" aria-label={title}>
      <button type="button" aria-label="Close" onClick={onClose} className="absolute inset-0 bg-black/60 cursor-default" />
      <div className="relative w-full sm:max-w-md max-h-[85vh] overflow-y-auto rounded-t-[var(--r-xl)] sm:rounded-[var(--r-xl)] border border-[var(--border-soft)] bg-[var(--panel)] p-[var(--sp-4)] pb-[calc(var(--sp-4)+env(safe-area-inset-bottom,0px))]">
        <h2 className="text-[length:var(--fs-lg)] font-extrabold text-[var(--ink)] mb-[var(--sp-3)]">{title}</h2>
        {children}
      </div>
    </div>
  );
}
