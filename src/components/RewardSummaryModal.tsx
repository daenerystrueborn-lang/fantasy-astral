import React, { useEffect, useRef } from 'react';
import { GoldIcon } from './Icons';

export interface RewardSummaryPayload {
  kind: 'spin' | 'quest' | 'purchase' | 'levelup';
  title: string;
  subtitle?: string;
  imageUrl?: string;
  rewards: string[];
  note?: string;
  actionLabel?: string;
  onAction?: () => void;
}

interface RewardSummaryModalProps {
  reward: RewardSummaryPayload | null;
  onClose: () => void;
}

const KIND_META: Record<
  RewardSummaryPayload['kind'],
  { label: string; icon: 'sparkle' | 'trophy' | 'cart' | 'crown' }
> = {
  spin: { label: 'Banner Reward Unlocked', icon: 'sparkle' },
  quest: { label: 'Quest Complete', icon: 'trophy' },
  purchase: { label: 'Armory Acquisition', icon: 'cart' },
  levelup: { label: 'Hunter Ascension', icon: 'crown' },
};

export function RewardSummaryModal({ reward, onClose }: RewardSummaryModalProps) {
  const dialogRef = useRef<HTMLDialogElement>(null);

  useEffect(() => {
    const dlg = dialogRef.current;
    if (!dlg) return;
    if (reward) {
      if (!dlg.open) dlg.showModal();
    } else if (dlg.open) {
      dlg.close();
    }
  }, [reward]);

  const meta = reward ? KIND_META[reward.kind] : KIND_META.quest;

  return (
    <dialog
      ref={dialogRef}
      aria-label={reward?.title ?? 'Reward Summary'}
      className="gold-dialog gold-sheet-dialog overflow-hidden"
      onClick={(e) => {
        if (e.target === dialogRef.current) onClose();
      }}
      onCancel={(e) => {
        e.preventDefault();
        onClose();
      }}
    >
      {reward && (
        <div className="space-y-4">
          <div className="sm:hidden flex justify-center -mt-2 pb-1">
            <span className="w-10 h-1 rounded-full bg-white/20" aria-hidden="true" />
          </div>

          <div className="flex items-start justify-between gap-3">
            <div className="inline-flex items-center gap-2 text-[11px] font-extrabold uppercase tracking-[0.14em] text-[var(--gold1)]">
              <span className="w-6 h-6 rounded-full gold-fill flex items-center justify-center shrink-0">
                <GoldIcon name={meta.icon} className="w-3.5 h-3.5" />
              </span>
              <span>{meta.label}</span>
            </div>
            <button
              type="button"
              onClick={onClose}
              aria-label="Close reward summary"
              className="w-8 h-8 rounded-full bg-white/5 hover:bg-white/10 flex items-center justify-center cursor-pointer shrink-0"
            >
              <GoldIcon name="close" className="w-4 h-4" />
            </button>
          </div>

          {reward.imageUrl && (
            <div className="flex justify-center py-1">
              <div
                className="w-28 h-28 rounded-2xl overflow-hidden border border-[var(--gold2)]/50 p-1.5"
                style={{
                  background:
                    'radial-gradient(circle at 50% 35%, color-mix(in srgb, var(--gold1) 24%, transparent), var(--panel2))',
                }}
              >
                <img
                  src={reward.imageUrl}
                  alt={reward.title}
                  referrerPolicy="no-referrer"
                  className="w-full h-full object-contain rounded-xl"
                />
              </div>
            </div>
          )}

          <div className="text-center space-y-1">
            <h3 className="text-xl font-extrabold text-[var(--ink)]">{reward.title}</h3>
            {reward.subtitle && (
              <p className="text-xs sm:text-sm text-[var(--muted)]">{reward.subtitle}</p>
            )}
          </div>

          {reward.rewards.length > 0 && (
            <div className="rounded-2xl bg-[var(--surface)] border border-[var(--gold2)]/35 p-3 space-y-1.5">
              {reward.rewards.map((line, idx) => (
                <div
                  key={`${line}_${idx}`}
                  className="flex items-center justify-center gap-2 text-xs sm:text-sm font-bold text-[var(--gold1)] tabular-nums"
                >
                  <GoldIcon name="check" className="w-3.5 h-3.5 text-[var(--ok)] shrink-0" />
                  <span>{line}</span>
                </div>
              ))}
            </div>
          )}

          {reward.note && (
            <p className="text-xs text-center text-[var(--muted)]">{reward.note}</p>
          )}

          <div className="flex flex-col sm:flex-row gap-2.5 pt-1">
            {reward.onAction && reward.actionLabel && (
              <button
                type="button"
                onClick={() => {
                  const fn = reward.onAction;
                  onClose();
                  fn?.();
                }}
                className="btn-outline-gold flex-1 py-2.5 text-xs font-extrabold cursor-pointer"
              >
                {reward.actionLabel}
              </button>
            )}
            <button
              type="button"
              onClick={onClose}
              className="btn-gold flex-1 py-2.5 text-xs font-extrabold cursor-pointer"
            >
              Continue
            </button>
          </div>
        </div>
      )}
    </dialog>
  );
}
