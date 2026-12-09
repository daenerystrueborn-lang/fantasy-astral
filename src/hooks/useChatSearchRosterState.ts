import { useState } from 'react';
import type { LeaderboardEntry } from '../data/botData';

export function useChatSearchRosterState() {
  const [dmSearchQuery, setDmSearchQuery] = useState('');
  const [dmSearchResults, setDmSearchResults] = useState<LeaderboardEntry[]>([]);
  const [searchingPlayers, setSearchingPlayers] = useState(false);
  const [messageSearchOpen, setMessageSearchOpen] = useState(false);
  const [messageSearchQuery, setMessageSearchQuery] = useState('');
  const [rosterOpenDesktop, setRosterOpenDesktop] = useState(true);
  const [rosterOpenMobile, setRosterOpenMobile] = useState(false);
  return { dmSearchQuery, setDmSearchQuery, dmSearchResults, setDmSearchResults, searchingPlayers, setSearchingPlayers, messageSearchOpen, setMessageSearchOpen, messageSearchQuery, setMessageSearchQuery, rosterOpenDesktop, setRosterOpenDesktop, rosterOpenMobile, setRosterOpenMobile };
}
