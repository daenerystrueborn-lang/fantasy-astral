/**
 * Chat alert routing.
 *
 * Decides whether an incoming chat message should:
 *  - be ignored entirely (you sent it, it's blocked, it predates the watcher)
 *  - silently bump a per-conversation unread badge
 *  - raise an in-app notification (+ toast / chime)
 *  - raise an in-app notification and an OS push (app backgrounded)
 *
 * Keeping this pure makes the three chat watchers (DMs, global, guild) behave
 * identically and keeps it testable without Firestore or the DOM.
 */

export interface ChatAlertContext {
  /** Are we the sender? Never alert on our own message. */
  isOwnMessage: boolean;
  /** Sender is on the user's block list. */
  isBlocked: boolean;
  /** The message timestamp is newer than the watcher's high-water mark. */
  isNew: boolean;
  /** User is on the chat tab right now. */
  onChatTab: boolean;
  /** The document/tab is currently visible (not backgrounded). */
  documentVisible: boolean;
  /** The exact conversation this message belongs to is open on screen. */
  viewingThisThread: boolean;
  /** User enabled popups for this source (notifyDms / notifyGlobal / notifyGuild). */
  alertsEnabled: boolean;
}

export type ChatAlertDecision =
  | { action: 'ignore' }
  /** Bump the per-conversation unread badge only; no popup, no sound, no push. */
  | { action: 'unread-only' }
  /** Notification center + toast, optionally chime. */
  | { action: 'notify'; playSound: boolean; showToast: boolean }
  /** Notification center + toast + chime + OS push (app is backgrounded). */
  | { action: 'notify-and-push'; playSound: boolean; showToast: boolean };

export function decideChatAlert(ctx: ChatAlertContext): ChatAlertDecision {
  if (ctx.isOwnMessage || ctx.isBlocked || !ctx.isNew) {
    return { action: 'ignore' };
  }

  // Reading the exact conversation: it is already on screen, so it is read.
  if (ctx.onChatTab && ctx.documentVisible && ctx.viewingThisThread) {
    return { action: 'ignore' };
  }

  // Muted source: still track unread so the badges stay honest.
  if (!ctx.alertsEnabled) {
    return { action: 'unread-only' };
  }

  // Chat tab focused but a different conversation: pop in-app, stay quiet.
  if (ctx.onChatTab && ctx.documentVisible) {
    return { action: 'notify', playSound: false, showToast: true };
  }

  // Elsewhere in the app: full in-app notification with sound.
  if (ctx.documentVisible) {
    return { action: 'notify', playSound: true, showToast: true };
  }

  // Backgrounded tab or another app entirely: record it and fire an OS push.
  return { action: 'notify-and-push', playSound: true, showToast: false };
}

/** Stable notification id so a re-arrival of the same message updates, never duplicates. */
export function buildChatNotificationId(
  threadKey: string,
  messageId: string,
  createdAtMs: number
): string {
  const safeThread = threadKey.trim() || 'chat';
  const safeMessage = messageId.trim() || String(createdAtMs);
  return `${safeThread}-${safeMessage}`;
}

/** OS push tag per conversation, so a busy thread replaces its own notification. */
export function buildChatNotificationTag(threadKey: string): string {
  return `astral-chat-${threadKey.trim() || 'thread'}`;
}

/**
 * Nickname-aware @mention test used for global/guild mention alerts.
 * Inner whitespace is collapsed on both sides so "Ar Ia" can be pinged as
 * "@ar ia" or "@aria".
 */
export function isMentioned(body: string, myName: string): boolean {
  const name = myName.replace(/\s+/g, '').toLowerCase();
  if (!name) return false;
  const compactBody = body.replace(/\s+/g, ' ').toLowerCase();
  if (compactBody.includes(`@${name}`)) return true;
  return compactBody.replace(/\s+/g, '').includes(`@${name}`);
}
