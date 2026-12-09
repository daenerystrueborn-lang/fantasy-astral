import { loadWorldSnapshot } from '../engine/worldSnapshot';
import { useState } from 'react';
import { type BotMetaInfo, type CharacterEntry, type GemPackage, type GuildSummary, type LeaderboardEntry, type PokemonRegion, type PokemonStarter, type PremiumPlan, type SeasonEntry, type ShopEntry } from '../data/botData';

// Last known world data, read once at startup so the first paint already has content.
const bootWorldSnapshot = loadWorldSnapshot();

export function useWorldState() {
  const [loadingWorld, setLoadingWorld] = useState(!bootWorldSnapshot);
  const [initialWorldDone, setInitialWorldDone] = useState(Boolean(bootWorldSnapshot));
  const [meta, setMeta] = useState<BotMetaInfo | undefined>(bootWorldSnapshot?.meta as BotMetaInfo | undefined);
  const [season, setSeason] = useState<SeasonEntry | undefined>(bootWorldSnapshot?.season as SeasonEntry | undefined);
  const [seasonRoster, setSeasonRoster] = useState<CharacterEntry[]>((bootWorldSnapshot?.seasonRoster as CharacterEntry[] | undefined) ?? []);
  const [characters, setCharacters] = useState<CharacterEntry[]>((bootWorldSnapshot?.characters as CharacterEntry[] | undefined) ?? []);
  const [shopItems, setShopItems] = useState<ShopEntry[]>((bootWorldSnapshot?.shopItems as ShopEntry[] | undefined) ?? []);
  const [leaderboard, setLeaderboard] = useState<LeaderboardEntry[]>((bootWorldSnapshot?.leaderboard as LeaderboardEntry[] | undefined) ?? []);
  const [premiumPlans, setPremiumPlans] = useState<PremiumPlan[]>((bootWorldSnapshot?.premiumPlans as PremiumPlan[] | undefined) ?? []);
  const [gemPackages, setGemPackages] = useState<GemPackage[]>((bootWorldSnapshot?.gemPackages as GemPackage[] | undefined) ?? []);
  const [pokemonRegions, setPokemonRegions] = useState<PokemonRegion[]>((bootWorldSnapshot?.pokemonRegions as PokemonRegion[] | undefined) ?? []);
  const [pokemonStarters, setPokemonStarters] = useState<PokemonStarter[]>((bootWorldSnapshot?.pokemonStarters as PokemonStarter[] | undefined) ?? []);
  const [guilds, setGuilds] = useState<GuildSummary[]>((bootWorldSnapshot?.guilds as GuildSummary[] | undefined) ?? []);
  return { loadingWorld, setLoadingWorld, initialWorldDone, setInitialWorldDone, meta, setMeta, season, setSeason, seasonRoster, setSeasonRoster, characters, setCharacters, shopItems, setShopItems, leaderboard, setLeaderboard, premiumPlans, setPremiumPlans, gemPackages, setGemPackages, pokemonRegions, setPokemonRegions, pokemonStarters, setPokemonStarters, guilds, setGuilds };
}
