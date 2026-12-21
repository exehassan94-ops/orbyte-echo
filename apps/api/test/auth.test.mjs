import assert from 'node:assert/strict';
import { test } from 'node:test';
import { listen } from '../dist/main.js';
const payload = { email: 'Demo@example.org', password: 'example long phrase' };
const token = 'a'.repeat(43);
test('auth validates each request, rejects unknown fields and hides failures', async (t) => {
  const calls = [];
  const app = await listen(0, undefined, async (op, input) => {
    calls.push([op, input]);
    if (op === 'forgot') throw Error('sensitive');
    if (op === 'verify') return null;
    return { status: 'ok' };
  });
  t.after(() => app.close());
  async function post(path, body, expected, authorization = '') {
    const res = await globalThis.fetch((await app.getUrl()) + '/api/v1/auth/' + path, {
      method: 'POST',
      headers: { 'content-type': 'application/json', authorization },
      body: JSON.stringify(body),
    });
    assert.equal(res.status, expected);
    assert.equal(res.headers.get('cache-control'), 'no-store');
    assert.deepEqual(await res.json(), { status: expected === 200 ? 'ok' : 'error' });
  }
  await post('register', payload, 200);
  assert.equal(calls[0][1].email, 'demo@example.org');
  for (const bad of [
    null,
    [],
    {},
    { ...payload, privileged: true },
    { ...payload, email: 'bad' },
    { ...payload, password: 'short' },
    { ...payload, password: ' '.repeat(16) },
    { ...payload, password: 'p'.repeat(129) },
  ])
    await post('register', bad, 400);
  await post('sessions', { ...payload, otp: 'bad' }, 400);
  await post('sessions', { ...payload, otp: '123456' }, 200);
  await post('sessions', payload, 200);
  await post('verify', { token: 'bad' }, 400);
  await post('verify', { token }, 400);
  await post('verify', { token, password: payload.password }, 401);
  await post('reset', { token, password: payload.password }, 200);
  await post('logout', {}, 401);
  await post('rotate', {}, 200, 'Bearer ' + token);
  await post('forgot', { email: payload.email }, 503);
  await post('logout', {}, 200, 'Bearer ' + token);
  for (let i = 0; i < 30; i++) await post('logout', {}, i < 28 ? 200 : 429, 'Bearer ' + token);
});
