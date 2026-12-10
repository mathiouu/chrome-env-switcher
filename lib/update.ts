import { browser } from 'wxt/browser';
import { storage } from 'wxt/utils/storage';

const REPO = 'mathiouu/chrome-env-switcher';
export const DOWNLOAD_URL = `https://github.com/${REPO}/releases/latest/download/env-switcher.zip`;
export const README_URL = `https://github.com/${REPO}#mise-à-jour`;
const CHECK_EVERY = 60 * 60 * 1000; // unauthenticated GitHub API: 60 req/h per IP

const parts = (v: string) => v.replace(/^v/, '').split('.').map((n) => parseInt(n, 10) || 0);

/** True if `latest` (x.y.z, optional leading v) is strictly newer than `current`. */
export function isNewer(latest: string, current: string): boolean {
  const a = parts(latest);
  const b = parts(current);
  for (let i = 0; i < Math.max(a.length, b.length); i++) {
    const d = (a[i] ?? 0) - (b[i] ?? 0);
    if (d) return d > 0;
  }
  return false;
}

/** Latest GitHub release version if newer than the installed one, else null. Never throws. */
export async function checkUpdate(): Promise<string | null> {
  // Defined here, not at module level, so update.test.ts can import isNewer outside a browser.
  const updateItem = storage.defineItem<{ checkedAt: number; latest: string | null }>('local:update', {
    fallback: { checkedAt: 0, latest: null },
  });
  let { checkedAt, latest } = await updateItem.getValue();
  if (Date.now() - checkedAt > CHECK_EVERY) {
    try {
      const res = await fetch(`https://api.github.com/repos/${REPO}/releases/latest`);
      latest = res.ok ? ((await res.json()) as { tag_name: string }).tag_name.replace(/^v/, '') : null;
      await updateItem.setValue({ checkedAt: Date.now(), latest });
    } catch {
      return null;
    }
  }
  return latest && isNewer(latest, browser.runtime.getManifest().version) ? latest : null;
}
