import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  extractEmoteTokensFromDraft,
  formatEmoteToken,
  isAllowedChatImageUrl,
  type OnlineEmote,
} from '../engine/emotes';
import { DiscordEmotePicker } from './DiscordEmotePicker';
import { GoldIcon } from './Icons';

export interface ComposerReplyTarget {
  id: string;
  senderName: string;
  snippet: string;
}

interface DiscordComposerProps {
  draft: string;
  onChangeDraft: (next: string) => void;
  onSend: () => void;
  disabled?: boolean;
  sending?: boolean;
  enterToSend?: boolean;
  allowImages?: boolean;
  attachedImageUrl?: string | null;
  uploadingImage?: boolean;
  onPickImageFile?: (file: File) => void;
  onAttachImageUrl?: (url: string) => void;
  onClearImage?: () => void;
  replyTarget?: ComposerReplyTarget | null;
  onClearReply?: () => void;
  lockedActionLabel?: string;
  onLockedAction?: () => void;
  placeholder: string;
  ariaLabel: string;
  inputRef?: React.RefObject<HTMLTextAreaElement | null>;
  floatingAboveNav?: boolean;
}

const MARKDOWN_ACTIONS = [
  { label: 'B', title: 'Bold (**text**)', wrapLeft: '**', wrapRight: '**' },
  { label: 'I', title: 'Italic (*text*)', wrapLeft: '*', wrapRight: '*' },
  { label: 'U', title: 'Underline (__text__)', wrapLeft: '__', wrapRight: '__' },
  { label: 'S', title: 'Strike (~~text~~)', wrapLeft: '~~', wrapRight: '~~' },
  { label: '>', title: 'Quote (> text)', wrapLeft: '> ', wrapRight: '' },
  { label: '`', title: 'Code (`text`)', wrapLeft: '`', wrapRight: '`' },
  { label: '||', title: 'Spoiler (||text||)', wrapLeft: '||', wrapRight: '||' },
];

export const DiscordComposer = React.memo(function DiscordComposer({
  draft,
  onChangeDraft,
  onSend,
  disabled = false,
  sending = false,
  enterToSend = true,
  allowImages = false,
  attachedImageUrl = null,
  uploadingImage = false,
  onPickImageFile,
  onAttachImageUrl,
  onClearImage,
  replyTarget = null,
  onClearReply,
  lockedActionLabel,
  onLockedAction,
  placeholder,
  ariaLabel,
  inputRef,
  floatingAboveNav = false,
}: DiscordComposerProps) {
  const [emoteOpen, setEmoteOpen] = useState(false);
  const [formatBarOpen, setFormatBarOpen] = useState(false);
  const [imagePopoverOpen, setImagePopoverOpen] = useState(false);
  const [imageUrlInput, setImageUrlInput] = useState('');
  const localRef = useRef<HTMLTextAreaElement>(null);
  const resolvedRef = inputRef ?? localRef;

  const selectedEmotes = useMemo(
    () => extractEmoteTokensFromDraft(draft),
    [draft]
  );

  const canSubmit = Boolean(
    !disabled && !sending && !uploadingImage && (draft.trim() || attachedImageUrl)
  );

  // Smooth auto-resize textarea height up to 4 lines
  useEffect(() => {
    const el = resolvedRef.current;
    if (!el) return;
    el.style.height = 'auto';
    const nextH = Math.min(110, Math.max(40, el.scrollHeight));
    el.style.height = `${nextH}px`;
  }, [draft, resolvedRef]);

  const insertSnippet = (snippet: string, keepOpen = false) => {
    const el = resolvedRef.current;
    const needsLeadSpace =
      draft.length > 0 && !/\s$/.test(draft) && snippet.startsWith('[[');
    const addition = `${needsLeadSpace ? ' ' : ''}${snippet}${snippet.startsWith('[[') ? ' ' : ''}`;
    let next = draft + addition;

    if (el && typeof el.selectionStart === 'number') {
      const start = el.selectionStart;
      const end = el.selectionEnd ?? start;
      const before = draft.slice(0, start);
      const after = draft.slice(end);
      const spaceBefore =
        before.length > 0 && !/\s$/.test(before) && snippet.startsWith('[[')
          ? ' '
          : '';
      const spaceAfter =
        after.length > 0 && !/^\s/.test(after) && snippet.startsWith('[[')
          ? ' '
          : '';
      next = `${before}${spaceBefore}${snippet}${spaceAfter}${after}`;
    }

    if (next.length > 500) {
      next = next.slice(0, 500);
    }
    onChangeDraft(next);
    if (!keepOpen) {
      setEmoteOpen(false);
    }
    window.setTimeout(() => {
      resolvedRef.current?.focus();
    }, 10);
  };

  const applyWrapFormatting = (left: string, right: string) => {
    const el = resolvedRef.current;
    if (!el || typeof el.selectionStart !== 'number') {
      insertSnippet(`${left}text${right}`, true);
      return;
    }
    const start = el.selectionStart;
    const end = el.selectionEnd ?? start;
    const selected = draft.slice(start, end);
    const middle = selected || 'text';
    const next = `${draft.slice(0, start)}${left}${middle}${right}${draft.slice(end)}`.slice(0, 500);
    onChangeDraft(next);
    window.setTimeout(() => {
      const target = resolvedRef.current;
      if (!target) return;
      target.focus();
      const cursor = start + left.length + middle.length;
      target.setSelectionRange(start + left.length, cursor);
    }, 10);
  };

  const handleSelectEmote = (emote: OnlineEmote, keepOpen?: boolean) => {
    insertSnippet(formatEmoteToken(emote), Boolean(keepOpen));
  };

  const handleSelectUnicode = (emoji: string, keepOpen?: boolean) => {
    insertSnippet(emoji, Boolean(keepOpen));
  };

  const removeEmoteToken = (token: string) => {
    const next = draft
      .split(token)
      .join('')
      .replace(/ {2,}/g, ' ')
      .trimStart();
    onChangeDraft(next);
  };

  const handleKeyDown = (e: React.KeyboardEvent<HTMLTextAreaElement>) => {
    if (enterToSend && e.key === 'Enter' && !e.shiftKey) {
      e.preventDefault();
      if (canSubmit) {
        setEmoteOpen(false);
        onSend();
      }
    }
  };

  const wrapperClass = floatingAboveNav
    ? 'chat-composer-bar px-3 sm:px-5 pt-2 pb-2 md:pt-2 md:pb-[max(10px,env(safe-area-inset-bottom))] bg-transparent md:bg-[var(--bg)]/94 md:backdrop-blur-xl md:border-t md:border-[var(--border-soft)]/50 shrink-0'
    : 'chat-composer-bar px-3 sm:px-5 pt-2 pb-[max(10px,env(safe-area-inset-bottom))] bg-[var(--bg)]/94 backdrop-blur-xl border-t border-[var(--border-soft)]/50 shrink-0';

  if (disabled && onLockedAction && lockedActionLabel) {
    return (
      <div className={wrapperClass}>
        <button
          type="button"
          onClick={onLockedAction}
          className={`w-full min-h-[48px] bg-[var(--panel)]/90 hover:bg-[var(--surface)]/85 border border-[var(--gold2)]/25 hover:border-[var(--gold2)]/50 px-4 py-2 flex items-center justify-between gap-3 transition-colors cursor-pointer group ${
            floatingAboveNav
              ? 'rounded-full shadow-[0_8px_24px_rgba(0,0,0,0.45)] md:rounded-2xl md:shadow-none'
              : 'rounded-2xl'
          }`}
        >
          <span className="flex items-center gap-3 min-w-0 text-left">
            <GoldIcon name="lock" className="w-4 h-4 text-[var(--gold-ink)] shrink-0" />
            <span className="text-xs sm:text-sm font-medium text-[var(--muted)] group-hover:text-[var(--ink)] truncate">
              {placeholder}
            </span>
          </span>
          <span className="btn-gold px-4 py-2 text-xs shrink-0 whitespace-nowrap">
            {lockedActionLabel}
          </span>
        </button>
      </div>
    );
  }

  return (
    <div className={wrapperClass}>
      <div className="relative space-y-2">
        <DiscordEmotePicker
          open={emoteOpen && !disabled}
          onClose={() => setEmoteOpen(false)}
          onSelectEmote={handleSelectEmote}
          onSelectUnicode={handleSelectUnicode}
        />

        {/* Markdown & Text Formatting Toolbar */}
        {formatBarOpen && !disabled && (
          <div className="rounded-xl bg-[var(--panel)]/95 backdrop-blur-md border border-[var(--border-soft)] px-3 py-2 flex flex-wrap items-center justify-between gap-2 shadow-lg">
            <div className="flex flex-wrap items-center gap-1">
              {MARKDOWN_ACTIONS.map((act) => (
                <button
                  key={act.label}
                  type="button"
                  title={act.title}
                  onClick={() => applyWrapFormatting(act.wrapLeft, act.wrapRight)}
                  className="min-w-[34px] h-8 px-2 rounded-lg bg-[var(--surface)] hover:bg-[var(--card-hover)] border border-[var(--border-soft)] text-xs font-mono font-bold text-[var(--ink)] cursor-pointer transition-colors"
                >
                  {act.label}
                </button>
              ))}
            </div>
            <span className="text-[length:var(--fs-2xs)] text-[var(--muted)]">
              Supports @mentions · #channels · code blocks
            </span>
          </div>
        )}

        {/* Global Chat Image Attachment Popover */}
        {allowImages && imagePopoverOpen && !disabled && (
          <div className="rounded-xl bg-[var(--panel)]/95 backdrop-blur-md border border-[var(--border-soft)] p-3 space-y-3 shadow-lg">
            <div className="flex items-center justify-between gap-2">
              <span className="text-xs font-bold text-[var(--ink)]">Attach Image</span>
              <button
                type="button"
                onClick={() => setImagePopoverOpen(false)}
                aria-label="Close image attachment panel"
                className="text-xs text-[var(--muted)] hover:text-[var(--ink)] cursor-pointer"
              >
                Close
              </button>
            </div>
            <div className="flex flex-wrap items-center gap-2">
              {onPickImageFile && (
                <label className="px-3 py-2 rounded-xl bg-[var(--gold2)]/18 border border-[var(--gold2)]/40 text-xs font-bold text-[var(--gold-ink)] hover:bg-[var(--gold2)]/28 cursor-pointer whitespace-nowrap">
                  Upload File
                  <input
                    type="file"
                    accept="image/png,image/jpeg,image/webp,image/gif"
                    className="sr-only"
                    onChange={(e) => {
                      const file = e.currentTarget.files?.[0];
                      e.currentTarget.value = '';
                      if (file) {
                        setImagePopoverOpen(false);
                        onPickImageFile(file);
                      }
                    }}
                  />
                </label>
              )}
              {onAttachImageUrl && (
                <div className="flex-1 min-w-[200px] flex gap-2">
                  <input
                    type="url"
                    value={imageUrlInput}
                    onChange={(e) => setImageUrlInput(e.target.value)}
                    placeholder="Or paste https:// image URL..."
                    aria-label="Paste image URL"
                    className="flex-1 px-3 py-2 rounded-xl bg-[var(--card)] border border-[var(--border-soft)] text-xs text-[var(--ink)] placeholder:text-[var(--muted)] focus:outline-none focus:border-[var(--gold2)]/60"
                  />
                  <button
                    type="button"
                    disabled={!isAllowedChatImageUrl(imageUrlInput)}
                    onClick={() => {
                      onAttachImageUrl(imageUrlInput.trim());
                      setImageUrlInput('');
                      setImagePopoverOpen(false);
                    }}
                    className="btn-gold px-4 py-2 text-xs cursor-pointer disabled:opacity-40"
                  >
                    Attach
                  </button>
                </div>
              )}
            </div>
          </div>
        )}

        {/* Active Reply Target */}
        {replyTarget && (
          <div className="flex items-center justify-between gap-2 rounded-xl bg-[var(--panel2)] border border-[var(--border-soft)] px-3 py-2 text-xs">
            <div className="min-w-0 flex items-center gap-2">
              <span className="text-[var(--muted)]">Replying to</span>
              <span className="font-bold text-[var(--gold-ink)] shrink-0">
                @{replyTarget.senderName}
              </span>
              <span className="truncate text-[var(--muted)]">· {replyTarget.snippet}</span>
            </div>
            {onClearReply && (
              <button
                type="button"
                onClick={onClearReply}
                aria-label="Cancel reply"
                className="w-7 h-7 rounded-lg flex items-center justify-center text-[var(--muted)] hover:text-[var(--ink)] hover:bg-[var(--surface)] cursor-pointer shrink-0 font-bold"
              >
                ×
              </button>
            )}
          </div>
        )}

        {/* Attached Image Preview */}
        {(attachedImageUrl || uploadingImage) && (
          <div className="flex items-center gap-3 rounded-xl bg-[var(--panel2)] border border-[var(--border-soft)] px-3 py-2">
            {uploadingImage ? (
              <span className="text-xs text-[var(--muted)]">Uploading image...</span>
            ) : attachedImageUrl ? (
              <>
                <img
                  src={attachedImageUrl}
                  alt="Attachment preview"
                  referrerPolicy="no-referrer"
                  className="w-12 h-12 rounded-xl object-cover border border-[var(--border-soft)]"
                />
                <span className="text-xs font-medium text-[var(--ink)] flex-1 truncate">
                  Image ready to send
                </span>
                {onClearImage && (
                  <button
                    type="button"
                    onClick={onClearImage}
                    aria-label="Remove attached image"
                    className="px-3 py-1 rounded-lg bg-[var(--surface)] hover:bg-[var(--card-hover)] text-xs font-semibold text-[var(--muted)] hover:text-[var(--bad)] cursor-pointer"
                  >
                    Remove
                  </button>
                )}
              </>
            ) : null}
          </div>
        )}

        {selectedEmotes.length > 0 && (
          <div className="flex flex-wrap items-center gap-2 px-1">
            {selectedEmotes.map((item) => (
              <span
                key={item.token}
                className="inline-flex items-center gap-1 px-2 py-[var(--sp-0)] rounded-lg bg-[var(--surface)] border border-[var(--border-soft)] text-[length:var(--fs-2xs)] text-[var(--ink)]"
              >
                <img
                  src={item.url}
                  alt={item.name}
                  referrerPolicy="no-referrer"
                  className="w-4 h-4 object-contain"
                />
                <span className="font-mono text-[length:var(--fs-2xs)] text-[var(--muted)]">:{item.name}:</span>
                <button
                  type="button"
                  onClick={() => removeEmoteToken(item.token)}
                  aria-label={`Remove ${item.name} emote`}
                  className="text-[var(--muted)] hover:text-[var(--ink)] cursor-pointer ml-0.5"
                >
                  ×
                </button>
              </span>
            ))}
          </div>
        )}

        <form
          onSubmit={(e) => {
            e.preventDefault();
            if (canSubmit) {
              setEmoteOpen(false);
              onSend();
            }
          }}
          className={`flex items-end gap-2 bg-[var(--panel)]/95 md:bg-[var(--panel2)]/95 backdrop-blur-md border focus-within:border-[var(--gold2)]/65 focus-within:shadow-[0_0_0_3px_color-mix(in_srgb,var(--gold2)_14%,transparent)] pl-2 pr-2 py-2 transition-colors ${
            floatingAboveNav
              ? 'rounded-[26px] border-[var(--gold2)]/24 shadow-[0_8px_24px_rgba(0,0,0,0.48)] md:rounded-2xl md:border-[var(--border-soft)] md:shadow-none'
              : 'rounded-2xl border-[var(--border-soft)]'
          }`}
        >
          {allowImages && (
            <button
              type="button"
              disabled={disabled || uploadingImage}
              onClick={() => {
                setImagePopoverOpen((v) => !v);
                setEmoteOpen(false);
              }}
              aria-label="Attach image"
              title="Attach image"
              className={`min-w-[40px] h-10 rounded-xl flex items-center justify-center shrink-0 cursor-pointer transition-colors disabled:opacity-40 ${
                imagePopoverOpen || attachedImageUrl
                  ? 'bg-[var(--gold2)]/18 text-[var(--gold-ink)]'
                  : 'text-[var(--muted)] hover:text-[var(--ink)] hover:bg-[var(--surface)]'
              }`}
            >
              <GoldIcon name="image" className="w-[18px] h-[18px]" />
            </button>
          )}

          <button
            type="button"
            disabled={disabled}
            onClick={() => setFormatBarOpen((v) => !v)}
            aria-label="Toggle text formatting tricks"
            title="Text formatting"
            className={`min-w-[36px] h-10 rounded-xl flex items-center justify-center text-xs font-extrabold shrink-0 cursor-pointer transition-colors disabled:opacity-40 ${
              formatBarOpen
                ? 'bg-[var(--gold2)]/18 text-[var(--gold-ink)]'
                : 'text-[var(--muted)] hover:text-[var(--ink)] hover:bg-[var(--surface)]'
            }`}
          >
            Aa
          </button>

          <textarea
            ref={resolvedRef}
            rows={1}
            value={draft}
            disabled={disabled}
            maxLength={500}
            onChange={(e) => onChangeDraft(e.target.value)}
            onKeyDown={handleKeyDown}
            enterKeyHint={enterToSend ? 'send' : 'enter'}
            placeholder={placeholder}
            aria-label={ariaLabel}
            className="flex-1 min-w-0 max-h-[110px] py-2 px-1 bg-transparent border-0 focus:outline-none resize-none text-[length:var(--fs-lg)] sm:text-[length:var(--fs-md)] leading-snug text-[var(--ink)] placeholder:text-[var(--muted)] disabled:opacity-45"
          />

          {draft.length > 380 && (
            <span
              className={`text-[length:var(--fs-2xs)] font-mono tabular-nums self-center px-1 shrink-0 ${
                draft.length >= 485 ? 'text-[var(--bad)]' : 'text-[var(--muted)]'
              }`}
            >
              {500 - draft.length}
            </span>
          )}

          <button
            type="button"
            data-emote-trigger="true"
            disabled={disabled}
            onClick={() => setEmoteOpen((prev) => !prev)}
            aria-label="Open emote picker"
            aria-expanded={emoteOpen}
            title="Emotes & reactions"
            className={`min-w-[40px] h-10 rounded-xl flex items-center justify-center shrink-0 cursor-pointer transition-colors disabled:opacity-40 ${
              emoteOpen
                ? 'bg-[var(--gold2)]/18 text-[var(--gold-ink)]'
                : 'text-[var(--muted)] hover:text-[var(--ink)] hover:bg-[var(--surface)]'
            }`}
          >
            <svg
              viewBox="0 0 24 24"
              fill="none"
              stroke="currentColor"
              strokeWidth={1.8}
              strokeLinecap="round"
              strokeLinejoin="round"
              className="w-5 h-5"
              aria-hidden="true"
            >
              <circle cx="12" cy="12" r="9" />
              <path d="M8.5 14.5s1.3 2 3.5 2 3.5-2 3.5-2" />
              <circle cx="9.2" cy="9.8" r="0.8" fill="currentColor" />
              <circle cx="14.8" cy="9.8" r="0.8" fill="currentColor" />
            </svg>
          </button>

          <button
            type="submit"
            disabled={!canSubmit}
            aria-label="Send message"
            className={`min-w-[40px] h-10 rounded-xl flex items-center justify-center shrink-0 cursor-pointer transition-all disabled:opacity-35 disabled:cursor-not-allowed ${
              canSubmit
                ? 'gold-fill hover:brightness-110'
                : 'bg-[var(--surface)] text-[var(--muted)]'
            }`}
          >
            <GoldIcon name="send" className="w-4 h-4" />
          </button>
        </form>
      </div>
    </div>
  );
});
