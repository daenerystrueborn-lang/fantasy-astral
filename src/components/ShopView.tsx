import React, { useEffect, useMemo, useRef, useState } from 'react';
import type { ShopEntry } from '../data/botData';
import {
  checkShopPurchaseEligibility,
  filterShopItems,
  type PlayerState,
} from '../engine/gameRules';
import { FadeUp } from './FadeUp';
import { GoldIcon, ShopHeroBackdrop, ShopItemArtwork } from './Icons';

interface ShopViewProps {
  state: PlayerState;
  items: ShopEntry[];
  loading: boolean;
  initialItemId?: string | null;
  onSelectItemChange?: (itemId: string | null) => void;
  onRefresh: () => void;
  /** Resolves `true` only when the purchase actually went through. */
  onBuyItem: (item: ShopEntry) => Promise<boolean>;
  onRequireLogin: () => void;
  onOpenPremium?: () => void;
  onBack: () => void;
}

const RARITY_FILTERS = ['all', 'mythic', 'legendary', 'epic', 'rare', 'uncommon', 'common'] as const;

export function ShopView({
  state,
  items,
  loading,
  initialItemId = null,
  onSelectItemChange,
  onRefresh,
  onBuyItem,
  onRequireLogin,
  onOpenPremium,
  onBack,
}: ShopViewProps) {
  const [shelfKey, setShelfKey] = useState<string>('all');
  const [rarityFilter, setRarityFilter] = useState<string>('all');
  const [searchQuery, setSearchQuery] = useState('');
  const [selectedItem, setSelectedItem] = useState<ShopEntry | null>(null);
  const [buyingIds, setBuyingIds] = useState<Set<string>>(() => new Set());
  const dialogRef = useRef<HTMLDialogElement>(null);

  useEffect(() => {
    if (!initialItemId) {
      if (selectedItem) setSelectedItem(null);
      return;
    }
    const match = items.find((it) => it.id === initialItemId);
    if (match && selectedItem?.id !== match.id) {
      setSelectedItem(match);
    }
  }, [initialItemId, items]);

  const openItemModal = (item: ShopEntry | null) => {
    setSelectedItem(item);
    onSelectItemChange?.(item?.id ?? null);
  };

  const shelves = useMemo(() => {
    const map = new Map<string, { key: string; label: string; count: number }>();
    for (const item of items) {
      const existing = map.get(item.shelfKey);
      if (existing) {
        existing.count += 1;
      } else {
        map.set(item.shelfKey, { key: item.shelfKey, label: item.shelfLabel, count: 1 });
      }
    }
    return Array.from(map.values());
  }, [items]);

  const filteredItems = useMemo(
    () => filterShopItems(items, shelfKey, rarityFilter, searchQuery),
    [items, shelfKey, rarityFilter, searchQuery]
  );

  useEffect(() => {
    const dlg = dialogRef.current;
    if (!dlg) return;
    if (selectedItem) {
      if (!dlg.open) dlg.showModal();
    } else if (dlg.open) {
      dlg.close();
    }
  }, [selectedItem]);

  const handleBuy = async (item: ShopEntry) => {
    if (!state.signedIn) {
      openItemModal(null);
      onRequireLogin();
      return;
    }
    if (buyingIds.has(item.id)) return;
    setBuyingIds((prev) => new Set(prev).add(item.id));
    try {
      const ok = await onBuyItem(item);
      // Only dismiss on success — a failed purchase keeps the sheet open so the
      // user can see the error and retry instead of a silent close.
      if (ok) openItemModal(null);
    } finally {
      setBuyingIds((prev) => {
        const next = new Set(prev);
        next.delete(item.id);
        return next;
      });
    }
  };

  const totalOwnedCount = state.inventory.reduce((acc, s) => acc + s.qty, 0);

  return (
    <div className="space-y-6 pb-6">
      {/* Structured Full-Bleed Shop Hero */}
      <section
        aria-label="Game Shop"
        className="relative w-full overflow-hidden pt-14 sm:pt-16 pb-7 sm:pb-9 min-h-[260px] sm:min-h-[320px] flex items-end border-b border-[var(--border-soft)]"
      >
        <ShopHeroBackdrop />

        <div className="relative z-10 w-full max-w-6xl mx-auto px-4 sm:px-6 flex flex-col sm:flex-row sm:items-end justify-between gap-4">
          <FadeUp immediate index={0} className="max-w-lg space-y-2">
            <span className="text-[length:var(--fs-2xs)] font-bold uppercase tracking-[0.16em] text-[var(--gold1)] drop-shadow-[0_1px_6px_rgba(0,0,0,0.85)]">
              Armory, Potions &amp; Relics
            </span>
            <h1 className="text-3xl sm:text-5xl font-extrabold tracking-tight text-white drop-shadow-[0_2px_16px_rgba(0,0,0,0.92)]">
              Game Shop
            </h1>
            <p className="text-xs sm:text-sm text-white/85 tabular-nums drop-shadow-[0_1px_10px_rgba(0,0,0,0.85)]">
              {items.length > 0
                ? `${items.length} live items across ${shelves.length} shelves`
                : 'Live catalog from Astral Bot'}
            </p>
          </FadeUp>

          <FadeUp immediate index={1} className="flex flex-wrap items-center gap-3 shrink-0">
            {state.signedIn && (
              <div className="inline-flex items-center gap-3 px-4 py-2 rounded-xl bg-black/65 backdrop-blur-md border border-white/12 text-xs font-bold tabular-nums">
                <span className="text-[var(--gold1)] inline-flex items-center gap-1">
                  <GoldIcon name="gem" className="w-3.5 h-3.5" />
                  {state.gems.toLocaleString('en-US')}
                </span>
                <span className="text-white/30" aria-hidden="true">·</span>
                <span className="text-white inline-flex items-center gap-1">
                  <GoldIcon name="coin" className="w-3.5 h-3.5 text-[var(--gold1)]" />
                  {state.solars.toLocaleString('en-US')}
                </span>
                <span className="text-white/30 hidden sm:inline" aria-hidden="true">·</span>
                <span className="text-white/75 hidden sm:inline">Bag {totalOwnedCount}</span>
              </div>
            )}
            {onOpenPremium && (
              <button
                type="button"
                onClick={onOpenPremium}
                className="px-4 py-2 rounded-xl bg-black/65 hover:bg-black/85 backdrop-blur-md border border-[var(--gold2)]/40 text-xs font-bold text-[var(--gold1)] cursor-pointer inline-flex items-center gap-2 whitespace-nowrap shrink-0 transition-colors"
              >
                <GoldIcon name="crown" className="w-3.5 h-3.5" />
                <span>Premium Plans</span>
              </button>
            )}
          </FadeUp>
        </div>
      </section>

      {/* Search & Shelf Filter Bar */}
      <FadeUp index={1} className="max-w-6xl mx-auto px-4 sm:px-6 space-y-5">
        <div className="space-y-3">
          <div className="flex flex-col sm:flex-row sm:items-center gap-3">
            <div className="relative flex-1 min-w-[200px]">
              <label htmlFor="shop-search" className="sr-only">
                Search shop items
              </label>
              <input
                id="shop-search"
                type="search"
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                placeholder="Search weapons, armor, potions, relics, tools..."
                className="w-full px-4 py-3 rounded-xl bg-[var(--card)] text-sm text-[var(--ink)] placeholder:text-[var(--muted)] border border-[var(--border-soft)]"
              />
            </div>

            <div className="flex items-center gap-2 shrink-0">
              <label htmlFor="shop-rarity-select" className="sr-only">
                Filter by rarity
              </label>
              <select
                id="shop-rarity-select"
                value={rarityFilter}
                onChange={(e) => setRarityFilter(e.target.value)}
                className="px-4 py-3 rounded-xl bg-[var(--card)] border border-[var(--border-soft)] text-xs font-bold text-[var(--ink)] capitalize cursor-pointer"
              >
                {RARITY_FILTERS.map((r) => (
                  <option key={r} value={r} className="capitalize">
                    {r === 'all' ? 'All Rarities' : r}
                  </option>
                ))}
              </select>
            </div>
          </div>

          <div className="flex flex-wrap gap-2" role="group" aria-label="Shop shelves">
            <button
              type="button"
              aria-pressed={shelfKey === 'all'}
              onClick={() => setShelfKey('all')}
              className={`px-4 py-2 rounded-xl text-xs font-bold cursor-pointer transition-colors whitespace-nowrap shrink-0 tabular-nums ${
                shelfKey === 'all'
                  ? 'gold-fill'
                  : 'bg-[var(--card)] text-[var(--muted)] hover:text-[var(--ink)] border border-[var(--border-soft)]'
              }`}
            >
              All ({items.length})
            </button>
            {shelves.map((s) => (
              <button
                key={s.key}
                type="button"
                aria-pressed={shelfKey === s.key}
                onClick={() => setShelfKey(s.key)}
                className={`px-4 py-2 rounded-xl text-xs font-bold cursor-pointer transition-colors whitespace-nowrap shrink-0 tabular-nums ${
                  shelfKey === s.key
                    ? 'gold-fill'
                    : 'bg-[var(--card)] text-[var(--muted)] hover:text-[var(--ink)] border border-[var(--border-soft)]'
                }`}
              >
                {s.label} ({s.count})
              </button>
            ))}
          </div>
        </div>

      {/* Loading / Empty / Full Live Grid */}
      {loading && items.length === 0 ? (
        <div className="grid grid-cols-2 md:grid-cols-3 lg:grid-cols-4 gap-4">
          {Array.from({ length: 8 }).map((_, idx) => (
            <div key={idx} className="h-64 rounded-3xl bg-[var(--card)] animate-pulse" />
          ))}
        </div>
      ) : items.length === 0 ? (
        <div className="py-12 px-6 text-center rounded-3xl bg-[var(--card)] border border-[var(--border-soft)] space-y-3">
          <p className="text-sm font-semibold text-[var(--ink)]">
            Unable to load shop items right now.
          </p>
          <button
            type="button"
            onClick={onRefresh}
            className="btn-outline-gold px-5 py-2 text-xs cursor-pointer"
          >
            Retry
          </button>
        </div>
      ) : filteredItems.length === 0 ? (
        <div className="py-12 px-6 text-center rounded-3xl bg-[var(--card)] border border-[var(--border-soft)] space-y-3">
          <p className="text-sm text-[var(--muted)]">
            No items match your current filter.
          </p>
          <button
            type="button"
            onClick={() => {
              setShelfKey('all');
              setRarityFilter('all');
              setSearchQuery('');
            }}
            className="btn-outline-gold px-4 py-2 text-xs cursor-pointer"
          >
            Reset filters
          </button>
        </div>
      ) : (
        <div className="grid grid-cols-2 md:grid-cols-3 lg:grid-cols-4 gap-4">
          {filteredItems.map((item, idx) => {
            const ownedQty = state.inventory.find((s) => s.id === item.id)?.qty ?? 0;
            const eligibility = checkShopPurchaseEligibility(item, state);
            const isBuying = buyingIds.has(item.id);

            return (
              <div
                key={item.id}
                className="rounded-2xl p-4 sm:p-5 flex flex-col justify-between gap-4 relative overflow-hidden transition-transform hover:-translate-y-0.5 border border-white/[0.06]"
                style={{
                  background: 'transparent',
                }}
              >
                <button
                  type="button"
                  onClick={() => openItemModal(item)}
                  className="text-left space-y-3 cursor-pointer flex-1 flex flex-col"
                >
                  <div className="flex items-start justify-between gap-2 min-h-[20px] w-full">
                    <span className="text-[length:var(--fs-2xs)] font-semibold capitalize text-[var(--muted)]">
                      {item.rarity} · {item.shelfLabel}
                    </span>
                    {ownedQty > 0 && (
                      <span className="text-[length:var(--fs-2xs)] font-bold text-[var(--gold-ink)] tabular-nums">
                        ×{ownedQty}
                      </span>
                    )}
                  </div>

                  <div className="py-2 flex items-center justify-center w-full">
                    <ShopItemArtwork
                      item={item}
                      bare
                      eager={idx < 12}
                      className="w-20 h-20 sm:w-24 sm:h-24"
                    />
                  </div>

                  <div className="w-full">
                    <h2 className="font-bold text-sm sm:text-base leading-snug line-clamp-1">
                      {item.name}
                    </h2>
                    <p className="text-xs text-[var(--muted)] mt-1 line-clamp-2">{item.desc}</p>
                  </div>
                </button>

                <div className="pt-2 flex items-center justify-between gap-2">
                  <div className="tabular-nums min-w-0">
                    <div className="text-sm font-extrabold text-[var(--gold-ink)] truncate">
                      {item.price.toLocaleString('en-US')}{' '}
                      {eligibility.currencyLabel}
                    </div>
                    {eligibility.reason ? (
                      <div className="text-[length:var(--fs-2xs)] text-[var(--bad)] font-semibold truncate">
                        {eligibility.reason}
                      </div>
                    ) : item.levelReq > 1 ? (
                      <div className="text-[length:var(--fs-2xs)] text-[var(--muted)]">Lv {item.levelReq}+</div>
                    ) : null}
                  </div>

                  <button
                    type="button"
                    onClick={() => handleBuy(item)}
                    disabled={isBuying || !eligibility.canBuy}
                    title={eligibility.reason}
                    className="btn-gold px-4 py-2 text-xs cursor-pointer whitespace-nowrap shrink-0"
                  >
                    {eligibility.levelLocked
                      ? `Lv ${item.levelReq}`
                      : eligibility.insufficientFunds
                        ? `Low ${eligibility.currencyLabel}`
                        : isBuying
                          ? '...'
                          : 'Buy'}
                  </button>
                </div>
              </div>
            );
          })}
        </div>
      )}

      {/* Item Detail Modal */}
      <dialog
        ref={dialogRef}
        className="gold-dialog gold-sheet-dialog"
        onClick={(e) => {
          if (e.target === dialogRef.current) openItemModal(null);
        }}
        onCancel={(e) => {
          e.preventDefault();
          openItemModal(null);
        }}
      >
        {selectedItem && (
          <div className="space-y-4">
            <div className="flex items-start justify-between gap-3">
              <div>
                <div className="text-xs font-bold uppercase tracking-wider text-[var(--gold-ink)]">
                  {selectedItem.rarity} · {selectedItem.type}
                  {selectedItem.slot ? ` · ${selectedItem.slot} slot` : ''}
                </div>
                <h3 className="text-xl font-extrabold mt-0.5">{selectedItem.name}</h3>
              </div>
              <button
                type="button"
                onClick={() => openItemModal(null)}
                aria-label="Close item details"
                className="w-8 h-8 rounded-full bg-white/5 hover:bg-white/10 flex items-center justify-center cursor-pointer shrink-0"
              >
                <GoldIcon name="close" className="w-4 h-4" />
              </button>
            </div>

            <div className="flex justify-center py-2">
              <ShopItemArtwork item={selectedItem} bare eager className="w-28 h-28" />
            </div>

            <p className="text-sm text-[var(--muted)] leading-relaxed">{selectedItem.desc}</p>

            {selectedItem.statBonuses &&
              Object.values(selectedItem.statBonuses).some((v) => Number(v) !== 0) && (
                <div className="grid grid-cols-3 sm:grid-cols-4 gap-2 tabular-nums">
                  {Object.entries(selectedItem.statBonuses)
                    .filter(([, v]) => Number(v) !== 0)
                    .map(([k, v]) => (
                      <div key={k} className="rounded-xl bg-white/[0.04] py-2 px-3 text-center">
                        <div className="text-[length:var(--fs-2xs)] uppercase text-[var(--muted)]">{k}</div>
                        <div className="text-sm font-extrabold text-[var(--gold-ink)]">
                          {Number(v) > 0 ? `+${v}` : v}
                        </div>
                      </div>
                    ))}
                </div>
              )}

            <div className="flex items-center justify-between text-xs text-[var(--muted)] pt-2 border-t border-white/[0.08] tabular-nums">
              <span>
                Price:{' '}
                <strong className="text-[var(--gold-ink)]">
                  {selectedItem.price.toLocaleString('en-US')}{' '}
                  {selectedItem.currency === 'gems' ? 'Gems' : 'Solars'}
                </strong>
              </span>
              {selectedItem.sellPrice != null && (
                <span>Sells for {selectedItem.sellPrice.toLocaleString('en-US')} Solars</span>
              )}
            </div>

            {(() => {
              const eligibility = checkShopPurchaseEligibility(selectedItem, state);
              const isBuying = buyingIds.has(selectedItem.id);
              return (
                <button
                  type="button"
                  disabled={isBuying || !eligibility.canBuy}
                  onClick={() => handleBuy(selectedItem)}
                  className="btn-gold w-full py-3 text-sm cursor-pointer"
                >
                  {!state.signedIn
                    ? 'Sign in to buy'
                    : eligibility.reason
                      ? eligibility.reason
                      : isBuying
                        ? 'Purchasing...'
                        : `Buy for ${selectedItem.price.toLocaleString('en-US')} ${eligibility.currencyLabel}`}
                </button>
              );
            })()}
          </div>
        )}
      </dialog>
      </FadeUp>
    </div>
  );
}
