import { useEffect, useState, type ChangeEvent } from 'react';
import { exportConfig, parseConfig, sameData } from '@/lib/config';
import { useConfig } from '@/lib/storage';
import type { Environment, OpenMode, Platform, Settings } from '@/lib/types';
import { parseBaseUrl, validatePlatforms } from '@/lib/url';

const PALETTE = ['#22c55e', '#f59e0b', '#ef4444', '#3b82f6', '#a855f7', '#14b8a6'];
const DEFAULT_ENVS = ['DEV', 'STAGING', 'PROD'];

const newEnv = (i: number, name = ''): Environment => ({ id: crypto.randomUUID(), name, url: '', color: PALETTE[i % PALETTE.length]! });
/** Lowercase, accent-free, for search. */
const norm = (s: string) => s.normalize('NFD').replace(/\p{Diacritic}/gu, '').toLowerCase();
const input = 'rounded-md border border-zinc-700 bg-zinc-900 px-2 py-1.5 text-sm outline-none focus:border-sky-500';

export default function App() {
  const [config, save] = useConfig();
  const [draft, setDraft] = useState<Platform[] | null>(null);
  const [query, setQuery] = useState('');
  const [open, setOpen] = useState<Set<string>>(new Set());

  useEffect(() => {
    if (config && !draft) setDraft(config.platforms);
  }, [config, draft]);

  if (!config || !draft) return null;

  const errors = validatePlatforms(draft);
  const dirty = !sameData(draft, config.platforms);
  const setSetting = <K extends keyof Settings>(k: K, v: Settings[K]) => save({ ...config, settings: { ...config.settings, [k]: v } });
  const setPlatform = (id: string, patch: Partial<Platform>) => setDraft(draft.map((p) => (p.id === id ? { ...p, ...patch } : p)));
  const setEnv = (p: Platform, id: string, patch: Partial<Environment>) =>
    setPlatform(p.id, { envs: p.envs.map((e) => (e.id === id ? { ...e, ...patch } : e)) });
  const toggle = (id: string) => setOpen((o) => new Set(o.has(id) ? [...o].filter((x) => x !== id) : [...o, id]));
  const q = norm(query.trim());
  const visible = draft.filter((p) => !q || [p.name, ...p.envs.flatMap((e) => [e.name, e.url])].some((t) => norm(t).includes(q)));
  const addPlatform = () => {
    const p: Platform = { id: crypto.randomUUID(), name: '', envs: DEFAULT_ENVS.map((n, i) => newEnv(i, n)) };
    setDraft([...draft, p]);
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
      const imported = parseConfig(await file.text());
      const msg = `Importer ${imported.platforms.length} plateforme(s) ?\nLa configuration actuelle (${config!.platforms.length} plateforme(s) et paramètres) sera remplacée.`;
      if (!confirm(msg)) return;
      await save(imported);
      setDraft(imported.platforms);
    } catch (err) {
      alert(`Import impossible :\n${(err as Error).message}`);
    }
  }

  const btn = 'cursor-pointer rounded-md bg-zinc-800 px-3 py-1.5 text-sm hover:bg-zinc-700';

  return (
    <div className="min-h-screen bg-zinc-950 text-zinc-100">
      <div className="mx-auto max-w-3xl space-y-8 p-8">
        <header className="flex items-center justify-between gap-4">
          <h1 className="text-2xl font-bold tracking-tight">EnvSwitcher · Paramètres</h1>
          <div className="flex gap-2">
            <label className={btn} title="Remplace la configuration par celle d'un fichier JSON">
              Importer
              <input type="file" accept="application/json,.json" onChange={upload} hidden />
            </label>
            <button onClick={download} className={btn} title="Télécharge la configuration enregistrée en JSON">
              Exporter
            </button>
          </div>
        </header>

        <section className="space-y-4 rounded-xl bg-zinc-900/60 p-5">
          <h2 className="text-lg font-semibold">Changement d'environnement</h2>
          <fieldset className="flex flex-wrap gap-4 text-sm">
            {([['same', 'Même onglet'], ['new', 'Nouvel onglet'], ['ask', 'Demander à chaque fois']] as [OpenMode, string][]).map(([v, label]) => (
              <label key={v} className="flex items-center gap-2">
                <input type="radio" name="openMode" checked={config.settings.openMode === v} onChange={() => setSetting('openMode', v)} />
                {label}
              </label>
            ))}
          </fieldset>
          <div className="flex flex-wrap gap-4 text-sm">
            {([['keepPath', 'Conserver le chemin'], ['keepQuery', 'Conserver les query params'], ['keepHash', 'Conserver le hash']] as [keyof Settings, string][]).map(([k, label]) => (
              <label key={k} className="flex items-center gap-2">
                <input type="checkbox" checked={config.settings[k] as boolean} onChange={(e) => setSetting(k, e.target.checked)} />
                {label}
              </label>
            ))}
          </div>
        </section>

        <section className="space-y-4">
          <div className="flex items-center justify-between gap-3">
            <h2 className="text-lg font-semibold">
              Plateformes <span className="text-sm font-normal text-zinc-500">({draft.length})</span>
            </h2>
            <input type="search" className={`${input} ml-auto w-64`} placeholder="Rechercher (nom, env, URL)…" value={query} onChange={(e) => setQuery(e.target.value)} />
            <button onClick={addPlatform} className={btn}>+ Plateforme</button>
          </div>

          {draft.length === 0 && <p className="text-sm text-zinc-400">Aucune plateforme. Ajoutez-en une pour commencer.</p>}
          {draft.length > 0 && visible.length === 0 && <p className="text-sm text-zinc-400">Aucune plateforme ne correspond à « {query} ».</p>}

          {visible.map((p) => (
            <div key={p.id} className="space-y-3 rounded-xl bg-zinc-900/60 p-4">
              <div className="flex gap-2">
                <button
                  onClick={() => toggle(p.id)}
                  aria-expanded={open.has(p.id)}
                  aria-label={open.has(p.id) ? 'Replier' : 'Déplier'}
                  className="w-8 rounded-md text-zinc-400 hover:bg-zinc-800 hover:text-zinc-100"
                >
                  <span className={`inline-block transition-transform ${open.has(p.id) ? 'rotate-90' : ''}`}>▶</span>
                </button>
                <EmojiPicker id={`emoji-${p.id}`} value={p.icon} onChange={(icon) => setPlatform(p.id, { icon })} />
                <input className={`${input} flex-1 font-medium`} placeholder="Nom de la plateforme" value={p.name} onChange={(e) => setPlatform(p.id, { name: e.target.value })} />
                <button
                  onClick={() => confirm(`Supprimer « ${p.name || 'cette plateforme'} » ?`) && setDraft(draft.filter((x) => x.id !== p.id))}
                  className="rounded-md px-3 text-sm text-red-400 hover:bg-red-500/10"
                >
                  Supprimer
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
                  {p.envs.length === 0 && <span className="text-xs text-zinc-500">Aucun environnement</span>}
                </button>
              )}

              {open.has(p.id) && <div className="ml-10 space-y-3">
              {p.envs.map((env) => (
                <div key={env.id} className="flex items-center gap-2">
                  <input type="color" value={env.color} onChange={(e) => setEnv(p, env.id, { color: e.target.value })} className="h-8 w-10 cursor-pointer rounded bg-transparent" aria-label="Couleur" />
                  <input className={`${input} w-32`} placeholder="DEV" value={env.name} onChange={(e) => setEnv(p, env.id, { name: e.target.value })} />
                  <input
                    className={`${input} flex-1 font-mono ${env.url && !parseBaseUrl(env.url) ? 'border-red-500' : ''}`}
                    placeholder="https://dev.example.com"
                    value={env.url}
                    onChange={(e) => setEnv(p, env.id, { url: e.target.value })}
                  />
                  <button onClick={() => setPlatform(p.id, { envs: p.envs.filter((e) => e.id !== env.id) })} className="px-2 text-zinc-500 hover:text-red-400" aria-label="Supprimer l'environnement">✕</button>
                </div>
              ))}
              <button onClick={() => setPlatform(p.id, { envs: [...p.envs, newEnv(p.envs.length)] })} className="text-sm text-sky-400 hover:underline">
                + Environnement
              </button>
              </div>}
            </div>
          ))}

          {errors.length > 0 && dirty && (
            <ul className="space-y-1 rounded-lg border border-red-500/40 bg-red-500/10 p-3 text-sm text-red-300">
              {errors.map((e) => <li key={e}>{e}</li>)}
            </ul>
          )}

          <div className="sticky bottom-0 flex justify-end gap-2 bg-zinc-950/90 py-3 backdrop-blur">
            <button disabled={!dirty} onClick={() => setDraft(config.platforms)} className="rounded-md px-4 py-2 text-sm text-zinc-400 hover:text-zinc-100 disabled:opacity-40">
              Annuler
            </button>
            <button disabled={!dirty || errors.length > 0} onClick={() => save({ ...config, platforms: draft })} className="rounded-md bg-sky-600 px-4 py-2 text-sm font-medium hover:bg-sky-500 disabled:opacity-40">
              Enregistrer
            </button>
          </div>
        </section>
      </div>
    </div>
  );
}

const EMOJIS = [
  '🚀', '🛠️', '🧪', '🔥', '⚡', '🌐', '💻', '🖥️', '📱', '🗄️', '📦', '☁️', '🔐', '🔑', '🛡️', '📊',
  '📈', '📝', '📚', '🧩', '⚙️', '🔧', '🐛', '🤖', '🧠', '💬', '📧', '🛒', '💳', '🏦', '🏢', '👥',
  '🎨', '🎯', '📡', '🔔', '🗂️', '🧭', '⏱️', '🌱', '🍋', '🐳', '🐍', '☕', '🦊', '🐙', '✨', '🌀',
];

/** Native popover (light-dismiss, no JS state): preset grid + free input for any other emoji. */
function EmojiPicker({ id, value, onChange }: { id: string; value?: string; onChange: (icon: string) => void }) {
  return (
    <>
      <button popoverTarget={id} className={`${input} w-14 text-center text-lg`} aria-label="Choisir une icône" title="Choisir une icône">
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
          <input className={`${input} min-w-0 flex-1`} placeholder="Autre… (⌃⌘ Espace)" maxLength={8} value={value ?? ''} onChange={(e) => onChange(e.target.value)} />
          <button popoverTarget={id} popoverTargetAction="hide" onClick={() => onChange('')} className="px-2 text-sm text-zinc-400 hover:text-zinc-100">
            Aucune
          </button>
        </div>
      </div>
    </>
  );
}
