export function normalizeConfiguredApiBase(rawBase?: string | null): string {
  const trimmed = String(rawBase ?? '').trim();
  if (!trimmed) return '';
  try {
    const parsed = new URL(trimmed);
    if (parsed.protocol !== 'http:' && parsed.protocol !== 'https:') {
      return '';
    }
    return parsed.origin;
  } catch {
    return '';
  }
}

export function resolveAppApiUrl(
  path: string,
  configuredBase: string | null | undefined = getConfiguredApiBase()
): string {
  const cleanPath = String(path ?? '').trim();
  if (!cleanPath) return '';
  if (/^https?:\/\//i.test(cleanPath)) return cleanPath;
  const normalizedPath = cleanPath.startsWith('/') ? cleanPath : `/${cleanPath}`;
  const base = normalizeConfiguredApiBase(configuredBase);
  if (!base) return normalizedPath;
  return `${base}${normalizedPath}`;
}

export const DEFAULT_ALLOWED_ORIGINS = [
  'https://localhost',
  'http://localhost',
  'capacitor://localhost',
  'https://alien-gambit.onrender.com',
] as const;

export function normalizeAllowedOrigin(rawOrigin?: string | null): string {
  const trimmed = String(rawOrigin ?? '').trim();
  if (!trimmed || trimmed === '*') return '';
  try {
    const parsed = new URL(trimmed);
    if (
      parsed.protocol !== 'http:' &&
      parsed.protocol !== 'https:' &&
      parsed.protocol !== 'capacitor:'
    ) {
      return '';
    }
    if (!parsed.hostname) return '';
    return `${parsed.protocol}//${parsed.host}`;
  } catch {
    return '';
  }
}

export function buildAllowedOrigins(options?: {
  appUrl?: string | null;
  extraOriginsRaw?: string | null;
}): Set<string> {
  const set = new Set<string>(DEFAULT_ALLOWED_ORIGINS);
  const appOrigin = normalizeAllowedOrigin(options?.appUrl);
  if (appOrigin) set.add(appOrigin);
  const rawList = String(options?.extraOriginsRaw ?? '');
  for (const part of rawList.split(',')) {
    const normalized = normalizeAllowedOrigin(part);
    if (normalized) set.add(normalized);
  }
  return set;
}

export function getConfiguredApiBase(): string {
  try {
    const env = (import.meta as unknown as { env?: Record<string, string | undefined> }).env;
    return normalizeConfiguredApiBase(env?.VITE_API_BASE_URL);
  } catch {
    return '';
  }
}
