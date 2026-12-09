import { useState } from 'react';
import type { GuildBoardData, GuildDetail, GuildShopData, GuildShopItem } from '../data/botData';

export function useGuildDetailState() {
  const [guildDetail, setGuildDetail] = useState<GuildDetail | null>(null);
  const [guildBoard, setGuildBoard] = useState<GuildBoardData | null>(null);
  const [guildShop, setGuildShop] = useState<GuildShopData | null>(null);
  const [loadingDetail, setLoadingDetail] = useState(false);
  const [loadingBoard, setLoadingBoard] = useState(false);
  const [loadingShop, setLoadingShop] = useState(false);
  const [detailError, setDetailError] = useState<string | null>(null);
  const [boardError, setBoardError] = useState<string | null>(null);
  const [shopError, setShopError] = useState<string | null>(null);
  const [boardRetryTick, setBoardRetryTick] = useState(0);
  const [shopRetryTick, setShopRetryTick] = useState(0);
  const [selectedShopItem, setSelectedShopItem] = useState<GuildShopItem | null>(null);
  return { guildDetail, setGuildDetail, guildBoard, setGuildBoard, guildShop, setGuildShop, loadingDetail, setLoadingDetail, loadingBoard, setLoadingBoard, loadingShop, setLoadingShop, detailError, setDetailError, boardError, setBoardError, shopError, setShopError, boardRetryTick, setBoardRetryTick, shopRetryTick, setShopRetryTick, selectedShopItem, setSelectedShopItem };
}
