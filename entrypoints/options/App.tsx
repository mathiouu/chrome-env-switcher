import { useEffect, useState, type ChangeEvent } from 'react';
import { browser } from 'wxt/browser';
import { exportConfig, matchesQuery, parseConfig, sameData, sortByName } from '@/lib/config';
import { messages, updateErrorText, type Messages } from '@/lib/i18n';
import { useConfig } from '@/lib/storage';
import type { Environment, Language, OpenMode, Platform, Settings } from '@/lib/types';
import { checkUpdate, getFolder, installUpdate, isDevBuild, pickFolder } from '@/lib/update';
import { parseBaseUrl, validatePlatforms } from '@/lib/url';
import { AwsSection } from './AwsSection';

const PALETTE = ['#22c55e', '#f59e0b', '#ef4444', '#3b82f6', '#a855f7', '#14b8a6'];
const DEFAULT_ENVS = ['DEV', 'STAGING', 'PROD'];
type Tab = 'platforms' | 'aws';
const LANGUAGES: [Language, string, string][] = [['fr', '🇫🇷', 'Français'], ['en', '🇬🇧', 'English']];

const newEnv = (i: number, name = ''): Environment => ({ id: crypto.randomUUID(), name, url: '', color: PALETTE[i % PALETTE.length]! });
const input = 'rounded-md border border-zinc-700 bg-zinc-900 px-2 py-1.5 text-sm outline-none focus:border-sky-500';

export default function App() {
  const [config, save] = useConfig();
  const [draft, setDraft] = useState<Platform[] | null>(null);
  const [query, setQuery] = useState('');
  const [open, setOpen] = useState<Set<string>>(new Set());
  // Current tab, kept in the URL hash so a reload (or a link to options.html#aws) opens it.
  const [tab, setTab] = useState<Tab>(location.hash === '#aws' ? 'aws' : 'platforms');

  useEffect(() => {
    if (config && !draft) setDraft(sortByName(config.platforms));
  }, [config, draft]);

  if (!config || !draft) return null;

  const t = messages(config.settings.language);
  document.documentElement.lang = t.lang;
  document.title = `EnvSwitcher – ${t.settingsTitle}`;
  const errors = validatePlatforms(draft, t);
  // Sorted once on load/cancel/import/save, not while typing, so a platform doesn't jump away mid-rename.
  const dirty = !sameData(draft, sortByName(config.platforms));
  const setSetting = <K extends keyof Settings>(k: K, v: Settings[K]) => save({ ...config, settings: { ...config.settings, [k]: v } });
  const setPlatform = (id: string, patch: Partial<Platform>) => setDraft(draft.map((p) => (p.id === id ? { ...p, ...patch } : p)));
  const setEnv = (p: Platform, id: string, patch: Partial<Environment>) =>
    setPlatform(p.id, { envs: p.envs.map((e) => (e.id === id ? { ...e, ...patch } : e)) });
  const toggle = (id: string) => setOpen((o) => new Set(o.has(id) ? [...o].filter((x) => x !== id) : [...o, id]));
  const visible = draft.filter((p) => matchesQuery(p, query));
  const addPlatform = () => {
    const p: Platform = { id: crypto.randomUUID(), name: '', envs: DEFAULT_ENVS.map((n, i) => newEnv(i, n)) };
    setDraft([p, ...draft]); // on top, no scrolling down a long list; sorted on save
    setOpen((o) => new Set([...o, p.id]));
    setQuery('');
  };

  function download() {
    const a = document.createElement('a');
    a.href = URL.createObjectURL(new Blob([exportConfig(config!)], { type: 'application/json' }));
    a.download = `envswitcher-${new Date().toISOString().slice(0, 10)}.json`;
    a.click();
    URL.revokeObjectURL(a.href);
  }

  async function upload(e: ChangeEvent<HTMLInputElement>) {
    const file = e.target.files?.[0];
    e.target.value = ''; // allow re-importing the same file
    if (!file) return;
    try {
      const imported = parseConfig(await file.text(), t);
      if (!confirm(t.importConfirm(imported.platforms.length, config!.platforms.length))) return;
      await save(imported);
      setDraft(sortByName(imported.platforms));
    } catch (err) {
      alert(`${t.importFailed}\n${(err as Error).message}`);
    }
  }

  const btn = 'cursor-pointer rounded-md bg-zinc-800 px-3 py-1.5 text-sm hover:bg-zinc-700';

  return (
    <div className="min-h-screen bg-zinc-950 text-zinc-100">
      <div className="mx-auto max-w-3xl space-y-8 p-8">
        <header className="flex items-center justify-between gap-4">
          <h1 className="text-2xl font-bold tracking-tight">EnvSwitcher · {t.settingsTitle}</h1>
          <div className="flex gap-2">
            {/* Until a flag is clicked, the language follows the browser ('auto'); the resolved one is highlighted. */}
            <div role="group" aria-label={t.language} className="flex rounded-md bg-zinc-800 p-0.5">
              {LANGUAGES.map(([lang, flag, name]) => (
                <button
                  key={lang}
                  onClick={() => setSetting('language', lang)}
                  aria-pressed={t.lang === lang}
                  title={name}
                  className={`rounded px-2 text-lg ${t.lang === lang ? 'bg-zinc-600' : 'opacity-50 hover:opacity-100'}`}
                >
                  {flag}
                </button>
              ))}
            </div>
            <label className={btn} title={t.importTitle}>
              {t.import}
              <input type="file" accept="application/json,.json" onChange={upload} hidden />
            </label>
            <button onClick={download} className={btn} title={t.exportTitle}>
              {t.export}
            </button>
          </div>
        </header>

        {!isDevBuild() && <UpdateSection t={t} />}

        <nav className="flex gap-1 border-b border-zinc-800">
          {([['platforms', t.platforms], ['aws', t.awsTitle]] as [Tab, string][]).map(([k, label]) => (
            <button
              key={k}
              onClick={() => {
                setTab(k);
                history.replaceState(null, '', k === 'aws' ? '#aws' : location.pathname);
              }}
              aria-current={tab === k ? 'page' : undefined}
              className={`-mb-px border-b-2 px-4 py-2 text-sm font-medium ${tab === k ? 'border-sky-500 text-zinc-100' : 'border-transparent text-zinc-400 hover:text-zinc-100'}`}
            >
              {label}
            </button>
          ))}
        </nav>

        {/* hidden, not unmounted: an unsaved draft survives a tab switch */}
        <div hidden={tab !== 'platforms'} className="space-y-8">
          <section className="space-y-4 rounded-xl bg-zinc-900/60 p-5">
            <h2 className="text-lg font-semibold">{t.envSwitching}</h2>
            <fieldset className="flex flex-wrap gap-4 text-sm">
              {([['same', t.sameTab], ['new', t.newTab], ['ask', t.askEveryTime]] as [OpenMode, string][]).map(([v, label]) => (
                <label key={v} className="flex items-center gap-2">
                  <input type="radio" name="openMode" checked={config.settings.openMode === v} onChange={() => setSetting('openMode', v)} />
                  {label}
                </label>
              ))}
            </fieldset>
            <div className="flex flex-wrap gap-4 text-sm">
              {([['keepPath', t.keepPath], ['keepQuery', t.keepQuery], ['keepHash', t.keepHash]] as [keyof Settings, string][]).map(([k, label]) => (
                <label key={k} className="flex items-center gap-2">
                  <input type="checkbox" checked={config.settings[k] as boolean} onChange={(e) => setSetting(k, e.target.checked)} />
                  {label}
                </label>
              ))}
            </div>
            <Shortcut t={t} />
          </section>

          <section className="space-y-4">
            <div className="flex items-center justify-between gap-3">
              <h2 className="text-lg font-semibold">
                {t.platforms} <span className="text-sm font-normal text-zinc-500">({draft.length})</span>
              </h2>
              <input type="search" className={`${input} ml-auto w-64`} placeholder={t.searchPlaceholder} value={query} onChange={(e) => setQuery(e.target.value)} />
              <button onClick={addPlatform} className={btn}>{t.addPlatformBtn}</button>
            </div>

            {draft.length === 0 && <p className="text-sm text-zinc-400">{t.noPlatforms}</p>}
            {draft.length > 0 && visible.length === 0 && <p className="text-sm text-zinc-400">{t.noMatch(query)}</p>}

            {visible.map((p) => (
              <div key={p.id} className="space-y-3 rounded-xl bg-zinc-900/60 p-4">
                <div className="flex gap-2">
                  <button
                    onClick={() => toggle(p.id)}
                    aria-expanded={open.has(p.id)}
                    aria-label={open.has(p.id) ? t.collapse : t.expand}
                    className="w-8 rounded-md text-zinc-400 hover:bg-zinc-800 hover:text-zinc-100"
                  >
                    <span className={`inline-block transition-transform ${open.has(p.id) ? 'rotate-90' : ''}`}>▶</span>
                  </button>
                  <EmojiPicker t={t} id={`emoji-${p.id}`} value={p.icon} onChange={(icon) => setPlatform(p.id, { icon })} />
                  <input className={`${input} flex-1 font-medium`} placeholder={t.platformName} value={p.name} autoFocus={!p.name} onChange={(e) => setPlatform(p.id, { name: e.target.value })} />
                  <button
                    onClick={() => confirm(t.confirmDelete(p.name)) && setDraft(draft.filter((x) => x.id !== p.id))}
                    className="rounded-md px-3 text-sm text-red-400 hover:bg-red-500/10"
                  >
                    {t.delete}
                  </button>
                </div>

                {!open.has(p.id) && (
                  <button onClick={() => toggle(p.id)} className="ml-10 flex flex-wrap gap-1.5">
                    {p.envs.map((env) => (
                      <span key={env.id} className="flex items-center gap-1.5 rounded border border-zinc-700 px-2 py-0.5 text-xs text-zinc-300">
                        <span className="size-2 rounded-full" style={{ background: env.color }} />
                        {env.name || '—'}
                      </span>
                    ))}
                    {p.envs.length === 0 && <span className="text-xs text-zinc-500">{t.noEnv}</span>}
                  </button>
                )}

                {open.has(p.id) && <div className="ml-10 space-y-3">
                {p.envs.map((env) => (
                  <div key={env.id} className="flex items-center gap-2">
                    <input type="color" value={env.color} onChange={(e) => setEnv(p, env.id, { color: e.target.value })} className="h-8 w-10 cursor-pointer rounded bg-transparent" aria-label={t.color} />
                    <input className={`${input} w-32`} placeholder="DEV" value={env.name} onChange={(e) => setEnv(p, env.id, { name: e.target.value })} />
                    <input
                      className={`${input} flex-1 font-mono ${env.url && !parseBaseUrl(env.url) ? 'border-red-500' : ''}`}
                      placeholder="https://dev.example.com"
                      value={env.url}
                      onChange={(e) => setEnv(p, env.id, { url: e.target.value })}
                    />
                    <button onClick={() => setPlatform(p.id, { envs: p.envs.filter((e) => e.id !== env.id) })} className="px-2 text-zinc-500 hover:text-red-400" aria-label={t.deleteEnv}>✕</button>
                  </div>
                ))}
                <button onClick={() => setPlatform(p.id, { envs: [...p.envs, newEnv(p.envs.length)] })} className="text-sm text-sky-400 hover:underline">
                  {t.addEnv}
                </button>
                </div>}
              </div>
            ))}

            {/* Sticky, with the errors: they explain why Save is disabled, wherever the edited platform is. */}
            <div className="sticky bottom-0 space-y-2 bg-zinc-950/90 py-3 backdrop-blur">
              {errors.length > 0 && dirty && (
                <ul className="max-h-32 space-y-1 overflow-y-auto rounded-lg border border-red-500/40 bg-red-500/10 p-3 text-sm text-red-300">
                  {errors.map((e) => <li key={e}>{e}</li>)}
                </ul>
              )}
              <div className="flex justify-end gap-2">
                <button disabled={!dirty} onClick={() => setDraft(sortByName(config.platforms))} className="rounded-md px-4 py-2 text-sm text-zinc-400 hover:text-zinc-100 disabled:opacity-40">
                  {t.cancel}
                </button>
                <button disabled={!dirty || errors.length > 0} onClick={() => { const platforms = sortByName(draft); save({ ...config, platforms }); setDraft(platforms); }} className="rounded-md bg-sky-600 px-4 py-2 text-sm font-medium hover:bg-sky-500 disabled:opacity-40">
                  {t.save}
                </button>
              </div>
            </div>
          </section>

        </div>

        <div hidden={tab !== 'aws'}>
          <AwsSection t={t} />
        </div>
      </div>
    </div>
  );
}

/** Chooses the extension folder once, then installs releases in one click (the popup sends users here the first time). */
function UpdateSection({ t }: { t: Messages }) {
  const [update, setUpdate] = useState<string | null>(null);
  const [folder, setFolder] = useState<FileSystemDirectoryHandle | undefined>();
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    checkUpdate().then(setUpdate);
    getFolder().then(setFolder);
  }, []);

  // Both run from a click: the folder picker and the write-access prompt require one.
  async function run(action: () => Promise<unknown>) {
    setBusy(true);
    setError(null);
    try {
      await action();
    } catch (e) {
      if ((e as Error).name !== 'AbortError') setError(updateErrorText(t, e)); // AbortError: picker cancelled
    }
    setBusy(false);
  }
  const choose = () => run(async () => setFolder(await pickFolder()));
  const install = () => run(async () => installUpdate(folder ?? (await pickFolder()))); // reloads on success

  return (
    <section className={`space-y-3 rounded-xl p-5 ${update ? 'border border-orange-500/50 bg-orange-500/10' : 'bg-zinc-900/60'}`}>
      <div className="flex flex-wrap items-center gap-3">
        <h2 className="text-lg font-semibold">{t.updateSection}</h2>
        <span className="text-sm text-zinc-400">{t.installedVersion(browser.runtime.getManifest().version)}</span>
        <span className={`text-sm font-medium ${update ? 'text-orange-300' : 'text-green-400'}`}>
          {update ? t.versionAvailable(update) : `✓ ${t.upToDate}`}
        </span>
        {update && (
          <button onClick={install} disabled={busy} className="ml-auto rounded-md bg-orange-600 px-4 py-2 text-sm font-medium hover:bg-orange-500 disabled:opacity-60">
            {busy ? t.updating : t.updateTo(update)}
          </button>
        )}
      </div>
      <div className="flex flex-wrap items-center gap-2 text-sm">
        <span className="text-zinc-400">{t.extensionFolder}</span>
        <span className="font-mono">{folder?.name ?? t.noFolder}</span>
        <button onClick={choose} disabled={busy} className="rounded-md bg-zinc-800 px-3 py-1 hover:bg-zinc-700 disabled:opacity-60">
          {folder ? t.changeFolder : t.chooseFolder}
        </button>
      </div>
      <p className="text-xs text-zinc-500">{t.folderHelp}</p>
      {error && <p className="text-sm text-red-300">{error}</p>}
    </section>
  );
}

/** Shortcut opening the OS emoji picker (a page can't open it itself), if the OS has one. */
const OS = /Mac/.test(navigator.userAgent) ? 'mac' : /Windows/.test(navigator.userAgent) ? 'win' : null;
/** Last emoji typed or inserted (flags and ZWJ sequences included), so a new one replaces the old one. */
const lastEmoji = (s: string) => [...new Intl.Segmenter().segment(s)].at(-1)?.segment ?? '';

const EMOJIS = [
  '🚀', '🛠️', '🧪', '🔥', '⚡', '🌐', '💻', '🖥️', '📱', '🗄️', '📦', '☁️', '🔐', '🔑', '🛡️', '📊',
  '📈', '📝', '📚', '🧩', '⚙️', '🔧', '🐛', '🤖', '🧠', '💬', '📧', '🛒', '💳', '🏦', '🏢', '👥',
  '🎨', '🎯', '📡', '🔔', '🗂️', '🧭', '⏱️', '🌱', '🍋', '🐳', '🐍', '☕', '🦊', '🐙', '✨', '🌀',
];

/** Native popover (light-dismiss, no JS state): preset grid + free input for any other emoji. */
function EmojiPicker({ t, id, value, onChange }: { t: Messages; id: string; value?: string; onChange: (icon: string) => void }) {
  return (
    <>
      <button popoverTarget={id} className={`${input} w-14 text-center text-lg`} aria-label={t.chooseIcon} title={t.chooseIcon}>
        {value || <span className="text-zinc-500">＋</span>}
      </button>
      <div id={id} popover="auto" className="m-auto w-80 rounded-xl border border-zinc-700 bg-zinc-900 p-3 text-zinc-100 shadow-2xl backdrop:bg-black/50">
        <div className="grid grid-cols-8 gap-1">
          {EMOJIS.map((e) => (
            <button
              key={e}
              popoverTarget={id}
              popoverTargetAction="hide"
              onClick={() => onChange(e)}
              className={`rounded-md p-1 text-xl hover:bg-zinc-700 ${e === value ? 'bg-zinc-700' : ''}`}
            >
              {e}
            </button>
          ))}
        </div>
        <div className="mt-3 flex gap-2">
          <input className={`${input} min-w-0 flex-1`} placeholder={t.otherEmoji} value={value ?? ''} onFocus={(e) => e.target.select()} onChange={(e) => onChange(lastEmoji(e.target.value))} />
          <button popoverTarget={id} popoverTargetAction="hide" onClick={() => onChange('')} className="px-2 text-sm text-zinc-400 hover:text-zinc-100">
            {t.none}
          </button>
        </div>
        {OS && <p className="mt-2 text-xs text-zinc-500">{t.emojiHint[OS]}</p>}
      </div>
    </>
  );
}

/** The popup shortcut: Chrome has no API to set it, only its own page, so show it and link there. */
function Shortcut({ t }: { t: Messages }) {
  const [keys, setKeys] = useState<string>();
  useEffect(() => {
    const read = () => browser.commands.getAll().then((cs) => setKeys(cs.find((c) => c.name === '_execute_action')?.shortcut));
    read();
    // Back from chrome://extensions/shortcuts: show the new one.
    addEventListener('focus', read);
    return () => removeEventListener('focus', read);
  }, []);
  return (
    <div className="flex flex-wrap items-center gap-2 text-sm">
      <span className="text-zinc-400">{t.shortcut}</span>
      {keys ? <kbd className="rounded border border-zinc-600 bg-zinc-800 px-1.5 py-0.5 font-mono text-xs">{keys}</kbd> : <span>{t.noShortcut}</span>}
      <button onClick={() => browser.tabs.create({ url: 'chrome://extensions/shortcuts' })} className="text-sky-400 hover:underline">
        {t.changeShortcut}
      </button>
    </div>
  );
}
