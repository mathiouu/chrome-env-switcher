import { useEffect, useState, type MouseEvent } from 'react';
import { browser } from 'wxt/browser';
import logo from '@/assets/logo.svg';
import { EnvButton } from '@/lib/EnvButton';
import { useConfig } from '@/lib/storage';
import type { Environment, Platform } from '@/lib/types';
import { buildTargetUrl, detect } from '@/lib/url';
import { checkUpdate, DOWNLOAD_URL, README_URL } from '@/lib/update';

const VISIBLE = 5;
const byName = (a: Platform, b: Platform) => a.name.localeCompare(b.name, undefined, { sensitivity: 'base' });

export default function App() {
  const [config] = useConfig();
  const [tab, setTab] = useState<{ id?: number; url?: string }>({});
  const [pending, setPending] = useState<string | null>(null);
  const [expanded, setExpanded] = useState(false);
  const [update, setUpdate] = useState<string | null>(null);
  const [showUpdate, setShowUpdate] = useState(false);

  useEffect(() => {
    checkUpdate().then(setUpdate);
    browser.tabs.query({ active: true, currentWindow: true }).then(([t]) => setTab({ id: t?.id, url: t?.url }));
  }, []);

  if (!config) return null;
  const current = tab.url ? detect(config.platforms, tab.url) : null;
  // The current platform is already shown above: don't repeat it in the list.
  const sorted = config.platforms.filter((p) => p.id !== current?.platform.id).sort(byName);
  const shown = expanded ? sorted : sorted.slice(0, VISIBLE);

  async function open(url: string, mode: 'same' | 'new') {
    if (mode === 'same' && tab.id != null) await browser.tabs.update(tab.id, { url });
    else await browser.tabs.create({ url });
    window.close();
  }

  function select(platform: Platform, env: Environment, e: MouseEvent) {
    if (current?.env.id === env.id) return;
    const source = current?.platform.id === platform.id ? { env: current.env, url: tab.url! } : undefined;
    const url = buildTargetUrl(env, config!.settings, source);
    // Ctrl/Cmd-click always opens a new tab, like a regular link.
    const mode = e.ctrlKey || e.metaKey ? 'new' : config!.settings.openMode;
    if (mode === 'ask') setPending(url);
    else open(url, mode);
  }

  return (
    <div className="w-80 bg-zinc-950 p-3 text-sm text-zinc-100">
      <header className="mb-3 flex items-center justify-between">
        <h1 className="flex items-center gap-2 font-bold tracking-tight">
          <img src={logo} alt="" className="size-5" />
          {browser.runtime.getManifest().name}
        </h1>
        <div className="flex items-center gap-1">
          {update && (
            <button
              onClick={() => setShowUpdate(!showUpdate)}
              title="Nouvelle version disponible"
              className="flex items-center gap-1 rounded px-2 py-1 text-xs text-orange-400 hover:bg-zinc-800"
            >
              <span className="size-2 rounded-full bg-orange-500" />v{update}
            </button>
          )}
          <button
            onClick={() => browser.runtime.openOptionsPage()}
            className="rounded px-2 py-1 text-xs text-zinc-400 hover:bg-zinc-800 hover:text-zinc-100"
          >
            ⚙ Paramètres
          </button>
        </div>
      </header>

      {update && showUpdate && (
        <section className="mb-3 rounded-lg border border-orange-500/40 bg-zinc-900 p-3 text-xs">
          <p className="mb-2 text-zinc-300">
            Nouvelle version <span className="font-semibold text-orange-400">v{update}</span> disponible
            (actuelle v{browser.runtime.getManifest().version}).
          </p>
          <ol className="mb-2 list-decimal space-y-0.5 pl-4 text-zinc-400">
            <li>Téléchargez le zip.</li>
            <li>Décompressez-le par-dessus le dossier de l'extension.</li>
            <li>Rechargez l'extension.</li>
          </ol>
          <div className="flex gap-2">
            <button onClick={() => browser.tabs.create({ url: DOWNLOAD_URL })} className="flex-1 rounded-md bg-orange-600 py-1.5 font-medium hover:bg-orange-500">Télécharger</button>
            <button onClick={() => browser.runtime.reload()} className="flex-1 rounded-md bg-zinc-700 py-1.5 font-medium hover:bg-zinc-600">Recharger</button>
          </div>
          <a href={README_URL} target="_blank" className="mt-2 block text-center text-sky-400 hover:underline">Comment faire ?</a>
        </section>
      )}

      {current && (
        <section
          className="mb-3 rounded-lg border-l-4 bg-zinc-900 p-3"
          style={{ borderColor: current.env.color }}
        >
          <p className="mb-2 text-xs text-zinc-400">
            Vous êtes sur <span className="font-semibold text-zinc-100">{current.platform.icon} {current.platform.name}</span>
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
          Aucune plateforme configurée.
          <br />
          <button onClick={() => browser.runtime.openOptionsPage()} className="mt-2 text-sky-400 hover:underline">
            Ajouter une plateforme
          </button>
        </p>
      ) : sorted.length > 0 && (
        <section>
          <h2 className="mb-1.5 text-[11px] font-semibold uppercase tracking-wider text-zinc-500">
            {current ? 'Autres plateformes' : 'Toutes les plateformes'}
          </h2>
          <ul className="max-h-96 space-y-2 overflow-y-auto">
            {shown.map((p) => (
              <li key={p.id}>
                <p className="mb-1 text-xs font-medium text-zinc-300">{p.icon} {p.name}</p>
                <div className="flex flex-wrap gap-1.5">
                  {p.envs.map((env) => (
                    <EnvButton key={env.id} env={env} active={env.id === current?.env.id} onClick={(e) => select(p, env, e)} />
                  ))}
                </div>
              </li>
            ))}
          </ul>
          {sorted.length > VISIBLE && (
            <button onClick={() => setExpanded(!expanded)} className="mt-2 w-full rounded-md py-1 text-xs text-zinc-400 hover:bg-zinc-800 hover:text-zinc-100">
              {expanded ? 'Voir moins' : `Voir plus (${sorted.length - VISIBLE})`}
            </button>
          )}
        </section>
      )}

      {pending && (
        <div className="fixed inset-0 flex items-end bg-black/60 p-3">
          <div className="w-full rounded-lg bg-zinc-900 p-3">
            <p className="mb-2 truncate text-xs text-zinc-400" title={pending}>{pending}</p>
            <div className="flex gap-2">
              <button onClick={() => open(pending, 'same')} className="flex-1 rounded-md bg-sky-600 py-1.5 font-medium hover:bg-sky-500">Même onglet</button>
              <button onClick={() => open(pending, 'new')} className="flex-1 rounded-md bg-zinc-700 py-1.5 font-medium hover:bg-zinc-600">Nouvel onglet</button>
              <button onClick={() => setPending(null)} className="rounded-md px-2 text-zinc-400 hover:text-zinc-100" aria-label="Annuler">✕</button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
