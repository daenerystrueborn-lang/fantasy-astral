import { useCallback, useEffect, useState } from 'react';
import { classifyToast, toastDurationMs, type ToastTone } from '../engine/toast';

export interface ToastState {
  id: number;
  message: string;
  tone: ToastTone;
}

/** One shared toast: same position, duration and styling everywhere. */
export function useToast() {
  const [toast, setToast] = useState<ToastState | null>(null);

  const showToast = useCallback((message: string) => {
    setToast({ id: Date.now() + Math.random(), message, tone: classifyToast(message) });
  }, []);
  const dismissToast = useCallback(() => setToast(null), []);

  useEffect(() => {
    if (!toast) return;
    const t = window.setTimeout(() => setToast(null), toastDurationMs(toast.tone));
    return () => window.clearTimeout(t);
  }, [toast]);

  return { toast, showToast, dismissToast };
}
