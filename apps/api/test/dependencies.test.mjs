import test from 'node:test';
import assert from 'node:assert/strict';
import { dependencyProbe } from '../dist/dependencies.js';

const env = {
  ORBYTE_ECHO_DATABASE_URL: 'postgresql://localhost/orbyte_echo',
  ORBYTE_ECHO_TEST_DATABASE_URL: 'postgresql://localhost/orbyte_echo_test',
  ORBYTE_ECHO_DB_PASSWORD: 'a'.repeat(48),
  ORBYTE_ECHO_REDIS_PASSWORD: 'b'.repeat(48),
  ORBYTE_ECHO_STORAGE_SECRET: 'c'.repeat(48),
  ORBYTE_ECHO_REDIS_URL: 'redis://127.0.0.1:6379',
  ORBYTE_ECHO_STORAGE_ENDPOINT: 'http://127.0.0.1:9000',
};
test('no external targets or missing credentials', () => {
  for (const overrides of [
    { ORBYTE_ECHO_DB_PASSWORD: '' },
    { ORBYTE_ECHO_REDIS_URL: 'redis://example.com:6379' },
    { ORBYTE_ECHO_STORAGE_ENDPOINT: 'http://example.com:9000' },
    { ORBYTE_ECHO_APP_ENV: 'production' },
  ]) {
    assert.throws(() => dependencyProbe({ ...env, ...overrides }), /ORBYTE_ECHO_/);
  }
});
test('readiness combines all probes and closes resources even on rejection', async () => {
  const calls = [];
  const check = dependencyProbe(env, () => ({
    database: async () => calls.push('database'),
    storage: async () => calls.push('storage'),
    redis: async () => calls.push('redis'),
    close: async () => calls.push('close'),
  }));
  assert.equal(await check(new globalThis.AbortController().signal), true);
  assert.deepEqual(calls.sort(), ['close', 'database', 'redis', 'storage']);
  const broken = dependencyProbe(env, () => ({
    database: async () => {},
    storage: async () => {},
    redis: async () => {
      throw new Error('offline');
    },
    close: async () => calls.push('closed'),
  }));
  await assert.rejects(broken(new globalThis.AbortController().signal), /offline/);
  assert.equal(calls.at(-1), 'closed');
});
test('an aborted probe does not report readiness', async () => {
  await assert.rejects(dependencyProbe(env)(globalThis.AbortSignal.abort()), {
    name: 'AbortError',
  });
});

import { Client } from 'pg';
import { Redis } from 'ioredis';
import { S3Client } from '@aws-sdk/client-s3';

test('production adapters issue bounded local probes and clean up', async (t) => {
  const calls = [];
  t.mock.method(Client.prototype, 'connect', async () => {});
  t.mock.method(Client.prototype, 'query', async (sql) => {
    assert.match(sql, /vector/);
    calls.push('query');
  });
  t.mock.method(Client.prototype, 'end', async () => calls.push('end'));
  t.mock.method(Redis.prototype, 'connect', async function () {
    assert.equal(this.options.retryStrategy(), null);
  });
  t.mock.method(Redis.prototype, 'ping', async () => calls.push('ping'));
  t.mock.method(Redis.prototype, 'disconnect', () => calls.push('disconnect'));
  t.mock.method(S3Client.prototype, 'send', async (cmd, opts) => {
    assert.equal(cmd.constructor.name, 'ListBucketsCommand');
    assert.ok(opts.abortSignal);
    calls.push('s3');
  });
  t.mock.method(S3Client.prototype, 'destroy', () => calls.push('destroy'));
  assert.equal(await dependencyProbe(env)(new globalThis.AbortController().signal), true);
  assert.deepEqual(calls.sort(), ['destroy', 'disconnect', 'end', 'ping', 'query', 's3']);
});
