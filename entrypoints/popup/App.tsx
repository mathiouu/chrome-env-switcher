import { useEffect, useState, type MouseEvent, type ReactNode } from 'react';
import { browser } from 'wxt/browser';
import logo from '@/assets/logo.svg';
import { EnvButton } from '@/lib/EnvButton';
import { matchesQuery, sortByName } from '@/lib/config';
import { messages, updateErrorText } from '@/lib/i18n';
import { addRecent, getRecent, useConfig } from '@/lib/storage';
import type { Environment, Platform } from '@/lib/types';
import { buildTargetUrl, detect } from '@/lib/url';
import { canWrite, checkUpdate, getFolder, installUpdate, README_URL } from '@/lib/update';


export default function App() {
  const [config] = useConfig();
  const [tab, setTab] = useState<{ id?: number; url?: string }>({});
  const [pending, setPending] = useState<string | null>(null);
  const [query, setQuery] = useState('');
  const [recentIds, setRecentIds] = useState<string[]>([]);
  const [update, setUpdate] = useState<string | null>(null);
  const [updating, setUpdating] = useState(false);
  const [updateError, setUpdateError] = useState<string | null>(null);

  useEffect(() => {
    checkUpdate().then(setUpdate);
    getRecent().then(setRecentIds);
    browser.tabs.query({ active: true, currentWindow: true }).then(([t]) => setTab({ id: t?.id, url: t?.url }));
  }, []);

  if (!config) return null;
  const t = messages(config.settings.language);
  document.documentElement.lang = t.lang;
  const current = tab.url ? detect(config.platforms, tab.url) : null;
  // The current platform is already shown above: don't repeat it in the list.
  const others = config.platforms.filter((p) => p.id !== current?.platform.id);
  // Searching: every match, by name. Otherwise: recently used first, then the rest by name.
  const recent = query ? [] : recentIds.flatMap((id) => others.filter((p) => p.id === id));
  const rest = sortByName(others.filter((p) => !recent.includes(p) && matchesQuery(p, query)));

  async function runUpdate() {
    const dir = await getFolder();
    // First time, or write access expired: picking/granting needs a click in a tab, done in the options page.
    if (!dir || !(await canWrite(dir))) return browser.runtime.openOptionsPage();
    setUpdating(true);
    setUpdateError(null);
    try {
      await installUpdate(dir); // reloads the extension, which closes the popup
    } catch (e) {
      setUpdateError(updateErrorText(t, e));
      setUpdating(false);
    }
  }

  async function open(url: string, mode: 'same' | 'new') {
    if (mode === 'same' && tab.id != null) await browser.tabs.update(tab.id, { url });
    else await browser.tabs.create({ url });
    window.close();
  }

  async function select(platform: Platform, env: Environment, e: MouseEvent) {
    if (current?.env.id === env.id) return;
    await addRecent(platform.id); // before open(), which closes the popup
    const source = current?.platform.id === platform.id ? { env: current.env, url: tab.url! } : undefined;
    const url = buildTargetUrl(env, config!.settings, source);
    // Ctrl/Cmd-click always opens a new tab, like a regular link.
    const mode = e.ctrlKey || e.metaKey ? 'new' : config!.settings.openMode;
    if (mode === 'ask') setPending(url);
    else open(url, mode);
  }

  // One line per platform: the name stands out on the left, small env chips on the right.
  const row = (p: Platform) => (
    <li key={p.id} className="flex items-center gap-2 rounded-md px-1 py-1 hover:bg-zinc-900">
      <span className="min-w-0 flex-1 truncate font-semibold text-zinc-100" title={p.name}>{p.icon} {p.name}</span>
      <div className="flex max-w-[65%] flex-wrap justify-end gap-1">
        {p.envs.map((env) => (
          <EnvButton key={env.id} small env={env} onClick={(e) => select(p, env, e)} />
        ))}
      </div>
    </li>
  );

  return (
    <div className="w-96 bg-zinc-950 p-3 text-sm text-zinc-100">
      <header className="mb-3 flex items-center justify-between">
        <h1 className="flex items-center gap-2 font-bold tracking-tight">
          <img src={logo} alt="" className="size-5" />
          {browser.runtime.getManifest().name}
        </h1>
        <button
          onClick={() => browser.runtime.openOptionsPage()}
          className="rounded px-2 py-1 text-xs text-zinc-400 hover:bg-zinc-800 hover:text-zinc-100"
        >
          {t.settings}
        </button>
      </header>

      {update && (
        <section className="mb-3 rounded-lg border border-orange-500/50 bg-orange-500/10 px-3 py-2 text-xs">
          <div className="flex items-center gap-2">
            <span className="flex size-5 shrink-0 items-center justify-center rounded-full bg-orange-500 font-bold text-white">↓</span>
            <span className="flex-1">
              <span className="block font-semibold text-orange-300">{t.updateAvailable}</span>
              <span className="text-zinc-400">
                v{browser.runtime.getManifest().version} → <span className="font-semibold text-zinc-100">v{update}</span>
              </span>
            </span>
            <button onClick={runUpdate} disabled={updating} className="rounded-md bg-orange-600 px-3 py-1.5 font-medium hover:bg-orange-500 disabled:opacity-60">
              {updating ? t.updating : t.update}
            </button>
          </div>
          {updateError && (
            <p className="mt-2 text-red-300">
              {updateError} <a href={README_URL} target="_blank" className="text-sky-400 hover:underline">{t.howTo}</a>
            </p>
          )}
        </section>
      )}

      {current && (
        <section
          className="mb-3 rounded-lg border-l-4 bg-zinc-900 p-3"
          style={{ borderColor: current.env.color }}
        >
          <p className="mb-2 text-xs text-zinc-400">
            {t.youAreOn} <span className="font-semibold text-zinc-100">{current.platform.icon} {current.platform.name}</span>
            {' · '}
            <span className="font-semibold" style={{ color: current.env.color }}>{current.env.name}</span>
          </p>
          <div className="flex flex-wrap gap-1.5">
            {current.platform.envs.map((env) => (
              <EnvButton key={env.id} env={env} active={env.id === current.env.id} onClick={(e) => select(current.platform, env, e)} />
            ))}
          </div>
        </section>
      )}

      {config.platforms.length === 0 ? (
        <p className="py-6 text-center text-zinc-400">
          {t.noPlatformConfigured}
          <br />
          <button onClick={() => browser.runtime.openOptionsPage()} className="mt-2 text-sky-400 hover:underline">
            {t.addPlatform}
          </button>
        </p>
      ) : others.length > 0 && (
        <section>
          <input
            type="search"
            autoFocus
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder={t.searchPlaceholder}
            className="mb-2 w-full rounded-md border border-zinc-700 bg-zinc-900 px-2 py-1.5 outline-none focus:border-sky-500"
          />
          <div className="max-h-[26rem] space-y-3 overflow-y-auto">
            {recent.length > 0 && <PlatformList title={t.recent} platforms={recent} row={row} />}
            {rest.length > 0 && <PlatformList title={recent.length || current ? t.otherPlatforms : t.allPlatforms} platforms={rest} row={row} />}
            {query && rest.length === 0 && <p className="py-4 text-center text-zinc-400">{t.noMatch(query)}</p>}
          </div>
        </section>
      )}

      {pending && (
        <div className="fixed inset-0 flex items-end bg-black/60 p-3">
          <div className="w-full rounded-lg bg-zinc-900 p-3">
            <p className="mb-2 truncate text-xs text-zinc-400" title={pending}>{pending}</p>
            <div className="flex gap-2">
              <button onClick={() => open(pending, 'same')} className="flex-1 rounded-md bg-sky-600 py-1.5 font-medium hover:bg-sky-500">{t.sameTab}</button>
              <button onClick={() => open(pending, 'new')} className="flex-1 rounded-md bg-zinc-700 py-1.5 font-medium hover:bg-zinc-600">{t.newTab}</button>
              <button onClick={() => setPending(null)} className="rounded-md px-2 text-zinc-400 hover:text-zinc-100" aria-label={t.cancel}>✕</button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}

function PlatformList({ title, platforms, row }: { title: string; platforms: Platform[]; row: (p: Platform) => ReactNode }) {
  return (
    <div>
      <h2 className="mb-1 text-[11px] font-semibold uppercase tracking-wider text-zinc-500">{title}</h2>
      <ul>{platforms.map(row)}</ul>
    </div>
  );
}
