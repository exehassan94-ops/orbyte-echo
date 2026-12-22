import assert from 'node:assert/strict';
import { test } from 'node:test';
import { workspaces } from '../src/index.ts';
const signal = new AbortController().signal;
const bearer = 'b'.repeat(43);
const token = 'a'.repeat(43);
const id = 'ee51b7b8-055e-41e8-a7a5-142a88eff8b2';
const userId = '51a16074-af30-416a-9506-7b4e5b63f493';
const name = 'Sample';
const email = 'sample@example.test';
const workspace = { id, name, role: 'owner' };
const ok = { status: 'ok' };
test('workspace client uses the correct paths, bearer headers, methods and JSON', async (t) => {
  const requests: unknown[] = [];
  const members = [{ userId, role: 'analyst' }];
  const results = [{ workspaces: [workspace] }, workspace, { members }, ok, ok, ok, ok, ok];
  t.mock.method(globalThis, 'fetch', async (url: string, init: RequestInit) => {
    assert.equal(init.signal, signal);
    assert.equal(init.cache, 'no-store');
    assert.equal(init.redirect, 'error');
    assert.equal(init.credentials, 'omit');
    const headers = new Headers(init.headers);
    assert.equal(headers.get('Authorization'), 'Bearer ' + bearer);
    assert.equal(headers.get('Content-Type'), init.body ? 'application/json' : null);
    assert.ok(url.startsWith('/api/v1/workspaces'));
    requests.push([
      init.method,
      url.slice('/api/v1/workspaces'.length),
      init.body ? JSON.parse(String(init.body)) : null,
    ]);
    return Response.json(results.shift());
  });
  assert.deepEqual(await workspaces.list(bearer, signal), { workspaces: [workspace] });
  assert.deepEqual(await workspaces.create(bearer, { name }, signal), workspace);
  assert.deepEqual(await workspaces.members(bearer, id, signal), { members });
  assert.deepEqual(await workspaces.invite(bearer, id, { email, role: 'sales' }, signal), ok);
  await workspaces.accept(bearer, { token }, signal);
  await workspaces.remove(bearer, id, userId, signal);
  await workspaces.revoke(bearer, id, { email }, signal);
  await workspaces.changeRole(bearer, id, userId, { role: 'billing' }, signal);
  assert.deepEqual(requests, [
    ['GET', '', null],
    ['POST', '', { name }],
    ['GET', '/' + id + '/members', null],
    ['POST', '/' + id + '/invitations', { email, role: 'sales' }],
    ['POST', '/accept', { token }],
    ['DELETE', '/' + id + '/members/' + userId, null],
    ['DELETE', '/' + id + '/invitations', { email }],
    ['PATCH', '/' + id + '/members/' + userId, { role: 'billing' }],
  ]);
});
test('rejects malformed workspace records, path injection and unexpected response data', async (t) => {
  let response: unknown = null;
  let status = 200;
  t.mock.method(globalThis, 'fetch', async () => Response.json(response, { status }));
  assert.throws(() => workspaces.members(bearer, '../other', signal), /UUID/);
  for (response of [
    null,
    { workspaces: 1 },
    { workspaces: [], secret: true },
    { workspaces: [{}] },
    ...[
      { id: 'bad' },
      { name: '  ' },
      { name: 'x\ny' },
      { name: 'a'.repeat(101) },
      { role: 'fake' },
      { private: true },
    ].map((o) => ({ workspaces: [{ ...workspace, ...o }] })),
  ]) {
    await assert.rejects(workspaces.list(bearer, signal), /Invalid workspace response/);
  }
  response = { members: [{ userId, role: 'invalid' }] };
  await assert.rejects(workspaces.members(bearer, id, signal), /Invalid workspace response/);
  response = { status: 'error' };
  await assert.rejects(workspaces.accept(bearer, { token }, signal), /Invalid workspace response/);
  response = { private: token };
  for (status of [400, 401, 403, 409, 429, 503])
    await assert.rejects(workspaces.create(bearer, { name }, signal), {
      message: 'Workspace request failed',
      status,
    });
});
test('member search and export send authenticated GET requests scoped to one workspace', async (t) => {
  const urls: string[] = [];
  const members = [{ userId, role: 'owner' }];
  let response = () => Response.json({ members });
  t.mock.method(globalThis, 'fetch', async (url: string, init: RequestInit) => {
    assert.equal(init.method, 'GET');
    assert.equal(init.body, undefined);
    assert.equal(init.signal, signal);
    assert.equal(new Headers(init.headers).get('Authorization'), 'Bearer ' + bearer);
    urls.push(url);
    return response();
  });
  const base = '/api/v1/workspaces/' + id + '/members/';
  for (const role of [
    'owner',
    'administrator',
    'manager',
    'sales',
    'analyst',
    'billing',
  ] as const) {
    assert.deepEqual(await workspaces.search(bearer, id, role, signal), { members });
    assert.equal(urls.pop(), base + 'search?role=' + role);
  }
  assert.deepEqual(await workspaces.export(bearer, id, signal), { members });
  assert.equal(urls.pop(), base + 'export');
  assert.throws(
    () => workspaces.search(bearer, id, 'sales&role=owner' as 'sales', signal),
    /Invalid role/,
  );
  assert.throws(() => workspaces.export(bearer, '../other', signal), /UUID/);
  assert.deepEqual(urls, []);
  response = () => Response.json({ status: 'error' }, { status: 403 });
  await assert.rejects(workspaces.export(bearer, id, signal), { status: 403 });
  response = () => Response.json({ members: [{ userId, role: 'unknown' }] });
  await assert.rejects(
    workspaces.search(bearer, id, 'sales', signal),
    /Invalid workspace response/,
  );
});

test('dashboard reads and versioned updates use scoped requests', async (t) => {
  const profile = {
    name,
    industry: 'Design',
    description: 'Sites\nApps',
    language: 'Hindi',
    version: userId,
  };
  const item = { id: 4, message: 'Business profile updated', read: false };
  const data = { profile, notifications: [item] };
  const seen: unknown[] = [];
  let response: unknown = data;
  t.mock.method(globalThis, 'fetch', async (url: string, init: RequestInit) => {
    assert.equal(init.signal, signal);
    assert.equal(new Headers(init.headers).get('Authorization'), 'Bearer ' + bearer);
    seen.push([init.method, url, init.body]);
    return Response.json(response);
  });
  assert.deepEqual(await workspaces.dashboard(bearer, id, signal), data);
  response = ok;
  const mark = { action: 'read', through: '4' } as const;
  await workspaces.saveProfile(bearer, id, profile, signal);
  await workspaces.updateNotifications(bearer, id, mark, signal);
  const root = '/api/v1/workspaces/' + id;
  assert.deepEqual(seen, [
    ['GET', root + '/dashboard', undefined],
    ['PATCH', root + '/profile', JSON.stringify(profile)],
    ['POST', root + '/notifications', JSON.stringify(mark)],
  ]);
  response = { profile: null, notifications: [] };
  assert.deepEqual(await workspaces.dashboard(bearer, id, signal), response);
  for (response of [
    null,
    { ...data, extra: 1 },
    { ...data, notifications: 1 },
    { ...data, notifications: Array(51).fill(item) },
    { ...data, notifications: [item, item] },
    { ...data, notifications: [item, { ...item, id: 5 }] },
    ...[
      { name: ' ' },
      { industry: ' padded' },
      { description: '\ttext\u0000' },
      { description: 'a'.repeat(501) },
      { version: '' },
      { language: 'Spanish' },
      { hidden: true },
    ].map((change) => ({ ...data, profile: { ...profile, ...change } })),
    ...[
      { id: 0 },
      { id: 1.2 },
      { id: 2147483648 },
      { read: 1 },
      { message: '' },
      { message: 'm'.repeat(161) },
      { extra: 1 },
    ].map((change) => ({ ...data, notifications: [{ ...item, ...change }] })),
  ]) {
    await assert.rejects(workspaces.dashboard(bearer, id, signal), /Invalid workspace response/);
  }
});
