import { useEffect, useState, type KeyboardEvent, type ReactNode } from 'react';
import { browser } from 'wxt/browser';
import logo from '@/assets/logo.svg';
import { EnvButton } from '@/lib/EnvButton';
import { allRoles, currentRole, isAwsConsole, parseAwsConfig, switchRoleUrl, targetRoles, type Role } from '@/lib/aws';
import { loadConsole, openSession, switchRole, type ConsoleInfo } from '@/lib/aws-page';
import { matchesQuery, matchesText, matchingEnvs, sortByName } from '@/lib/config';
import { messages, updateErrorText } from '@/lib/i18n';
import { addRecent, getRecent, useAws, useConfig } from '@/lib/storage';
import type { Environment, Platform } from '@/lib/types';
import { buildTargetUrl, detect } from '@/lib/url';
import { canWrite, checkUpdate, getFolder, installUpdate, README_URL } from '@/lib/update';

export default function App() {
  const [config] = useConfig();
  const [aws] = useAws();
  const [consoleInfo, setConsoleInfo] = useState<ConsoleInfo | null>(null);
  const [awsError, setAwsError] = useState<string | null>(null);
  const [tab, setTab] = useState<{ id?: number; url?: string }>({});
  const [pending, setPending] = useState<string | null>(null);
  const [query, setQuery] = useState('');
  const [recentIds, setRecentIds] = useState<string[]>([]);
  const [sel, setSel] = useState(-1); // keyboard selection, index in `items`
  const [update, setUpdate] = useState<string | null>(null);
  const [updating, setUpdating] = useState(false);
  const [updateError, setUpdateError] = useState<string | null>(null);

  useEffect(() => {
    checkUpdate().then(setUpdate);
    getRecent().then(setRecentIds);
    browser.tabs.query({ active: true, currentWindow: true }).then(([t]) => {
      setTab({ id: t?.id, url: t?.url });
      if (t?.id != null && t.url && isAwsConsole(t.url)) loadConsole(t.id).then(setConsoleInfo);
    });
  }, []);
  // Braces: recent Chrome returns a promise from scrollIntoView, which React would take for a cleanup function.
  useEffect(() => {
    document.querySelector('[data-selected]')?.scrollIntoView({ block: 'nearest' });
  }, [sel, query]);

  if (!config) return null;
  const t = messages(config.settings.language);
  document.documentElement.lang = t.lang;
  const current = tab.url ? detect(config.platforms, tab.url) : null;
  const searching = query.trim() !== '';
  // The current platform is shown above; searching includes it, so "air prod" works from Airflow STAGING too.
  const others = searching ? config.platforms : config.platforms.filter((p) => p.id !== current?.platform.id);
  // Searching: every match, by name. Otherwise: recently used first, then the rest by name.
  const recent = searching ? [] : recentIds.flatMap((id) => others.filter((p) => p.id === id));
  const rest = sortByName(others.filter((p) => !recent.includes(p) && matchesQuery(p, query)));
  // While searching, only the matching env chips: "air prod" leaves Airflow's PROD alone.
  const envsOf = (p: Platform) => (searching ? matchingEnvs(p, query) : p.envs);

  let roles: Role[] = [];
  try {
    const set = aws?.ini ? parseAwsConfig(aws.ini) : null;
    // On a console page: the roles reachable from the logged-in account. Elsewhere: all of them.
    if (set) roles = consoleInfo ? targetRoles(set, consoleInfo.user, aws!.settings.showOnlyMatchingRoles) : allRoles(set);
  } catch {} // invalid config: the options page says so
  // On a console page they're in the "you are on" card above; the list shows them only while searching, like platforms.
  // Searched by name and account, as the original: role names often contain env words (allow-dev-access…).
  const shownRoles = searching ? roles.filter((r) => matchesText(`aws ${r.name} ${r.aws_account_id}`, query)) : [];

  // Every role and env chip in display order, for ↑↓ and Enter.
  type Item = { role: Role } | { p: Platform; env: Environment };
  const items: Item[] = [...shownRoles.map((role) => ({ role })), ...[...recent, ...rest].flatMap((p) => envsOf(p).map((env) => ({ p, env })))];
  const selected = items[sel];
  const selectedRole = selected && 'role' in selected ? selected.role : null;
  const selectedEnv = selected && 'env' in selected ? selected.env : null;

  function onSearchKey(e: KeyboardEvent<HTMLInputElement>) {
    if (e.key === 'ArrowDown' || e.key === 'ArrowUp') {
      e.preventDefault(); // keep the caret in place
      const d = e.key === 'ArrowDown' ? 1 : -1;
      const n = items.length;
      if (n) setSel((i) => (i < 0 ? (d > 0 ? 0 : n - 1) : (i + d + n) % n));
    } else if (e.key === 'Enter' && selected) {
      if ('role' in selected) selectRole(selected.role, e);
      else select(selected.p, selected.env, e);
    }
  }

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

  async function select(platform: Platform, env: Environment, e: { ctrlKey: boolean; metaKey: boolean }) {
    if (current?.env.id === env.id) return;
    await addRecent(platform.id); // before open(), which closes the popup
    const source = current?.platform.id === platform.id ? { env: current.env, url: tab.url! } : undefined;
    const url = buildTargetUrl(env, config!.settings, source);
    // Ctrl/Cmd-click (or Ctrl/Cmd-Enter) always opens a new tab, like a regular link.
    const mode = e.ctrlKey || e.metaKey ? 'new' : config!.settings.openMode;
    if (mode === 'ask') setPending(url);
    else open(url, mode);
  }

  // The role the console is on: highlighted like the current env, and not switched to again.
  const activeRole = consoleInfo ? currentRole(roles, consoleInfo.user) : undefined;

  async function selectRole(role: Role, e: { ctrlKey: boolean; metaKey: boolean }) {
    const newTab = e.ctrlKey || e.metaKey;
    if (role === activeRole && !newTab) return;
    if (consoleInfo && tab.id != null && !newTab) {
      setAwsError(null);
      try {
        const session = await switchRole(tab.id, tab.url!, consoleInfo, role, aws!.settings);
        if (session === null) return setAwsError(t.awsNotAllowed);
        // Multi-session console: the role opens in a new tab, grouped if asked.
        if (session) await openSession(session, role, consoleInfo.signInEndpoint, aws!.settings.autoTabGrouping);
        window.close();
      } catch (err) {
        setAwsError(`${t.awsFailed} ${(err as Error).message}`);
      }
      return;
    }
    // Not on a console page (or Ctrl/Cmd): AWS's switch-role page, pre-filled.
    const url = switchRoleUrl(role, aws!.settings.hideAccountId);
    const mode = newTab ? 'new' : config!.settings.openMode;
    if (mode === 'ask') setPending(url);
    else open(url, mode);
  }

  const who = consoleInfo
    ? consoleInfo.user.roleDisplayNameUser
      ? `${consoleInfo.user.roleDisplayNameUser} @ ${consoleInfo.user.roleDisplayNameAccount}`
      : `${consoleInfo.user.loginDisplayNameUser} @ ${consoleInfo.user.loginDisplayNameAccount}`
    : null;
  /** A role drawn as an env chip: same look as the platforms' (names in capitals, like DEV / PROD; display only). */
  const roleEnv = (role: Role, i: number): Environment => ({ id: `${i}`, name: role.name.toUpperCase(), url: `${role.role_name}@${role.aws_account_id}`, color: `#${role.color || 'aaaaaa'}` });
  const roleRow = (role: Role, i: number) => (
    <li key={`${i}-${role.name}`}>
      <button
        onClick={(e) => selectRole(role, e)}
        title={`${role.role_name}@${role.aws_account_id}`}
        aria-current={role === activeRole || undefined}
        data-selected={role === selectedRole || undefined}
        className={`flex w-full items-center gap-2 rounded-md px-1.5 py-1 text-left ${role === activeRole ? 'cursor-default bg-zinc-800' : 'hover:bg-zinc-900'} ${role === selectedRole ? 'ring-2 ring-sky-400' : ''}`}
      >
        <span className="relative flex size-3 shrink-0">
          {role === activeRole && (
            // "Live" ping, as on the current env's chip.
            <span className="absolute inline-flex size-full animate-ping rounded-sm opacity-75" style={{ background: `#${role.color || 'aaaaaa'}` }} />
          )}
          <span
            className="relative inline-flex size-3 rounded-sm bg-cover"
            style={{ background: role.color || !role.image ? `#${role.color || 'aaaaaa'}` : undefined, backgroundImage: role.image ? `url("${role.image.replace(/"/g, '')}")` : undefined }}
          />
        </span>
        <span className="min-w-0 flex-1 truncate font-semibold text-zinc-100">{role.name.toUpperCase()}</span>
        {!aws!.settings.hideAccountId && <span className="font-mono text-xs text-zinc-500">{role.aws_account_id}</span>}
      </button>
    </li>
  );

  // One line per platform: the name stands out on the left, small env chips on the right.
  const row = (p: Platform) => (
    <li key={p.id} className="flex items-center gap-2 rounded-md px-1 py-1 hover:bg-zinc-900">
      <span className="min-w-0 flex-1 truncate font-semibold text-zinc-100" title={p.name}>{p.icon} {p.name}</span>
      <div className="flex max-w-[65%] flex-wrap justify-end gap-1">
        {envsOf(p).map((env) => (
          <EnvButton
            key={env.id}
            small
            env={env}
            active={env.id === current?.env.id}
            selected={env.id === selectedEnv?.id}
            onClick={(e) => select(p, env, e)}
          />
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

      {consoleInfo && roles.length > 0 && (
        // On an AWS console: the same "you are on" card as for a platform, the roles as its envs.
        <section className="mb-3 rounded-lg border-l-4 bg-zinc-900 p-3" style={{ borderColor: activeRole ? `#${activeRole.color || 'aaaaaa'}` : '#52525b' }}>
          <p className="mb-2 truncate text-xs text-zinc-400" title={who ?? undefined}>
            {t.youAreOn} <span className="font-semibold text-zinc-100">☁️ AWS</span>
            {' · '}
            {activeRole ? (
              <span className="font-semibold" style={{ color: `#${activeRole.color || 'aaaaaa'}` }}>{activeRole.name.toUpperCase()}</span>
            ) : (
              <span className="text-zinc-300">{who}</span>
            )}
          </p>
          {awsError && <p className="mb-2 text-xs text-red-300">{awsError}</p>}
          <div className="flex flex-wrap gap-1.5">
            {roles.map((role, i) => (
              <EnvButton key={`${i}-${role.name}`} env={roleEnv(role, i)} active={role === activeRole} onClick={(e) => selectRole(role, e)} />
            ))}
          </div>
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

      {config.platforms.length === 0 && roles.length === 0 ? (
        <p className="py-6 text-center text-zinc-400">
          {t.noPlatformConfigured}
          <br />
          <button onClick={() => browser.runtime.openOptionsPage()} className="mt-2 text-sky-400 hover:underline">
            {t.addPlatform}
          </button>
        </p>
      ) : (others.length > 0 || roles.length > 0) && (
        <section>
          <input
            type="search"
            autoFocus
            value={query}
            onChange={(e) => {
              setQuery(e.target.value);
              setSel(e.target.value.trim() ? 0 : -1); // typing selects the first result, ready for Enter
            }}
            onKeyDown={onSearchKey}
            placeholder={t.popupSearch}
            className="mb-2 w-full rounded-md border border-zinc-700 bg-zinc-900 px-2 py-1.5 outline-none focus:border-sky-500"
          />
          <div className="max-h-[26rem] space-y-3 overflow-y-auto">
            {shownRoles.length > 0 && (
              <div>
                <h2 className="mb-1 text-[11px] font-semibold uppercase tracking-wider text-zinc-500">{t.awsTitle}</h2>
                {/* Only when the current role isn't in the list (base account, unknown role): who is signed in, on one line. */}
                {aws!.settings.hideAccountId ? (
                  // Without account ids, roles fit on one line, as chips like the envs.
                  <div className="flex flex-wrap gap-1 px-1 py-1">
                    {shownRoles.map((role, i) => (
                      <EnvButton
                        key={`${i}-${role.name}`}
                        small
                        env={roleEnv(role, i)}
                        active={role === activeRole}
                        selected={role === selectedRole}
                        onClick={(e) => selectRole(role, e)}
                      />
                    ))}
                  </div>
                ) : (
                  <ul>{shownRoles.map(roleRow)}</ul>
                )}
              </div>
            )}
            {recent.length > 0 && <PlatformList title={t.recent} platforms={recent} row={row} />}
            {rest.length > 0 && <PlatformList title={recent.length || current ? t.otherPlatforms : t.allPlatforms} platforms={rest} row={row} />}
            {searching && items.length === 0 && <p className="py-4 text-center text-zinc-400">{t.noMatch(query)}</p>}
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
