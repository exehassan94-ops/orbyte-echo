import assert from 'node:assert/strict';
import { test } from 'node:test';
import { auth } from '../src/index.ts';

const token = 'a'.repeat(43);
const password = 'x'.repeat(15);
const email = 'identity@example.test';
const signal = new AbortController().signal;

test('identity requests match closed JSON and bearer contracts', async (t) => {
  const paths: string[] = [];
  t.mock.method(globalThis, 'fetch', async (url: string, init: RequestInit) => {
    const action = url.split('/').at(-1)!;
    paths.push(url);
    assert.equal(init.method, 'POST');
    assert.equal(init.cache, 'no-store');
    assert.equal(init.redirect, 'error');
    assert.equal(init.credentials, 'omit');
    assert.equal(init.signal, signal);
    const headers = new Headers(init.headers);
    assert.equal(headers.get('Content-Type'), 'application/json');
    assert.equal(
      headers.get('Authorization'),
      ['rotate', 'logout'].includes(action) ? 'Bearer ' + token : null,
    );
    const bodies: Record<string, object> = {
      register: { email, password },
      sessions: { email, password, otp: '000001' },
      verify: { token, password },
      reset: { token, password },
      forgot: { email },
      rotate: {},
      logout: {},
    };
    assert.deepEqual(JSON.parse(String(init.body)), bodies[action]);
    return Response.json(
      ['sessions', 'rotate'].includes(action) ? { accessToken: token } : { status: 'ok' },
    );
  });
  assert.deepEqual(await auth.register({ email, password }, signal), { status: 'ok' });
  await auth.verify({ token, password }, signal);
  assert.deepEqual(await auth.sessions({ email, password, otp: '000001' }, signal), {
    accessToken: token,
  });
  await auth.rotate(token, signal);
  await auth.logout(token, signal);
  await auth.forgot({ email }, signal);
  await auth.reset({ token, password }, signal);
  assert.deepEqual(
    paths,
    ['register', 'verify', 'sessions', 'rotate', 'logout', 'forgot', 'reset'].map(
      (k) => '/api/v1/auth/' + k,
    ),
  );
});

test('identity rejects malformed responses and hides server details', async (t) => {
  let response = Response.json({ status: 'ok' });
  t.mock.method(globalThis, 'fetch', async () => response);
  for (const value of [
    null,
    'bad',
    { accessToken: 'bad' },
    { accessToken: token, extra: true },
    { status: 'ok' },
  ]) {
    response = Response.json(value);
    await assert.rejects(auth.sessions({ email, password }, signal), /Invalid identity response/);
  }
  response = Response.json({ status: 'bad' });
  await assert.rejects(auth.logout(token, signal), /Invalid identity response/);
  for (const status of [400, 401, 429, 503]) {
    response = Response.json({ status: 'error', privateDetail: token }, { status });
    await assert.rejects(auth.forgot({ email }, signal), {
      message: 'Identity request failed',
      status,
    });
  }
});
