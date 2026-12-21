import { browser } from 'wxt/browser';
import { storage } from 'wxt/utils/storage';
import { unzip } from './unzip';

const REPO = 'mathiouu/chrome-env-switcher';
// Redirects to release-assets.githubusercontent.com: both hosts are in host_permissions (no CORS there).
const DOWNLOAD_URL = `https://github.com/${REPO}/releases/latest/download/env-switcher.zip`;
export const README_URL = `https://github.com/${REPO}#mise-à-jour`;
const CHECK_EVERY = 60 * 60 * 1000; // unauthenticated GitHub API: 60 req/h per IP

// File System Access permission methods, not yet in TypeScript's DOM lib.
type Mode = { mode: 'readwrite' };
declare global {
  interface FileSystemHandle {
    queryPermission(d: Mode): Promise<PermissionState>;
    requestPermission(d: Mode): Promise<PermissionState>;
  }
  function showDirectoryPicker(o: Mode & { id?: string }): Promise<FileSystemDirectoryHandle>;
}

/** Errors thrown by the update flow; the UI translates them (t.updateErrors). */
export type UpdateError = 'wrongFolder' | 'permission' | 'download';
const fail = (code: UpdateError) => new Error(code);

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

/** Local builds (see wxt.config.ts) are updated with git + pnpm build, never from GitHub releases. */
export const isDevBuild = () => browser.runtime.getManifest().name.endsWith('(DEV)');

/** Latest GitHub release version if newer than the installed one, else null. Never throws. */
export async function checkUpdate(): Promise<string | null> {
  if (isDevBuild()) return null;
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

// The extension folder handle lives in IndexedDB: chrome.storage can't hold it (not JSON).
function idb<T>(mode: IDBTransactionMode, op: (s: IDBObjectStore) => IDBRequest): Promise<T> {
  return new Promise((resolve, reject) => {
    const open = indexedDB.open('envswitcher', 1);
    open.onupgradeneeded = () => open.result.createObjectStore('kv');
    open.onerror = () => reject(open.error);
    open.onsuccess = () => {
      const req = op(open.result.transaction('kv', mode).objectStore('kv'));
      req.onsuccess = () => resolve(req.result);
      req.onerror = () => reject(req.error);
    };
  });
}

/** The extension folder chosen in the options page, if any. */
export const getFolder = () => idb<FileSystemDirectoryHandle | undefined>('readonly', (s) => s.get('folder'));

/** Asks for the folder the extension was loaded from (needs a click), checks it, remembers it. */
export async function pickFolder(): Promise<FileSystemDirectoryHandle> {
  const dir = await showDirectoryPicker({ mode: 'readwrite', id: 'envswitcher' });
  await checkFolder(dir);
  await idb('readwrite', (s) => s.put(dir, 'folder'));
  return dir;
}

/** The folder must hold this very extension: same name and version in its manifest.json. */
async function checkFolder(dir: FileSystemDirectoryHandle) {
  const { name, version } = browser.runtime.getManifest();
  try {
    const m = JSON.parse(await (await (await dir.getFileHandle('manifest.json')).getFile()).text());
    if (m.name === name && m.version === version) return;
  } catch {}
  throw fail('wrongFolder');
}

/** Write access to the folder without prompting; false means a click is needed (installUpdate from a tab). */
export const canWrite = async (dir: FileSystemDirectoryHandle) => (await dir.queryPermission({ mode: 'readwrite' })) === 'granted';

/**
 * Downloads the latest release, writes it over the extension folder, then reloads the extension.
 * May prompt for write access, so call it from a click. Throws an UpdateError code or a network error.
 */
export async function installUpdate(dir: FileSystemDirectoryHandle): Promise<void> {
  if ((await dir.requestPermission({ mode: 'readwrite' })) !== 'granted') throw fail('permission');
  await checkFolder(dir);

  const res = await fetch(DOWNLOAD_URL);
  if (!res.ok) throw fail('download');
  const files = await unzip(new Uint8Array(await res.arrayBuffer()));
  const manifest = files.get('manifest.json');
  if (!manifest) throw fail('download');
  const current = browser.runtime.getManifest();
  const next = JSON.parse(new TextDecoder().decode(manifest));
  if (next.name !== current.name || !isNewer(next.version, current.version)) throw fail('download');

  // Everything is downloaded and unzipped before the first write; manifest.json goes last.
  // ponytail: files the new version no longer uses stay in the folder (harmless, a few kB); delete them if it ever matters.
  files.delete('manifest.json');
  for (const [path, data] of [...files, ['manifest.json', manifest] as const]) await writeFile(dir, path, data);
  browser.runtime.reload();
}

async function writeFile(root: FileSystemDirectoryHandle, path: string, data: Uint8Array) {
  const segments = path.split('/');
  const name = segments.pop()!;
  let dir = root;
  for (const s of segments) dir = await dir.getDirectoryHandle(s, { create: true });
  const out = await (await dir.getFileHandle(name, { create: true })).createWritable();
  await out.write(data as BufferSource);
  await out.close();
}
