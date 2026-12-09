export type ToastTone = 'success' | 'error';

export const TOAST_SUCCESS_MS = 2800;
export const TOAST_ERROR_MS = 5000;

const ERROR_WORDS = /\b(error|failed|unable|couldn.t|can.t|denied|blocked|not sent|not authorized|unauthorized|expired)\b/i;

export function classifyToast(message: string): ToastTone {
  return ERROR_WORDS.test(message) ? 'error' : 'success';
}

/** Errors stay longer than confirmations so people have time to read how to fix them. */
export function toastDurationMs(tone: ToastTone): number {
  return tone === 'error' ? TOAST_ERROR_MS : TOAST_SUCCESS_MS;
}
