import assert from 'node:assert/strict';
import { test } from 'node:test';
import { randomUUID } from 'node:crypto';
import { listen } from '../dist/main.js';
test('workspace HTTP contract rejects untrusted fields, missing credentials and invalid roles', async (t) => {
  const seen = [];
  const app = await listen(0, undefined, undefined, async (command) => {
    seen.push(command);
    if (command.op === 'members') throw Error('private');
    if (command.op === 'accept') return 409;
    return { status: 'ok' };
  });
  t.after(() => app.close());
  const id = randomUUID(),
    member = '/' + id + '/members/' + randomUUID(),
    inv = '/' + id + '/invitations';
  const token = 'a'.repeat(43);
  async function send(method, path, body, status, bearer = token) {
    const res = await globalThis.fetch((await app.getUrl()) + '/api/v1/workspaces' + path, {
      method,
      headers: {
        authorization: 'Bearer ' + bearer,
        ...(body ? { 'content-type': 'application/json' } : {}),
      },
      body: JSON.stringify(body),
    });
    assert.equal(res.status, status, path);
    assert.equal(res.headers.get('cache-control'), 'no-store');
    assert.deepEqual(await res.json(), { status: status === 200 ? 'ok' : 'error' });
  }
  const root = '/' + id;
  const checkout = { plan: 'Basic', interval: 'month', requestId: randomUUID() };
  for (const invalid of [
    { plan: 'Other' },
    { plan: 'Premium ' },
    { interval: 'year' },
    { amount: 1 },
    { requestId: 'bad' },
    { interval: 1 },
    { plan: null },
  ])
    await send('POST', root + '/checkout', { ...checkout, ...invalid }, 400);
  assert.equal(seen.length, 0);
  await send('POST', root + '/checkout', checkout, 200);
  assert.equal(seen.at(-1).op, 'checkout');
  await send('GET', root + '/subscription', undefined, 200);
  await send('POST', root + '/entitlements', { feature: 'unknown' }, 400);
  await send('POST', root + '/entitlements', { feature: 'workflows' }, 200);
  await send('GET', root + '/dashboard', undefined, 200);
  assert.equal(seen.at(-1).op, 'dashboard');
  await send('GET', root + '/dashboard?other=1', undefined, 400);
  const profile = {
    name: 'Acme',
    industry: ' Music ',
    language: 'Hinglish',
    description: ' a\nb ',
    version: '',
  };
  for (const invalid of [
    { extra: 'extra' },
    { name: ' ' },
    { industry: '\n' },
    { industry: 'a'.repeat(101) },
    { description: ' ' },
    { description: 'x'.repeat(501) },
    { description: '\u0000' },
    { language: 'English ' },
    { version: 'bad' },
  ]) {
    await send('PATCH', root + '/profile', { ...profile, ...invalid }, 400);
  }
  await send('PATCH', root + '/profile', profile, 200);
  assert.equal(seen.at(-1).industry, 'Music');
  assert.equal(seen.at(-1).description, 'a\nb');
  await send(
    'PATCH',
    root + '/profile',
    { ...profile, version: id, description: '🌿'.repeat(500) },
    200,
  );
  for (const through of [1, '', '-1', '0', '01', '1e2', '2147483648'])
    await send('POST', root + '/notifications', { action: 'read', through }, 400);
  await send('POST', root + '/notifications', { action: 'reset', through: '1' }, 400);
  for (const action of ['read', 'clear'])
    await send('POST', root + '/notifications', { action, through: '2147483647' }, 200);
  assert.equal(seen.at(-1).op, 'updateNotifications');
  await send('GET', '', undefined, 401, 'bad');
  await send('GET', '', undefined, 200);
  const route = '/' + id + '/members/';
  for (const query of ['', '?role=unknown', '?role=sales&role=owner', '?role=sales&workspace=bad'])
    await send('GET', route + 'search' + query, undefined, 400);
  await send('GET', route + 'search?role=owner', undefined, 200);
  assert.equal(seen.at(-1).role, 'owner');
  await send('GET', route + 'export', undefined, 200);
  await send('GET', '/bad/members', undefined, 400);
  await send('GET', '/' + id + '/members', undefined, 503);
  for (const body of [
    undefined,
    [],
    { name: ' ' },
    { name: 'x'.repeat(101) },
    { name: 'ok', role: 'owner' },
    { name: 3 },
  ])
    await send('POST', '', body, 400);
  await send('POST', '', { name: ' Demo ' }, 200);
  assert.equal(seen.at(-1).name, 'Demo');
  await send('POST', inv, { email: 'bad', role: 'sales' }, 400);
  await send('POST', inv, { email: 'A@example.org', role: 'manager' }, 200);
  assert.equal(seen.at(-1).email, 'a@example.org');
  await send('POST', '/accept', { token: 'x' }, 400);
  await send('POST', '/accept', { token }, 409);
  await send('DELETE', inv, { email: 'a@example.org' }, 200);
  await send('DELETE', member, undefined, 200);
  await send('DELETE', '/' + id + '/members/bad', undefined, 400);
  for (const role of ['owner', 'none', 3]) await send('PATCH', member, { role }, 400);
  await send('PATCH', member, { role: 'administrator' }, 200);
});

test('fake webhook fails closed without a key', async (t) => {
  const app = await listen(0);
  t.after(() => app.close());
  const response = await globalThis.fetch((await app.getUrl()) + '/api/v1/webhooks/fake', {
    method: 'POST',
    headers: { 'content-type': 'application/json' },
    body: '{}',
  });
  assert.equal(response.status, 401);
});
