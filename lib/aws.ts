/**
 * AWS role switching, ported from AWS Extend Switch Roles
 * (https://github.com/tilfinltd/aws-extend-switch-roles, MIT, Copyright (c) Toshimitsu Takahashi / Tilfin Ltd.).
 * Same config format (~/.aws/config INI, parsed by its own aesr-config package) and same role filtering.
 * Pure functions here; the page side (reading the console, submitting the switch) is in aws-page.ts.
 */
import { ConfigParser, type ProfileSet } from 'aesr-config';

export interface AwsSettings {
  /** Don't show the account id next to role names (nor in the console's display name). */
  hideAccountId: boolean;
  /** Only roles named like the one logged into the base account (AWS Organizations + federated login). */
  showOnlyMatchingRoles: boolean;
  /** Switch through <region>.signin.aws.amazon.com when browsing a regional console page. */
  signinEndpointInHere: boolean;
  /** Multi-session console: group each role's tabs, sign the session out when its group is closed. */
  autoTabGrouping: boolean;
  /** Comma-separated ids of extensions allowed to send the config (external API). */
  configSenderIds: string;
}

export interface AwsConfig {
  ini: string;
  settings: AwsSettings;
}

export const DEFAULT_AWS: AwsConfig = {
  ini: '',
  settings: { hideAccountId: true, showOnlyMatchingRoles: false, signinEndpointInHere: false, autoTabGrouping: false, configSenderIds: '' },
};

/** A role the user can switch to. */
export interface Role {
  name: string;
  aws_account_id: string;
  role_name: string;
  /** rrggbb, no # */
  color?: string;
  image?: string;
  region?: string;
}

/** Parses the INI config; throws an Error whose message includes the line number when known. */
export function parseAwsConfig(ini: string): ProfileSet {
  try {
    return ConfigParser.parseIni(ini);
  } catch (e) {
    const { message, line } = e as Error & { line?: number };
    throw new Error(line ? `L${line} : ${message}` : message);
  }
}

/** Who is logged into the console page (read by aws-page.ts). */
export interface ConsoleUser {
  loginDisplayNameAccount: string;
  loginDisplayNameUser: string;
  roleDisplayNameAccount?: string;
  roleDisplayNameUser?: string;
  /** Multi-session console */
  prism?: boolean;
}

const SSO_PREFIX = 'AWSReservedSSO_';
/** AWSReservedSSO_<permission set>_<hash> → <permission set> */
const loginRoleOf = (role: string) =>
  role.startsWith(SSO_PREFIX) ? role.slice(SSO_PREFIX.length, role.lastIndexOf('_')) : role;
/** 1234-5678-9012 → 123456789012 */
const accountIdOf = (v: string) => v.replace(/^(\d{4})-(\d{4})-(\d{4})$/, '$1$2$3');

/**
 * Roles to offer from the console page: every single profile, plus the targets of the base account
 * (complex profile) matching the logged-in account (id or alias) and, if set, login role.
 */
export function targetRoles(set: ProfileSet, user: ConsoleUser, showOnlyMatchingRoles: boolean): Role[] {
  const { prism, roleDisplayNameAccount, roleDisplayNameUser, loginDisplayNameAccount, loginDisplayNameUser } = user;
  const baseAccount = accountIdOf(prism && roleDisplayNameAccount ? roleDisplayNameAccount : loginDisplayNameAccount);
  const loginRole = loginRoleOf(prism && roleDisplayNameUser ? roleDisplayNameUser : loginDisplayNameUser.split('/', 2)[0]!);
  const filterRole = showOnlyMatchingRoles ? roleDisplayNameUser || loginRole : null;

  const base = set.complexes.find(
    (c) => (!c.role_name || c.role_name === loginRole) && (c.aws_account_id === baseAccount || c.aws_account_alias === baseAccount),
  );
  let targets = base ? base.targets.map((t) => withBaseDefaults(t, base)) : [];
  if (filterRole) targets = targets.filter((t) => t.role_name.split('/').pop() === filterRole);
  return [...(set.singles as Role[]), ...targets];
}

type Base = ProfileSet['complexes'][number] & { target_region?: string };
const withBaseDefaults = (t: Base['targets'][number], base: Base): Role => ({
  ...t,
  role_name: t.role_name || base.target_role_name!,
  region: t.region || base.target_region,
});

/**
 * The configured role the console is currently switched to, if any: same account, and same role name when the
 * account has several roles in the config.
 */
export function currentRole(roles: Role[], user: ConsoleUser): Role | undefined {
  if (!user.roleDisplayNameAccount) return undefined; // not switched: on the base account
  const inAccount = roles.filter((r) => r.aws_account_id === accountIdOf(user.roleDisplayNameAccount!));
  return inAccount.length > 1 ? inAccount.find((r) => r.role_name.split('/').pop() === user.roleDisplayNameUser) : inAccount[0];
}

/** Every role of the config, whatever the account: for the search outside the console. */
export const allRoles = (set: ProfileSet): Role[] => [
  ...(set.singles as Role[]),
  ...set.complexes.flatMap((c) => c.targets.map((t) => withBaseDefaults(t, c))),
];

const CONSOLE_HOSTS = ['.aws.amazon.com', '.amazonaws-us-gov.com', '.amazonaws.cn', '.amazonaws-eusc.eu'];

/** AWS console (or other AWS page the original extension runs on), where a role can be switched in place. */
export function isAwsConsole(url: string): boolean {
  try {
    const { protocol, host } = new URL(url);
    return protocol === 'https:' && CONSOLE_HOSTS.some((h) => host.endsWith(h));
  } catch {
    return false;
  }
}

/** Region in the page's ?region=, and whether the page is served by that region's console host. */
export function consoleRegion(url: string): { region: string; isLocal: boolean } {
  const u = new URL(url);
  const region = u.search.match(/region=([a-z\-1-9]+)/)?.[1] ?? '';
  const host = u.host.match(/(([a-z]{2,4}-[a-z-]+-[1-9])\.)?console\.(aws|amazonaws)/);
  return { region, isLocal: !!host && (host[2] ?? 'us-east-1') === region };
}

/** Where to land after switching: the current page, in the role's region if it has one. Encoded, as the form expects. */
export function redirectUri(url: string, role: Role): string {
  const { region } = consoleRegion(url);
  const dest = region && role.region && role.region !== region ? url.replace(`region=${region}`, `region=${role.region}`) : url;
  return encodeURIComponent(dest);
}

/** Name shown in the console's account menu after switching: "<name>  |  <account>", at most 64 characters. */
export function displayName(role: Role, hideAccountId: boolean): string {
  const suffix = hideAccountId ? '' : `  |  ${role.aws_account_id}`;
  const room = 64 - suffix.length;
  return (role.name.length > room ? role.name.slice(0, room - 1) + '…' : role.name) + suffix;
}

/** Outside the console: AWS's own switch-role page, pre-filled (one more click there). */
export function switchRoleUrl(role: Role, hideAccountId: boolean): string {
  const q = new URLSearchParams({ account: role.aws_account_id, roleName: role.role_name, displayName: displayName(role, hideAccountId) });
  if (role.color) q.set('color', role.color);
  return `https://signin.aws.amazon.com/switchrole?${q}`;
}

const TAB_GROUP_COLORS = {
  grey: [128, 128, 128],
  blue: [0, 0, 255],
  red: [255, 0, 0],
  yellow: [255, 255, 0],
  green: [0, 128, 0],
  pink: [255, 192, 203],
  purple: [128, 0, 128],
  cyan: [0, 255, 255],
  orange: [255, 165, 0],
} as const;
export type TabGroupColor = keyof typeof TAB_GROUP_COLORS;

/** Closest Chrome tab group color to a role color (rrggbb); grey without one. */
export function tabGroupColor(hex?: string): TabGroupColor {
  const m = hex?.match(/^([a-f\d]{2})([a-f\d]{2})([a-f\d]{2})$/i);
  if (!m) return 'grey';
  const rgb = m.slice(1).map((x) => parseInt(x, 16));
  const dist = (c: readonly number[]) => c.reduce((d, v, i) => d + (v - rgb[i]!) ** 2, 0);
  return (Object.keys(TAB_GROUP_COLORS) as TabGroupColor[]).reduce((best, c) => (dist(TAB_GROUP_COLORS[c]) < dist(TAB_GROUP_COLORS[best]) ? c : best));
}

/**
 * External API, as in the original: an extension whose id is listed in configSenderIds sends
 * { action: 'updateConfig', dataType: 'ini', data: '<config>' }. Returns the new AwsConfig; throws if refused or invalid.
 */
export function acceptExternalConfig(message: unknown, senderId: string | undefined, aws: AwsConfig): AwsConfig {
  const { action, dataType, data } = (message ?? {}) as Record<string, unknown>;
  if (action !== 'updateConfig') throw new Error('Invalid action');
  if (dataType !== 'ini') throw new Error('Invalid dataType');
  const allowed = aws.settings.configSenderIds.split(',').map((s) => s.trim()).filter(Boolean);
  if (!senderId || !allowed.includes(senderId)) throw new Error('Invalid sender ID');
  if (typeof data !== 'string') throw new Error('Invalid data');
  parseAwsConfig(data); // refuse an invalid config rather than break the saved one
  return { ...aws, ini: data };
}
