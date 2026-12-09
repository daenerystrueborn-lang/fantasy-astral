/** Typing + read-receipt helpers for DM rooms (pure, so they are easy to test). */

export const TYPING_SEND_INTERVAL_MS = 3000;
export const TYPING_EXPIRE_MS = 6000;

export function shouldSendTyping(lastSentMs: number, nowMs: number, draft: string): boolean {
  return draft.trim().length > 0 && nowMs - lastSentMs >= TYPING_SEND_INTERVAL_MS;
}

export function isPeerTyping(typingAtMs: number | null | undefined, nowMs: number): boolean {
  if (!typingAtMs) return false;
  const age = nowMs - typingAtMs;
  return age >= -2000 && age <= TYPING_EXPIRE_MS;
}

/** "Seen" shows once the other person read at or after the time of my newest message. */
export function isSeen(peerReadAtMs: number | null | undefined, lastOwnMessageMs: number | null | undefined): boolean {
  if (!peerReadAtMs || !lastOwnMessageMs) return false;
  return peerReadAtMs >= lastOwnMessageMs;
}
