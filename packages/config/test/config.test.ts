import assert from 'node:assert/strict';
import { test } from 'node:test';
import { parseEnv } from 'node:util';
import { readFileSync } from 'node:fs';
import { validateLocal } from '../src/index.ts';

const example = parseEnv(readFileSync(new URL('../../../.env.example', import.meta.url), 'utf8'));

test('example and defaults are local, fake and offline', () => {
  const config = validateLocal(example);
  assert.equal(config.providerMode, 'fake');
  assert.equal(config.liveCalls, false);
  assert.equal(config.livePayments, false);
  assert.equal(config.appEnv, 'development');
  assert.equal(
    validateLocal({
      ORBYTE_ECHO_DATABASE_URL: example.ORBYTE_ECHO_DATABASE_URL,
      ORBYTE_ECHO_TEST_DATABASE_URL: example.ORBYTE_ECHO_TEST_DATABASE_URL,
    }).providerMode,
    'fake',
  );
  assert.equal(validateLocal({ ...example, ORBYTE_ECHO_APP_ENV: 'test' }).appEnv, 'test');
});

for (const key of ['LIVE_CALLS_ENABLED', 'LIVE_PAYMENTS_ENABLED', 'PROVIDER_MODE', 'APP_ENV']) {
  test('reject unsafe ' + key + ' even in CI', () => {
    assert.throws(
      () => validateLocal({ ...example, CI: 'true', ['ORBYTE_ECHO_' + key]: 'true' }),
      new RegExp(key),
    );
  });
}

for (const url of [
  example.ORBYTE_ECHO_DATABASE_URL,
  'postgres://user:secret@localhost/orbyte_echo',
  'postgresql://127.0.0.1/%6frbyte_echo',
  'postgresql://localhost/orbyte_echo_test?dbname=orbyte_echo',
  'postgresql://example.org/orbyte_echo_test',
  'postgresql://localhost/production',
  'https://localhost/orbyte_echo_test',
  'invalid',
  '',
]) {
  test('reject unsafe database fixture ' + String(url).replace(/.*@/, ''), () => {
    assert.throws(
      () => validateLocal({ ...example, ORBYTE_ECHO_TEST_DATABASE_URL: url }),
      /ORBYTE_ECHO_TEST_DATABASE_URL/,
    );
  });
}

test('reject missing dev database and swapped test target', () => {
  assert.throws(() => validateLocal({}), /ORBYTE_ECHO_DATABASE_URL/);
  assert.throws(
    () =>
      validateLocal({
        ...example,
        ORBYTE_ECHO_DATABASE_URL: example.ORBYTE_ECHO_TEST_DATABASE_URL,
      }),
    /ORBYTE_ECHO_DATABASE_URL/,
  );
});

import { spawnSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';

for (const [key, expected] of [
  ['ORBYTE_ECHO_LIVE_CALLS_ENABLED', 0],
  ['orbyte_echo_live_calls_enabled', 1],
] as const) {
  test('CLI checks ' + key, () => {
    const result = spawnSync(process.execPath, ['packages/config/src/check.ts'], {
      cwd: fileURLToPath(new URL('../../../', import.meta.url)),
      env: { [key]: expected ? 'true' : 'false' },
      encoding: 'utf8',
    });
    assert.equal(result.status, expected, result.stderr);
    if (expected) assert.match(result.stderr, /ORBYTE_ECHO_LIVE_CALLS_ENABLED/);
  });
}
