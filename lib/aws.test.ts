import { describe, expect, it } from 'vitest';
import { acceptExternalConfig, allRoles, currentRole, DEFAULT_AWS, tabGroupColor, consoleRegion, displayName, isAwsConsole, parseAwsConfig, redirectUri, switchRoleUrl, targetRoles, type ConsoleUser } from './aws';

// Examples from the AWS Extend Switch Roles README.
const set = parseAwsConfig(`
[profile marketingadmin]
role_arn = arn:aws:iam::123456789012:role/marketingadmin
color = ffaaee

[organization1]
aws_account_id = 000011112222
aws_account_alias = your-account-alias ; If your account is aliased

[Org1-Account1-Role1]
role_arn = arn:aws:iam::123456789012:role/Role1
source_profile = organization1

[Org1-Account2-Role2]
aws_account_id = 210987654321
role_name = Role2
source_profile = organization1
region = eu-west-1

[Org2-BaseAccount]
aws_account_id = 222200000000
target_role_name = Developer
target_region = ap-northeast-1

[Org2-Account1-Developer]
aws_account_id = 222200001111
source_profile = Org2-BaseAccount

[Org3-BaseAccount]
aws_account_id = 333300000000
role_name = admins

[Org3-Account1-Role1]
aws_account_id = 333300001111
role_name = Role1
source_profile = Org3-BaseAccount
`);

const user = (account: string, login = 'me'): ConsoleUser => ({ loginDisplayNameAccount: account, loginDisplayNameUser: login });
const names = (u: ConsoleUser, matching = false) => targetRoles(set, u, matching).map((r) => r.name);

describe('targetRoles', () => {
  it('offers singles plus the targets of the logged-in base account', () => {
    expect(names(user('0000-1111-2222'))).toEqual(['marketingadmin', 'Org1-Account1-Role1', 'Org1-Account2-Role2']);
    expect(names(user('your-account-alias'))).toEqual(['marketingadmin', 'Org1-Account1-Role1', 'Org1-Account2-Role2']);
    expect(names(user('999999999999'))).toEqual(['marketingadmin']);
  });
  it('applies target_role_name and target_region of the base account', () => {
    const [, dev] = targetRoles(set, user('222200000000'), false);
    expect(dev).toMatchObject({ role_name: 'Developer', region: 'ap-northeast-1' });
  });
  it('requires the login role when the base account sets role_name, SSO permission sets included', () => {
    expect(names(user('333300000000', 'other/me'))).toEqual(['marketingadmin']);
    expect(names(user('333300000000', 'AWSReservedSSO_admins_0123abcd/me'))).toEqual(['marketingadmin', 'Org3-Account1-Role1']);
  });
  it('shows only matching roles if asked', () => {
    expect(names(user('000011112222', 'Role2/me'), true)).toEqual(['marketingadmin', 'Org1-Account2-Role2']);
  });
});

it('allRoles lists every role with base defaults', () => {
  expect(allRoles(set).map((r) => `${r.name}:${r.role_name}`)).toEqual([
    'marketingadmin:marketingadmin',
    'Org1-Account1-Role1:Role1',
    'Org1-Account2-Role2:Role2',
    'Org2-Account1-Developer:Developer',
    'Org3-Account1-Role1:Role1',
  ]);
});

it('reports config errors with their line', () => {
  expect(() => parseAwsConfig('[a]\nrole_name = x')).toThrow(/L1 .*account ID/);
  expect(() => parseAwsConfig('[a]\naws_account_id = 1\nsource_profile = nope')).toThrow(/nope/);
});

describe('console pages', () => {
  it('recognizes AWS consoles only', () => {
    expect(isAwsConsole('https://eu-west-1.console.aws.amazon.com/ec2/home?region=eu-west-1')).toBe(true);
    expect(isAwsConsole('https://console.amazonaws.cn/')).toBe(true);
    expect(isAwsConsole('https://aws.amazon.com.evil.com/')).toBe(false);
    expect(isAwsConsole('chrome://newtab')).toBe(false);
  });
  it('finds the region and whether the host is regional', () => {
    expect(consoleRegion('https://eu-west-1.console.aws.amazon.com/ec2/home?region=eu-west-1')).toEqual({ region: 'eu-west-1', isLocal: true });
    expect(consoleRegion('https://console.aws.amazon.com/ec2/home?region=us-east-1')).toEqual({ region: 'us-east-1', isLocal: true });
    expect(consoleRegion('https://console.aws.amazon.com/ec2/home?region=eu-west-1')).toEqual({ region: 'eu-west-1', isLocal: false });
  });
  it('redirects to the role region', () => {
    const [, , role2] = targetRoles(set, user('000011112222'), false);
    const url = 'https://console.aws.amazon.com/s3/home?region=us-east-1';
    expect(decodeURIComponent(redirectUri(url, role2!))).toBe('https://console.aws.amazon.com/s3/home?region=eu-west-1');
    expect(decodeURIComponent(redirectUri('https://console.aws.amazon.com/iam/home', role2!))).toBe('https://console.aws.amazon.com/iam/home');
  });
});

it('builds display names and the switch-role page url', () => {
  const role = { name: 'x'.repeat(70), aws_account_id: '123456789012', role_name: 'Admin', color: 'ff0000' };
  expect(displayName(role, false)).toBe('x'.repeat(46) + '…  |  123456789012');
  expect(displayName(role, false)).toHaveLength(64);
  expect(displayName({ ...role, name: 'prod' }, true)).toBe('prod');
  expect(switchRoleUrl({ ...role, name: 'prod' }, true)).toBe('https://signin.aws.amazon.com/switchrole?account=123456789012&roleName=Admin&displayName=prod&color=ff0000');
});

it('maps role colors to the closest tab group color', () => {
  expect(tabGroupColor('ff0000')).toBe('red');
  expect(tabGroupColor('f59e0b')).toBe('orange');
  expect(tabGroupColor('00aa00')).toBe('green');
  expect(tabGroupColor('22c55e')).toBe('grey'); // tie with green: the first one wins, as in the original
  expect(tabGroupColor(undefined)).toBe('grey');
  expect(tabGroupColor('nope')).toBe('grey');
});

describe('acceptExternalConfig', () => {
  const aws = { ...DEFAULT_AWS, settings: { ...DEFAULT_AWS.settings, configSenderIds: 'abc, def' } };
  const msg = { action: 'updateConfig', dataType: 'ini', data: '[p]\naws_account_id = 1\nrole_name = r' };
  it('saves a valid config from an allowed sender', () => {
    expect(acceptExternalConfig(msg, 'def', aws).ini).toBe(msg.data);
  });
  it('refuses unknown senders, other messages and invalid configs', () => {
    expect(() => acceptExternalConfig(msg, 'xyz', aws)).toThrow('Invalid sender ID');
    expect(() => acceptExternalConfig(msg, 'abc', DEFAULT_AWS)).toThrow('Invalid sender ID');
    expect(() => acceptExternalConfig({ ...msg, action: 'other' }, 'abc', aws)).toThrow('Invalid action');
    expect(() => acceptExternalConfig({ ...msg, data: '[p]\nrole_name = r' }, 'abc', aws)).toThrow(/account ID/);
  });
});

describe('currentRole', () => {
  const roles = allRoles(set);
  const on = (account: string, role: string) => currentRole(roles, { ...user('0000-1111-2222'), roleDisplayNameAccount: account, roleDisplayNameUser: role });
  it('finds the role switched to by account, then by role name if the account has several', () => {
    expect(on('2109-8765-4321', 'whatever')?.name).toBe('Org1-Account2-Role2');
    expect(on('1234-5678-9012', 'Role1')?.name).toBe('Org1-Account1-Role1');
    expect(on('1234-5678-9012', 'marketingadmin')?.name).toBe('marketingadmin');
  });
  it('finds none on the base account or an unknown one', () => {
    expect(currentRole(roles, user('0000-1111-2222'))).toBeUndefined();
    expect(on('9999-9999-9999', 'x')).toBeUndefined();
  });
});
