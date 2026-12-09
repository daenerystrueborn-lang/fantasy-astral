import { useState } from 'react';

export function useChatConnectionState() {
  const [connectingAnon, setConnectingAnon] = useState(false);
  const [connectingGoogle, setConnectingGoogle] = useState(false);
  const [anonError, setAnonError] = useState<string | null>(null);
  const [unauthorizedHost, setUnauthorizedHost] = useState<string | null>(null);
  return { connectingAnon, setConnectingAnon, connectingGoogle, setConnectingGoogle, anonError, setAnonError, unauthorizedHost, setUnauthorizedHost };
}
