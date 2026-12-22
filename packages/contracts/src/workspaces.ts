import { roles } from './index.ts';
type Role = (typeof roles)[number];
export type AssignedRole = Exclude<Role, 'owner'>;
type Workspace = { id: string; name: string; role: Role };
type Member = { userId: string; role: Role };
type Dashboard = {
  profile: null | {
    name: string;
    industry: string;
    description: string;
    language: string;
    version: string;
  };
  notifications: { id: number; message: string; read: boolean }[];
};
type FakeReceipt = {
  memberLimit: number;
  plan: 'Basic' | 'Premium';
  version: number;
  amountPaise: number;
  interval: 'month';
  simulated: true;
  endsAt: string;
};

type Invoice = Pick<FakeReceipt, 'plan' | 'amountPaise' | 'version' | 'endsAt'> & {
  invoiceId: string;
  startsAt: string;
  minutes: number;
  state: 'paid' | 'expired' | 'renewed' | 'cancelled' | 'refunded' | 'grace';
};
type Results = {
  Invoices: { invoices: Invoice[] };
  FakeReceipt: FakeReceipt;
  Subscription: { members: number; subscription: FakeReceipt | null };
  Dashboard: Dashboard;
  Workspace: Workspace;
  WorkspaceList: { workspaces: Workspace[] };
  MemberList: { members: Member[] };
  Accepted: { status: 'ok' };
};
function isUuid(value: unknown) {
  return typeof value === 'string' && /^[a-f0-9]{8}-(?:[a-f0-9]{4}-){3}[a-f0-9]{12}$/i.test(value);
}
export function uuid(value: string) {
  if (!isUuid(value)) throw new Error('Invalid UUID');
  return value;
}
function closed(value: unknown, size: number): value is Record<string, unknown> {
  return value !== null && typeof value === 'object' && Object.keys(value).length === size;
}
function validRole(value: unknown) {
  return roles.some((role) => role === value);
}
export function roleQuery(role: Role) {
  if (!validRole(role)) throw new Error('Invalid role');
  return '?role=' + encodeURIComponent(role);
}
function validWorkspace(value: unknown) {
  return (
    closed(value, 3) &&
    isUuid(value.id) &&
    validRole(value.role) &&
    typeof value.name === 'string' &&
    !/[\p{Cc}\p{Cs}]/u.test(value.name) &&
    value.name === value.name.trim() &&
    value.name.length > 0 &&
    [...value.name].length <= 100
  );
}
function validMember(value: unknown) {
  return closed(value, 2) && isUuid(value.userId) && validRole(value.role);
}
function validText(value: unknown, limit: number, multiline = false) {
  if (typeof value !== 'string' || !value || value !== value.trim() || [...value].length > limit)
    return false;
  return !/[\p{Cc}\p{Cs}]/u.test(multiline ? value.replace(/[\r\n]/g, '') : value);
}
function validDashboard(value: unknown) {
  if (!closed(value, 2)) return false;
  const { profile, notifications } = value;
  if (
    profile !== null &&
    !(
      closed(profile, 5) &&
      isUuid(profile.version) &&
      validText(profile.name, 100) &&
      validText(profile.industry, 100) &&
      validText(profile.description, 500, true) &&
      ['English', 'Hindi', 'Hinglish'].includes(profile.language as string)
    )
  )
    return false;
  if (!Array.isArray(notifications) || notifications.length > 50) return false;
  let previous = 2147483648;
  for (const item of notifications) {
    if (
      !closed(item, 3) ||
      typeof item.id !== 'number' ||
      !Number.isInteger(item.id) ||
      item.id <= 0 ||
      item.id >= previous ||
      !validText(item.message, 160) ||
      typeof item.read !== 'boolean'
    )
      return false;
    previous = item.id;
  }
  return true;
}
function validReceipt(value: unknown) {
  return (
    closed(value, 7) &&
    typeof value.memberLimit === 'number' &&
    Number.isSafeInteger(value.memberLimit) &&
    value.memberLimit > 0 &&
    value.simulated === true &&
    value.interval === 'month' &&
    typeof value.version === 'number' &&
    Number.isSafeInteger(value.version) &&
    value.version > 0 &&
    typeof value.endsAt === 'string' &&
    Number.isFinite(Date.parse(value.endsAt)) &&
    new Date(value.endsAt).toISOString() === value.endsAt &&
    ((value.plan === 'Basic' && value.amountPaise === 39900) ||
      (value.plan === 'Premium' && value.amountPaise === 59900))
  );
}

function validInvoice(v: unknown) {
  return (
    closed(v, 8) &&
    isUuid(v.invoiceId) &&
    typeof v.state === 'string' &&
    ['paid', 'expired', 'renewed', 'cancelled', 'refunded', 'grace'].includes(v.state) &&
    typeof v.startsAt === 'string' &&
    Number.isFinite(Date.parse(v.startsAt)) &&
    new Date(v.startsAt).toISOString() === v.startsAt &&
    typeof v.endsAt === 'string' &&
    v.startsAt < v.endsAt &&
    validReceipt({
      plan: v.plan,
      amountPaise: v.amountPaise,
      version: v.version,
      memberLimit: v.minutes,
      endsAt: v.endsAt,
      simulated: true,
      interval: 'month',
    })
  );
}
const validate = {
  Invoices: (value: unknown) =>
    closed(value, 1) && Array.isArray(value.invoices) && value.invoices.every(validInvoice),
  FakeReceipt: validReceipt,
  Subscription: (value: unknown) =>
    closed(value, 2) &&
    typeof value.members === 'number' &&
    Number.isSafeInteger(value.members) &&
    value.members > 0 &&
    (value.subscription === null || validReceipt(value.subscription)),
  Dashboard: validDashboard,
  Workspace: validWorkspace,
  WorkspaceList: (data: unknown) =>
    closed(data, 1) && Array.isArray(data.workspaces) && data.workspaces.every(validWorkspace),
  MemberList: (data: unknown) =>
    closed(data, 1) && Array.isArray(data.members) && data.members.every(validMember),
  Accepted: (data: unknown) => closed(data, 1) && data.status === 'ok',
};
export async function requestWorkspace<K extends keyof Results>(
  method: string,
  path: string,
  bearer: string,
  signal: AbortSignal,
  result: K,
  body?: object,
): Promise<Results[K]> {
  const response = await fetch(path, {
    method,
    signal,
    cache: 'no-store',
    credentials: 'omit',
    redirect: 'error',
    headers: {
      Authorization: 'Bearer ' + bearer,
      ...(body ? { 'Content-Type': 'application/json' } : {}),
    },
    ...(body ? { body: JSON.stringify(body) } : {}),
  });
  if (response.status !== 200)
    throw Object.assign(new Error('Workspace request failed'), { status: response.status });
  const data: unknown = await response.json();
  if (!validate[result](data)) throw new Error('Invalid workspace response');
  return data as Results[K];
}
