/**
 * The console side of AWS role switching, ported from AWS Extend Switch Roles
 * (https://github.com/tilfinltd/aws-extend-switch-roles, MIT, Copyright (c) Toshimitsu Takahashi / Tilfin Ltd.).
 * Instead of a content script on every AWS page, the popup injects these functions into the current tab only
 * (activeTab + scripting). They run in the page itself (world MAIN, to reach the console's own objects), so they
 * must be self-contained: no imports, no outer variables.
 */
import { browser } from 'wxt/browser';
import { storage } from 'wxt/utils/storage';
import { consoleRegion, displayName, redirectUri, tabGroupColor, type AwsSettings, type ConsoleUser, type Role } from './aws';

export interface ConsoleInfo {
  user: ConsoleUser;
  /** e.g. signin.aws.amazon.com */
  signInEndpoint: string;
  /** Multi-session console: id of the current session */
  sessionDifferentiator?: string;
  csrf: string;
}

/** In the page: who is logged in, where to sign in, the CSRF token. Null on a page without the console header. */
function readConsole(): ConsoleInfo | null {
  const w = window as any;
  const text = (id: string) => document.getElementById(id)?.textContent?.trim() ?? '';
  let session: any = {};
  try {
    session = JSON.parse(document.querySelector('meta[name="awsc-session-data"]')?.getAttribute('content') || '{}');
  } catch {}
  const ir: string = session.infrastructureRegion || '';
  const signInEndpoint: string =
    session.signInEndpoint ||
    document.getElementById('awsc-signin-endpoint')?.getAttribute('content') ||
    (ir.startsWith('us-gov-') ? 'signin.amazonaws-us-gov.com'
      : ir.startsWith('cn-') ? 'signin.amazonaws.cn'
      : ir.startsWith('eusc-') ? `${ir}.signin.amazonaws-eusc.eu`
      : 'signin.aws.amazon.com');
  const user = w.ConsoleNavService?.AccountInfo ?? {
    loginDisplayNameAccount: text('awsc-login-display-name-account'),
    loginDisplayNameUser: text('awsc-login-display-name-user'),
    roleDisplayNameAccount: text('awsc-role-display-name-account'),
    roleDisplayNameUser: text('awsc-role-display-name-user'),
  };
  if (!user.loginDisplayNameAccount) return null;
  let csrf = '';
  try {
    csrf = w.AWSC.Auth.getMbtc();
  } catch {}
  return { user: { ...user, prism: !!session.prismModeEnabled }, signInEndpoint, sessionDifferentiator: session.sessionDifferentiator, csrf };
}

/** In the page: the console's own switch-role form, submitted to the whole tab. */
function submitForm(action: string, fields: Record<string, string>) {
  const form = document.createElement('form');
  form.method = 'POST';
  form.action = action;
  form.target = '_top';
  for (const [name, value] of Object.entries(fields)) {
    const input = document.createElement('input');
    input.type = 'hidden';
    input.name = name;
    input.value = value;
    form.appendChild(input);
  }
  document.body.appendChild(form);
  form.submit();
}

/** In the page, multi-session console: asks for a new session in the role; returns the URL that opens it. */
async function requestSession(action: string, body: Record<string, string>): Promise<string | null> {
  const res = await fetch(action, {
    method: 'POST',
    credentials: 'include',
    headers: { 'X-CSRF-PROTECTION': '1', 'content-type': 'application/json' },
    body: JSON.stringify(body),
  });
  try {
    return (await res.json()).destination || null;
  } catch {
    return null;
  }
}

async function run<A extends unknown[], R>(tabId: number, func: (...args: A) => R, args: A): Promise<Awaited<R>> {
  const [res] = await browser.scripting.executeScript({ target: { tabId }, world: 'MAIN', func, args } as any);
  return res?.result as Awaited<R>;
}

/** Reads the console page of the tab; null if it isn't a signed-in console page. */
export const loadConsole = (tabId: number) => run(tabId, readConsole, []).catch(() => null);

/**
 * Switches the tab's console to the role. Classic console: the tab reloads into the role.
 * Multi-session console: returns the URL of the new session, to open in a tab (null: not allowed to switch).
 */
export async function switchRole(tabId: number, pageUrl: string, info: ConsoleInfo, role: Role, settings: AwsSettings): Promise<string | null | void> {
  const fields = {
    account: role.aws_account_id,
    roleName: role.role_name,
    color: role.color || 'aaaaaa',
    displayName: displayName(role, settings.hideAccountId),
    redirect_uri: redirectUri(pageUrl, role),
  };
  const { signInEndpoint, sessionDifferentiator, csrf } = info;

  if (info.user.prism) {
    return run(tabId, requestSession, [
      `https://${signInEndpoint}/sessions/${sessionDifferentiator}/v1/switchrole`,
      {
        account: fields.account,
        roleName: fields.roleName,
        color: fields.color,
        displayName: fields.displayName.replace(/\s\s\|\s\s\d{12}$/, ''), // the multi-session menu shows the account already
        redirectUri: decodeURIComponent(fields.redirect_uri.replace(`${sessionDifferentiator}.`, '')),
      },
    ]);
  }

  // Optionally through the page's regional sign-in host: eu-west-1.signin.aws.amazon.com.
  const { region, isLocal } = consoleRegion(pageUrl);
  let host = signInEndpoint;
  if (settings.signinEndpointInHere && isLocal && region) {
    if (/^signin\.(aws\.amazon\.com|amazonaws-us-gov\.com|amazonaws\.cn|amazonaws-eusc\.eu)$/.test(host)) host = `${region}.${host}`;
    else if (/\.signin\.(aws\.amazon\.com|amazonaws-us-gov\.com|amazonaws\.cn|amazonaws-eusc\.eu)$/.test(host)) host = host.replace(/^[^.]+/, region);
  }
  await run(tabId, submitForm, [`https://${host}/switchrole`, { mfaNeeded: '0', action: 'switchFromBasis', src: 'nav', csrf, ...fields }]);
}

/** Multi-session console: sign-out URL of each tab group's session, by group title. Session storage: gone with the browser. */
const logoutsItem = storage.defineItem<Record<string, string>>('session:awsLogouts', { fallback: {} });

/**
 * Opens a multi-session console session in a new tab. With grouping on (and the optional tabGroups permission granted),
 * the tab joins the group named after the role, created in the role's color, and closing that group signs the session out.
 */
export async function openSession(url: string, role: Role, signInEndpoint: string, group: boolean) {
  const tab = await browser.tabs.create({ url });
  if (!group || !browser.tabGroups || tab.id == null) return;
  const title = role.name;
  const [existing] = await browser.tabGroups.query({ title });
  if (existing) {
    await browser.tabs.group({ groupId: existing.id, tabIds: tab.id });
  } else {
    const groupId = await browser.tabs.group({ tabIds: tab.id });
    await browser.tabGroups.update(groupId, { title, color: tabGroupColor(role.color) });
  }
  const sessionId = new URL(url).searchParams.get('login_hint');
  await logoutsItem.setValue({ ...(await logoutsItem.getValue()), [title]: `https://${signInEndpoint}/sessions/${sessionId}/v1/logout` });
}

/** Background: a group of a multi-session tab closed → open its sign-out URL in a background tab, closed right after. */
export async function signOutClosedGroup(group: { title?: string }) {
  const logouts = await logoutsItem.getValue();
  const url = group.title ? logouts[group.title] : undefined;
  if (!url) return;
  delete logouts[group.title!];
  await logoutsItem.setValue(logouts);
  const tab = await browser.tabs.create({ url, active: false });
  setTimeout(() => tab.id != null && browser.tabs.remove(tab.id), 1000);
}
