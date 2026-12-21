import { describe, expect, it } from 'vitest';
import { messages } from './i18n';
import { exportConfig, matchesQuery, matchingEnvs, parseConfig, sameData } from './config';
import type { Config } from './types';

const t = messages('fr');

const config: Config = {
  platforms: [{ id: 'p', name: 'Portal', icon: '🚀', envs: [{ id: 'd', name: 'DEV', url: 'https://dev.x.com', color: '#22c55e' }] }],
  settings: { openMode: 'ask', language: 'en', keepPath: true, keepQuery: false, keepHash: true },
};
const noIds = (c: Config) => JSON.parse(JSON.stringify(c, (k, v) => (k === 'id' ? undefined : v)));

describe('import / export', () => {
  it('round-trips', () => {
    expect(noIds(parseConfig(exportConfig(config), t))).toEqual(noIds(config));
  });
  it('fills missing settings and colors with defaults', () => {
    const c = parseConfig('{"platforms":[{"name":"A","envs":[{"name":"DEV","url":"https://a.com"}]}]}', t);
    expect(c.settings.openMode).toBe('same');
    expect(c.platforms[0]!.envs[0]!.color).toBe('#71717a');
  });
  it('rejects garbage and invalid platforms', () => {
    expect(() => parseConfig('nope', t)).toThrow('JSON');
    expect(() => parseConfig('{"foo":1}', t)).toThrow('platforms');
    expect(() => parseConfig('{"platforms":[{"name":"A","envs":[{"name":"X","url":"javascript:alert(1)"}]}]}', t)).toThrow('URL invalide');
  });
});

it('sameData ignores key order, not content', () => {
  expect(sameData([{ a: 1, b: { c: 2, d: 3 } }], [{ b: { d: 3, c: 2 }, a: 1 }])).toBe(true);
  expect(sameData([{ a: 1 }], [{ a: 2 }])).toBe(false);
});

describe('matchesQuery', () => {
  const p = { ...config.platforms[0]!, name: 'Défi Portal' };
  it('matches name, env name and url, ignoring case and accents', () => {
    for (const q of ['', ' defi ', 'PORT', 'dev', 'x.com']) expect(matchesQuery(p, q)).toBe(true);
    expect(matchesQuery(p, 'prod')).toBe(false);
  });
  it('narrows envs with several words', () => {
    const q = { ...p, envs: [...p.envs, { id: 'x', name: 'PROD', url: 'https://x.com', color: '#ef4444' }] };
    expect(matchingEnvs(q, 'portal').map((e) => e.name)).toEqual(['DEV', 'PROD']);
    expect(matchingEnvs(q, 'port pro').map((e) => e.name)).toEqual(['PROD']);
    expect(matchesQuery(q, 'portal staging')).toBe(false);
  });
});
