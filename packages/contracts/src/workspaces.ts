import { roles } from './index.ts';
type Role = (typeof roles)[number];
export type AssignedRole = Exclude<Role, 'owner'>;
type Workspace = { id: string; name: string; role: Role };
type Member = { userId: string; role: Role };
type Results = {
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
const validate = {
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
