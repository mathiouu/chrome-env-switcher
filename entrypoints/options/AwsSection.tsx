import { useEffect, useState } from 'react';
import { browser } from 'wxt/browser';
import { allRoles, parseAwsConfig, type AwsSettings } from '@/lib/aws';
import type { Messages } from '@/lib/i18n';
import { useAws } from '@/lib/storage';

/** AWS roles: the INI config (edited in a draft, saved once valid) and the switch settings (saved immediately). */
export function AwsSection({ t }: { t: Messages }) {
  const [aws, save] = useAws();
  const [draft, setDraft] = useState<string | null>(null);

  useEffect(() => {
    if (aws && draft === null) setDraft(aws.ini);
  }, [aws, draft]);
  if (!aws || draft === null) return null;

  let count = 0;
  let error: string | null = null;
  try {
    count = allRoles(parseAwsConfig(draft)).length;
  } catch (e) {
    error = (e as Error).message;
  }
  const dirty = draft !== aws.ini;
  const setSetting = <K extends keyof AwsSettings>(k: K, v: AwsSettings[K]) => save({ ...aws, settings: { ...aws.settings, [k]: v } });
  const checks: [keyof AwsSettings, string][] = [
    ['hideAccountId', t.awsHideAccountId],
    ['showOnlyMatchingRoles', t.awsOnlyMatching],
    ['signinEndpointInHere', t.awsRegionalSignin],
    ['autoTabGrouping', t.awsTabGrouping],
  ];
  // Tab grouping needs the optional tabGroups permission, asked on this click.
  const check = async (k: keyof AwsSettings, on: boolean) => {
    if (k === 'autoTabGrouping' && on && !(await browser.permissions.request({ permissions: ['tabGroups'] }))) return;
    setSetting(k, on);
  };

  return (
    <section className="space-y-4 rounded-xl bg-zinc-900/60 p-5">
      <div className="flex items-baseline gap-2">
        <h2 className="text-lg font-semibold">{t.awsTitle}</h2>
        {!error && <span className="text-sm text-zinc-500">{t.awsRoles(count)}</span>}
      </div>
      <p className="text-xs text-zinc-500">{t.awsHelp}</p>
      <textarea
        value={draft}
        onChange={(e) => setDraft(e.target.value)}
        rows={14}
        spellCheck={false}
        placeholder={'[profile prod]\nrole_arn = arn:aws:iam::123456789012:role/Admin\ncolor = ff0000'}
        className="w-full rounded-md border border-zinc-700 bg-zinc-950 p-3 font-mono text-xs outline-none focus:border-sky-500"
      />
      {error && dirty && <p className="rounded-lg border border-red-500/40 bg-red-500/10 p-3 text-sm text-red-300">{error}</p>}
      <div className="flex justify-end gap-2">
        <button disabled={!dirty} onClick={() => setDraft(aws.ini)} className="rounded-md px-4 py-2 text-sm text-zinc-400 hover:text-zinc-100 disabled:opacity-40">
          {t.cancel}
        </button>
        <button disabled={!dirty || !!error} onClick={() => save({ ...aws, ini: draft })} className="rounded-md bg-sky-600 px-4 py-2 text-sm font-medium hover:bg-sky-500 disabled:opacity-40">
          {t.save}
        </button>
      </div>
      <div className="flex flex-col gap-2 text-sm">
        {checks.map(([k, label]) => (
          <label key={k} className="flex items-start gap-2">
            <input type="checkbox" className="mt-1" checked={aws.settings[k] as boolean} onChange={(e) => check(k, e.target.checked)} />
            {label}
          </label>
        ))}
        <label className="flex flex-col gap-1">
          {t.awsSenders}
          <input
            value={aws.settings.configSenderIds}
            onChange={(e) => setSetting('configSenderIds', e.target.value)}
            spellCheck={false}
            className="rounded-md border border-zinc-700 bg-zinc-900 px-2 py-1.5 font-mono text-xs outline-none focus:border-sky-500"
          />
        </label>
      </div>
    </section>
  );
}
