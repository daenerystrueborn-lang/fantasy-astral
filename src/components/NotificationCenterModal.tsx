import React, { useEffect, useRef, useState } from 'react';
import { formatDiscordCompactTime } from '../engine/emotes';
import type { AppNotification, AppNotificationKind } from '../engine/notifications';
import {
  getNotificationPermissionState,
  requestSystemNotificationPermission,
} from '../services/notificationService';
import { GoldIcon, PlayerAvatarImg, type GoldIconName } from './Icons';

interface NotificationCenterModalProps {
  open: boolean;
  notifications: AppNotification[];
  browserNotificationsEnabled: boolean;
  onClose: () => void;
  onSelectNotification: (notif: AppNotification) => void;
  onMarkAllRead: () => void;
  onClearAll: () => void;
  onEnableBrowserNotifications: () => void;
  onOpenNotificationSettings: () => void;
  onOpenRanks: () => void;
}

const KIND_ICON: Record<AppNotificationKind, GoldIconName> = {
  dm: 'chat',
  mention: 'sparkle',
  chat: 'chat',
  guild: 'castle',
  quest: 'target',
  level: 'crown',
  system: 'bell',
};

export function NotificationCenterModal({
  open,
  notifications,
  browserNotificationsEnabled,
  onClose,
  onSelectNotification,
  onMarkAllRead,
  onClearAll,
  onEnableBrowserNotifications,
  onOpenNotificationSettings,
  onOpenRanks,
}: NotificationCenterModalProps) {
  const dialogRef = useRef<HTMLDialogElement>(null);
  const [perm, setPerm] = useState(() => getNotificationPermissionState());

  useEffect(() => {
    const dlg = dialogRef.current;
    if (!dlg) return;
    if (open) {
      setPerm(getNotificationPermissionState());
      if (!dlg.open) dlg.showModal();
    } else if (dlg.open) {
      dlg.close();
    }
  }, [open]);

  const unreadCount = notifications.reduce((sum, n) => sum + (n.read ? 0 : 1), 0);

  return (
    <dialog
      ref={dialogRef}
      aria-label="Realm Notifications"
      className="gold-dialog max-w-xl"
      onClick={(e) => {
        if (e.target === dialogRef.current) onClose();
      }}
      onCancel={(e) => {
        e.preventDefault();
        onClose();
      }}
    >
      <div className="space-y-4">
        <div className="flex items-center justify-between gap-3">
          <div className="flex items-center gap-2 min-w-0">
            <GoldIcon name="bell" className="w-4 h-4 text-[var(--gold-ink)]" />
            <h2 className="text-base font-extrabold text-[var(--ink)]">Notifications</h2>
            {unreadCount > 0 && (
              <span className="px-2 py-[var(--sp-0)] rounded-full gold-fill text-[length:var(--fs-2xs)] font-extrabold tabular-nums">
                {unreadCount} new
              </span>
            )}
          </div>

          <div className="flex items-center gap-2 shrink-0">
            {unreadCount > 0 && (
              <button
                type="button"
                onClick={onMarkAllRead}
                className="px-3 py-1 rounded-lg bg-[var(--surface)] hover:bg-[var(--card-hover)] border border-[var(--border-soft)] text-[length:var(--fs-2xs)] font-bold text-[var(--gold-ink)] cursor-pointer"
              >
                Mark all read
              </button>
            )}
            {notifications.length > 0 && (
              <button
                type="button"
                onClick={onClearAll}
                className="px-3 py-1 rounded-lg bg-[var(--surface)] hover:bg-[var(--card-hover)] border border-[var(--border-soft)] text-[length:var(--fs-2xs)] font-semibold text-[var(--muted)] hover:text-[var(--ink)] cursor-pointer"
              >
                Clear
              </button>
            )}
            <button
              type="button"
              onClick={onClose}
              aria-label="Close notifications"
              className="w-8 h-8 rounded-full bg-[var(--surface)] hover:bg-[var(--card-hover)] flex items-center justify-center text-[var(--ink)] cursor-pointer"
            >
              <GoldIcon name="close" className="w-4 h-4" />
            </button>
          </div>
        </div>

        {(perm === 'default' || !browserNotificationsEnabled) && perm !== 'unsupported' && (
          <div className="rounded-2xl bg-[var(--panel2)] border border-[var(--border-soft)] px-4 py-3 flex flex-wrap items-center justify-between gap-3">
            <div className="min-w-0">
              <div className="text-xs font-bold text-[var(--ink)]">
                Background Push Alerts
              </div>
              <div className="text-[length:var(--fs-2xs)] text-[var(--muted)]">
                Get pinged for DMs, @mentions, and guild messages even when you
                are reading a different conversation.
              </div>
            </div>
            <button
              type="button"
              onClick={async () => {
                const next = await requestSystemNotificationPermission();
                setPerm(next);
                onEnableBrowserNotifications();
              }}
              className="btn-gold px-3 py-2 text-[length:var(--fs-2xs)] cursor-pointer whitespace-nowrap"
            >
              Enable Alerts
            </button>
          </div>
        )}

        <div className="max-h-[55vh] overflow-y-auto space-y-2 pr-1">
          {notifications.length === 0 ? (
            <div className="rounded-2xl bg-[var(--surface)] border border-[var(--border-soft)] p-7 text-center space-y-3">
              <div className="w-10 h-10 rounded-full bg-[var(--panel2)] border border-[var(--border-soft)] mx-auto flex items-center justify-center text-[var(--gold-ink)]">
                <GoldIcon name="bell" className="w-5 h-5" />
              </div>
              <div className="text-sm font-bold text-[var(--ink)]">All caught up</div>
              <p className="text-xs text-[var(--muted)] max-w-xs mx-auto leading-relaxed">
                New DMs, @mentions, guild chat activity, claimable quests, and level-ups will appear here.
              </p>
            </div>
          ) : (
            notifications.map((n) => (
              <button
                key={n.id}
                type="button"
                onClick={() => onSelectNotification(n)}
                className={`w-full text-left rounded-2xl border px-4 py-3 flex items-start gap-3 cursor-pointer transition-colors ${
                  n.read
                    ? 'bg-[var(--surface)]/70 hover:bg-[var(--card-hover)] border-[var(--border-soft)]'
                    : 'bg-[var(--surface)] hover:bg-[var(--card-hover)] border-[var(--gold2)]/45'
                }`}
              >
                <span className="relative w-9 h-9 rounded-full bg-[var(--panel2)] border border-[var(--border-soft)] shrink-0 flex items-center justify-center overflow-hidden text-[var(--gold-ink)]">
                  {n.avatarUrl ? (
                    <PlayerAvatarImg
                      src={n.avatarUrl}
                      name={n.title}
                      className="w-full h-full object-cover"
                    />
                  ) : (
                    <GoldIcon name={KIND_ICON[n.kind]} className="w-4 h-4" />
                  )}
                  {!n.read && (
                    <span
                      className="absolute -top-0.5 -right-0.5 w-2.5 h-2.5 rounded-full bg-[var(--gold1)] ring-2 ring-[var(--panel)]"
                      aria-hidden="true"
                    />
                  )}
                </span>

                <span className="flex-1 min-w-0 space-y-[var(--sp-0)]">
                  <span className="flex items-center justify-between gap-2">
                    <span className="text-xs font-extrabold text-[var(--ink)] truncate">
                      {n.title}
                    </span>
                    <span className="text-[length:var(--fs-2xs)] text-[var(--muted)] tabular-nums shrink-0">
                      {formatDiscordCompactTime(n.createdAtMs)}
                    </span>
                  </span>
                  {n.body && (
                    <span className="block text-xs text-[var(--muted)] line-clamp-2 leading-relaxed">
                      {n.body}
                    </span>
                  )}
                </span>
              </button>
            ))
          )}
        </div>

        <div className="pt-2 border-t border-[var(--border-soft)] flex flex-wrap items-center justify-between gap-2">
          <button
            type="button"
            onClick={() => {
              onClose();
              onOpenNotificationSettings();
            }}
            className="text-xs font-semibold text-[var(--muted)] hover:text-[var(--ink)] cursor-pointer inline-flex items-center gap-2"
          >
            <GoldIcon name="sliders" className="w-3.5 h-3.5 text-[var(--gold-ink)]" />
            <span>Notification Settings</span>
          </button>

          <button
            type="button"
            onClick={() => {
              onClose();
              onOpenRanks();
            }}
            className="text-xs font-bold text-[var(--gold-ink)] hover:underline cursor-pointer inline-flex items-center gap-2"
          >
            <GoldIcon name="trophy" className="w-3.5 h-3.5" />
            <span>Leaderboard →</span>
          </button>
        </div>
      </div>
    </dialog>
  );
}
