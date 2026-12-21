import type { Messages } from './i18n';
import type { Config, Environment, Language, OpenMode, Platform } from './types';
import { validatePlatforms } from './url';

export const DEFAULT_CONFIG: Config = {
  platforms: [],
  settings: { openMode: 'same', keepPath: true, keepQuery: true, keepHash: true, language: 'auto' },
};

/** Deep equality that ignores key order (chrome.storage returns objects with sorted keys). */
export const sameData = (a: unknown, b: unknown) => canonical(a) === canonical(b);
const canonical = (v: unknown) =>
  JSON.stringify(v, (_, x) => (x && typeof x === 'object' && !Array.isArray(x) ? Object.fromEntries(Object.entries(x).sort(([k1], [k2]) => (k1 < k2 ? -1 : 1))) : x));

/** Platforms sorted by name (case and accent insensitive), as a new array. */
export const sortByName = (platforms: Platform[]) =>
  [...platforms].sort((a, b) => a.name.localeCompare(b.name, undefined, { sensitivity: 'base' }));

/** Lowercase, accent-free, for search. */
const norm = (s: string) => s.normalize('NFD').replace(/\p{Diacritic}/gu, '').toLowerCase();

const words = (query: string) => norm(query).split(/\s+/).filter(Boolean);

/**
 * Envs of the platform matching every word of the query, each found in the platform name, the env name or the env URL
 * (case and accent insensitive): "air prod" → Airflow's PROD. Empty query: every env.
 */
export const matchingEnvs = (p: Platform, query: string): Environment[] => p.envs.filter((e) => matchesText(`${p.name} ${e.name} ${e.url}`, query));

/** True if every word of the query is in the text (case and accent insensitive). */
export function matchesText(text: string, query: string): boolean {
  const t = norm(text);
  return words(query).every((w) => t.includes(w));
}

/** True if the query matches one of the platform's envs (see matchingEnvs) or its name alone. */
export const matchesQuery = (p: Platform, query: string) =>
  matchingEnvs(p, query).length > 0 || words(query).every((w) => norm(p.name).includes(w));

/** Bumped if the export format ever changes, so old files can be migrated on import. */
const FORMAT_VERSION = 1;

export const exportConfig = (config: Config) => JSON.stringify({ app: 'EnvSwitcher', version: FORMAT_VERSION, ...config }, null, 2);

/** Parses an imported file (untrusted): keeps only known fields, fresh ids, throws a readable error if invalid. */
export function parseConfig(text: string, t: Messages): Config {
  let data: any;
  try {
    data = JSON.parse(text);
  } catch {
    throw new Error(t.invalidJson);
  }
  if (!Array.isArray(data?.platforms)) throw new Error(t.missingPlatforms);

  const str = (v: unknown) => (typeof v === 'string' ? v : '');
  const bool = (v: unknown, fallback: boolean) => (typeof v === 'boolean' ? v : fallback);
  const platforms: Platform[] = data.platforms.map((p: any) => ({
    id: crypto.randomUUID(),
    name: str(p?.name),
    ...(str(p?.icon) && { icon: str(p.icon) }),
    envs: (Array.isArray(p?.envs) ? p.envs : []).map((e: any): Environment => ({
      id: crypto.randomUUID(),
      name: str(e?.name),
      url: str(e?.url),
      color: /^#[0-9a-f]{6}$/i.test(str(e?.color)) ? e.color : '#71717a',
    })),
  }));
  const errors = validatePlatforms(platforms, t);
  if (errors.length) throw new Error(errors.join('\n'));

  const s = data.settings ?? {};
  const d = DEFAULT_CONFIG.settings;
  const modes: OpenMode[] = ['same', 'new', 'ask'];
  const languages: Language[] = ['auto', 'fr', 'en'];
  return {
    platforms,
    settings: {
      openMode: modes.includes(s.openMode) ? s.openMode : d.openMode,
      keepPath: bool(s.keepPath, d.keepPath),
      keepQuery: bool(s.keepQuery, d.keepQuery),
      keepHash: bool(s.keepHash, d.keepHash),
      language: languages.includes(s.language) ? s.language : d.language,
    },
  };
}
