import { describe, expect, it } from 'vitest';
import { messages } from './i18n';
import type { Platform, Settings } from './types';
import { buildTargetUrl, detect, validatePlatforms } from './url';

const t = messages('fr');

const env = (id: string, url: string) => ({ id, name: id, url, color: '#000000' });
const portal: Platform = { id: 'p', name: 'Portal', envs: [env('dev', 'https://dev.customer.com'), env('stg', 'https://staging.customer.com'), env('prod', 'https://customer.com')] };
const admin: Platform = { id: 'a', name: 'Admin', envs: [env('adev', 'https://dev.customer.com/admin'), env('aprod', 'https://admin.customer.com/bo/')] };
const all: Settings = { openMode: 'same', keepPath: true, keepQuery: true, keepHash: true };

describe('detect', () => {
  it('finds platform and env', () => {
    expect(detect([portal, admin], 'https://staging.customer.com/users/123')?.env.id).toBe('stg');
  });
  it('prefers the longest base path, on segment boundaries', () => {
    expect(detect([portal, admin], 'https://dev.customer.com/admin/x')?.env.id).toBe('adev');
    expect(detect([portal, admin], 'https://dev.customer.com/administration')?.env.id).toBe('dev');
  });
  it('ignores unknown hosts and non-http urls', () => {
    expect(detect([portal], 'https://other.com/')).toBeNull();
    expect(detect([portal], 'chrome://newtab/')).toBeNull();
  });
});

describe('buildTargetUrl', () => {
  const url = 'https://staging.customer.com/users/123?tab=settings#profile';
  it('swaps only the base url', () => {
    expect(buildTargetUrl(portal.envs[0]!, all, { env: portal.envs[1]!, url })).toBe('https://dev.customer.com/users/123?tab=settings#profile');
  });
  it('handles different base paths', () => {
    expect(buildTargetUrl(admin.envs[1]!, all, { env: admin.envs[0]!, url: 'https://dev.customer.com/admin/u/1?q=1' })).toBe('https://admin.customer.com/bo/u/1?q=1');
  });
  it('respects each keep flag', () => {
    const s = { ...all, keepQuery: false, keepHash: false };
    expect(buildTargetUrl(portal.envs[0]!, s, { env: portal.envs[1]!, url })).toBe('https://dev.customer.com/users/123');
    expect(buildTargetUrl(portal.envs[0]!, { ...all, keepPath: false }, { env: portal.envs[1]!, url })).toBe('https://dev.customer.com/?tab=settings#profile');
  });
  it('opens the configured url without a source', () => {
    expect(buildTargetUrl(admin.envs[1]!, all)).toBe('https://admin.customer.com/bo/');
  });
});

describe('validatePlatforms', () => {
  it('rejects bad protocols, empty names and duplicate bases', () => {
    const bad: Platform = { id: 'b', name: '', envs: [env('x', 'ftp://a.com'), env('y', 'https://customer.com/')] };
    const errors = validatePlatforms([portal, bad], t);
    expect(errors).toHaveLength(3);
    expect(validatePlatforms([portal, admin], t)).toEqual([]);
  });
});
