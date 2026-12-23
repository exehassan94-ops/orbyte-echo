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
