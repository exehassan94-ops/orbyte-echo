import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import { randomBytes } from 'node:crypto';
import { readFileSync } from 'node:fs';
import { createRequire } from 'node:module';
import { env as processEnv, execPath } from 'node:process';
import { test } from 'node:test';
import { URL } from 'node:url';
import { parseEnv } from 'node:util';
import { validateLocal } from '../packages/config/src/index.ts';
import { run } from '../packages/database/src/cli.ts';
import { fakeSales } from '../packages/providers/src/index.ts';

const env = parseEnv(readFileSync(new URL('../.env.example', import.meta.url), 'utf8'));
const requireDatabase = createRequire(
  new URL('../packages/database/package.json', import.meta.url),
);
const { Client } = requireDatabase('pg');

test('example configuration keeps calls and payments simulated', async () => {
  const settings = validateLocal(env);
  assert.equal(settings.providerMode, 'fake');
  assert.equal(settings.liveCalls, false);
  assert.equal(settings.livePayments, false);
  assert.equal(await fakeSales.draftFollowUp(), 'Simulated sales follow-up');
});

for (const [key, value] of Object.entries({
  ORBYTE_ECHO_LIVE_CALLS_ENABLED: 'true',
  ORBYTE_ECHO_LIVE_PAYMENTS_ENABLED: 'true',
  ORBYTE_ECHO_PROVIDER_MODE: 'live',
  ORBYTE_ECHO_APP_ENV: 'production',
  ORBYTE_ECHO_TEST_DATABASE_URL: env.ORBYTE_ECHO_DATABASE_URL,
})) {
  test('reject unsafe ' + key + ' before seed connects', async (t) => {
    const connect = t.mock.method(Client.prototype, 'connect', async () =>
      assert.fail('unexpected connection'),
    );
    await assert.rejects(run('seed', { ...env, [key]: value }), new RegExp(key));
    assert.equal(connect.mock.callCount(), 0);
  });
}

test('a development database marker prevents seed writes and closes the client', async (t) => {
  t.mock.method(Client.prototype, 'connect', async () => {});
  const end = t.mock.method(Client.prototype, 'end', async () => {});
  const query = t.mock.method(Client.prototype, 'query', async (sql) => {
    assert.match(sql, /^SELECT .*echo_bootstrap.echo_local_marker$/);
    return { rows: [{ target: 'orbyte_echo' }] };
  });
  await assert.rejects(
    run('seed', { ...env, ORBYTE_ECHO_DB_PASSWORD: randomBytes(24).toString('hex') }),
    /Invalid local database marker/,
  );
  assert.equal(query.mock.callCount(), 1);
  assert.equal(end.mock.callCount(), 1);
});

test('worker rejects cross-workspace payloads and preserves replay keys', () => {
  // Reuse the worker suite in isolation because module mocks require a Node startup flag.
  const output = execFileSync(
    execPath,
    ['--experimental-test-module-mocks', '--test', '--test-reporter=tap', 'test/sample.test.mjs'],
    {
      env: { ...processEnv, NODE_TEST_CONTEXT: undefined },
      cwd: new URL('../apps/workers/', import.meta.url),
      encoding: 'utf8',
    },
  );
  assert.match(output, /^ok \d+ - rejects cross-workspace payload and cleans up$/m);
  assert.match(
    output,
    /^ok \d+ - uses the same SQL effect key on repeated delivery and closes resources$/m,
  );
});

test('monthly plan gates deny unsupported features, expired access and over-quota additions', async () => {
  const { canAdd, canUse } = await import('../apps/api/dist/quotas.js');
  const { plans } = await import('../apps/web/app/plans.ts');
  for (const plan of plans) {
    for (const resource of ['members', 'assistants', 'leads', 'campaigns']) {
      const limit = plan[resource];
      for (const [used, allow] of [
        [0, true],
        [limit - 1, true],
        [limit, false],
        [limit + 1, false],
        [-1, false],
        [NaN, false],
        [0.1, false],
      ])
        assert.equal(canAdd(plan, resource, used), allow);
      assert.equal(canAdd(plan, resource, limit - 1, 2), false);
      for (const amount of [0, -1, Infinity, 1.1])
        assert.equal(canAdd(plan, resource, 0, amount), false);
    }
    for (const feature of ['advancedReporting', 'workflows', 'whatsapp', 'api', 'webhooks']) {
      assert.equal(canUse(plan, feature), plan.name === 'Premium');
      assert.equal(canUse(null, feature), false);
    }
    for (const feature of ['crm', 'discovery', 'hinglish', 'calendar', 'email', 'csv'])
      assert.equal(canUse(plan, feature), true);
    assert.equal(canUse(plan, 'unknown'), false);
    assert.equal(canAdd(plan, 'unknown', 0), false);
  }
  assert.equal(canAdd(null, 'members', 0), false);
});
