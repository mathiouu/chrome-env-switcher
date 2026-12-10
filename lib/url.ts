import type { Environment, Platform, Settings } from './types';

/** Parses a configured base URL; only http(s) is accepted. */
export function parseBaseUrl(raw: string): URL | null {
  try {
    const u = new URL(raw.trim());
    return u.protocol === 'http:' || u.protocol === 'https:' ? u : null;
  } catch {
    return null;
  }
}

/** Base path without trailing slash ('' for root). */
const basePath = (u: URL) => u.pathname.replace(/\/+$/, '');

/** Identity of an env for matching: origin (scheme+host+port) + base path. */
export const baseKey = (u: URL) => u.origin + basePath(u);

/** Length of the matched base path, or -1 if `cur` is not under `base` (segment-aware). */
function matchLength(base: URL, cur: URL): number {
  if (base.origin !== cur.origin) return -1;
  const bp = basePath(base);
  if (bp === '' || cur.pathname === bp || cur.pathname.startsWith(bp + '/')) return bp.length;
  return -1;
}

export interface Detection {
  platform: Platform;
  env: Environment;
}

/** Finds the env whose base URL contains `url`; the most specific (longest base path) wins. */
export function detect(platforms: Platform[], url: string): Detection | null {
  const cur = parseBaseUrl(url);
  if (!cur) return null;
  let best: Detection | null = null;
  let bestLen = -1;
  for (const platform of platforms) {
    for (const env of platform.envs) {
      const base = parseBaseUrl(env.url);
      const len = base ? matchLength(base, cur) : -1;
      if (len > bestLen) {
        best = { platform, env };
        bestLen = len;
      }
    }
  }
  return best;
}

/**
 * Builds the URL to open for `target`. With a `source` (the env + URL we are currently on),
 * only the source base URL is swapped, and path/query/hash are carried over per settings.
 */
export function buildTargetUrl(
  target: Environment,
  settings: Settings,
  source?: { env: Environment; url: string },
): string {
  const t = new URL(target.url);
  if (!source) return t.href;
  const src = new URL(source.env.url);
  const cur = new URL(source.url);
  if (settings.keepPath) {
    const rest = cur.pathname.slice(basePath(src).length);
    if (rest) t.pathname = basePath(t) + rest;
  }
  if (settings.keepQuery && cur.search) t.search = cur.search;
  if (settings.keepHash && cur.hash) t.hash = cur.hash;
  return t.href;
}

/** Returns human-readable errors; empty when the platforms can be saved. */
export function validatePlatforms(platforms: Platform[]): string[] {
  const errors: string[] = [];
  const seen = new Map<string, string>();
  platforms.forEach((p, i) => {
    const pName = p.name.trim() || `Plateforme n°${i + 1}`;
    if (!p.name.trim()) errors.push(`${pName} : nom requis.`);
    p.envs.forEach((e, j) => {
      const label = `${pName} / ${e.name.trim() || `env n°${j + 1}`}`;
      if (!e.name.trim()) errors.push(`${label} : nom requis.`);
      const u = parseBaseUrl(e.url);
      if (!u) {
        errors.push(`${label} : URL invalide (http ou https uniquement).`);
        return;
      }
      const key = baseKey(u);
      const other = seen.get(key);
      if (other) errors.push(`${label} et ${other} ont la même URL de base.`);
      else seen.set(key, label);
    });
  });
  return errors;
}
