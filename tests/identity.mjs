import { Buffer } from 'node:buffer';
import { mkdtemp, readFile, readdir, rm } from 'node:fs/promises';
import { join } from 'node:path';
import { tmpdir } from 'node:os';
import assert from 'node:assert/strict';
import { randomBytes, createHmac } from 'node:crypto';
import { listen } from '../apps/api/dist/main.js';
import { identity, localMailbox } from '../apps/api/dist/identity.js';

export async function exerciseAuth(db, env) {
  assert.throws(() => identity({ ...env, ORBYTE_ECHO_SESSION_SECRET: '' }), /env:init/);
  const dir = await mkdtemp(join(tmpdir(), 'echo-mail-'));
  try {
    const message = { kind: 'verify', email: 'a@example.org', token: 'synthetic' };
    await localMailbox(dir)(message);
    assert.deepEqual(
      JSON.parse(await readFile(join(dir, (await readdir(dir))[0]), 'utf8')),
      message,
    );
  } finally {
    await rm(dir, { recursive: true });
  }
  const messages = [];
  const app = await listen(
    0,
    undefined,
    identity(env, async (msg) => {
      messages.push(msg);
    }),
  );
  const base = await app.getUrl();
  const email = 'user@example.org';
  const user = { email, password: 'first demo phrase' };
  const changed = { email, password: 'next demo phrase' };
  async function post(path, body, bearer = '') {
    const response = await globalThis.fetch(base + '/api/v1/auth/' + path, {
      method: 'POST',
      headers: { 'content-type': 'application/json', authorization: 'Bearer ' + bearer },
      body: JSON.stringify(body),
    });
    const data = await response.json();
    if (response.status !== 200) assert.deepEqual(data, { status: 'error' });
    else if ('accessToken' in data) assert.match(data.accessToken, /^[\w-]{43}$/);
    else assert.deepEqual(data, { status: 'ok' });
    return { status: response.status, token: data.accessToken };
  }
  async function expect(path, body, status = 200, bearer) {
    const result = await post(path, body, bearer);
    assert.equal(result.status, status, path);
    return result.token;
  }
  try {
    await expect('sessions', user, 401);
    await expect('register', user);
    const first = messages[0].token;
    await expect('sessions', user, 401);
    await expect('register', user);
    await expect('verify', { token: first, password: user.password }, 401);
    const verification = { token: messages.at(-1).token, password: user.password };
    await expect('verify', { ...verification, password: changed.password }, 401);
    await expect('verify', verification);
    await expect('verify', verification, 401);
    await expect('register', changed);
    assert.equal(messages.length, 2);
    await expect('sessions', changed, 401);
    const old = await expect('sessions', user);
    const race = await Promise.all([post('rotate', {}, old), post('rotate', {}, old)]);
    assert.deepEqual(race.map((x) => x.status).sort(), [200, 401]);
    const fresh = race.find((x) => x.status === 200).token;
    assert.notEqual(fresh, old);
    await expect('logout', {}, 200, fresh);
    await expect('rotate', {}, 401, fresh);
    const live = await expect('sessions', user);
    await expect('forgot', { email: 'other@example.org' });
    assert.equal(messages.length, 2);
    await expect('forgot', { email });
    const reset = () => ({ token: messages.at(-1).token, password: changed.password });
    await expect('verify', { token: reset().token, password: user.password }, 401);
    await db.query("UPDATE auth_tokens SET expires_at=now()-interval '1 hour' WHERE kind='reset'");
    await expect('reset', reset(), 401);
    await expect('forgot', { email });
    const results = await Promise.all([post('reset', reset()), post('reset', reset())]);
    assert.deepEqual(results.map((x) => x.status).sort(), [200, 401]);
    await expect('rotate', {}, 401, live);
    await expect('sessions', user, 401);
    const expiring = await expect('sessions', changed);
    await db.query("UPDATE auth_tokens SET expires_at=now()-interval '1 second'");
    await expect('rotate', {}, 401, expiring);
    const seed = randomBytes(20);
    await db.query('UPDATE auth_users SET privileged=true,mfa_secret=$1', [seed]);
    await expect('sessions', changed, 401);
    const counter = Buffer.alloc(8);
    counter.writeBigUInt64BE(BigInt(Math.floor(Date.now() / 30000)));
    const mac = createHmac('sha1', seed).update(counter).digest();
    const otp = String((mac.readUInt32BE(mac[19] & 15) & 0x7fffffff) % 1000000).padStart(6, '0');
    const privileged = { ...changed, otp };
    const parallel = await Promise.all([
      post('sessions', privileged),
      post('sessions', privileged),
    ]);
    assert.deepEqual(parallel.map((x) => x.status).sort(), [200, 401]);
    await expect('sessions', privileged, 401);
    await db.query('BEGIN; SET LOCAL ROLE echo_identity');
    try {
      await assert.rejects(db.query('UPDATE auth_users SET privileged=false'), { code: '42501' });
    } finally {
      await db.query('ROLLBACK');
    }
  } finally {
    await app.close();
  }
}
