import assert from 'node:assert/strict';
import { URL } from 'node:url';
import childProcess from 'node:child_process';
import { existsSync } from 'node:fs';
import { test } from 'node:test';
import { randomBytes } from 'node:crypto';
import { readFileSync } from 'node:fs';
import { parseEnv } from 'node:util';
import { connectLocal, workspaceIds } from '../src/index.ts';
import { run } from '../src/cli.ts';
import { Client } from 'pg';

test('invoke installed Prisma without credential arguments and stop on failure', async (t) => {
  stub(t, async function () {
    return { rows: [{ target: this.database }] };
  });
  const paths = [];
  t.mock.method(childProcess, 'spawnSync', (_, args, options) => {
    assert.ok(existsSync(args[0]));
    assert.deepEqual(args.slice(1), ['migrate', 'deploy', '--schema', 'prisma/schema.prisma']);
    paths.push(new URL(options.env.ORBYTE_ECHO_MIGRATION_URL).pathname);
    return { status: paths.length === 1 ? 0 : 1 };
  });
  await assert.rejects(run('migrate', env), /Prisma deployment failed/);
  assert.deepEqual(paths, ['/orbyte_echo', '/orbyte_echo_test']);
});

const env = {
  ...parseEnv(readFileSync(new URL('../../../.env.example', import.meta.url), 'utf8')),
  ORBYTE_ECHO_WORKER_PASSWORD: randomBytes(24).toString('hex'),
  ORBYTE_ECHO_IDENTITY_PASSWORD: randomBytes(24).toString('hex'),
  ORBYTE_ECHO_DB_PASSWORD: randomBytes(24).toString('hex'),
};

function stub(t, query) {
  const connect = t.mock.method(Client.prototype, 'connect', async () => {});
  const end = t.mock.method(Client.prototype, 'end', async () => {});
  t.mock.method(Client.prototype, 'query', query);
  return { connect, end };
}

test('refuse invalid commands, live targets and unsafe settings before connecting', async (t) => {
  const { connect } = stub(t, async () => ({ rows: [] }));
  for (const setting of [
    { NODE_ENV: 'production' },
    { ORBYTE_ECHO_APP_ENV: 'production' },
    { ORBYTE_ECHO_DB_PASSWORD: '' },
    { ORBYTE_ECHO_DB_PASSWORD: 'short' },
    { ORBYTE_ECHO_TEST_DATABASE_URL: env.ORBYTE_ECHO_DATABASE_URL },
    { ORBYTE_ECHO_DATABASE_URL: 'postgresql://external.host/orbyte_echo' },
    { ORBYTE_ECHO_LIVE_CALLS_ENABLED: 'true' },
    { orbyte_echo_app_env: 'production' },
  ]) {
    for (const command of ['seed', 'migrate'])
      await assert.rejects(run(command, { ...env, ...setting }));
  }
  await assert.rejects(run('reset', env));
  await assert.rejects(connectLocal('unknown', env));
  assert.equal(connect.mock.callCount(), 0);
});

test('mismatch, missing marker or unexpected marker count close the connection', async (t) => {
  let rows = [];
  const { end } = stub(t, async () => ({ rows }));
  for (const result of [
    [],
    [{ target: 'other' }],
    [{ target: 'orbyte_echo_test' }, { target: 'other' }],
  ]) {
    rows = result;
    await assert.rejects(run('seed', env), /marker/);
  }
  assert.equal(end.mock.callCount(), 3);
});

test('seed uses one parameterized statement on the verified test connection', async (t) => {
  const { end } = stub(t, async (sql, values) => {
    if (sql.includes('echo_local_marker')) return { rows: [{ target: 'orbyte_echo_test' }] };
    assert.match(sql, /INSERT INTO public.workspaces/);
    assert.match(sql, /ON CONFLICT/);
    assert.deepEqual(values, workspaceIds);
    return { rowCount: 2 };
  });
  await run('seed', env);
  assert.equal(end.mock.callCount(), 1);
});

test('migration checks both markers before invoking deploy for each database', async (t) => {
  const { end } = stub(t, async function (sql) {
    assert.equal(sql.includes(env.ORBYTE_ECHO_IDENTITY_PASSWORD), false);
    if (sql.includes('provision_identity')) {
      assert.deepEqual(deployed, ['/orbyte_echo', '/orbyte_echo_test']);
      assert.match(sql, /provision_worker/);
      assert.equal(sql.includes(env.ORBYTE_ECHO_WORKER_PASSWORD), false);
      assert.deepEqual(arguments[1], [
        env.ORBYTE_ECHO_IDENTITY_PASSWORD,
        env.ORBYTE_ECHO_WORKER_PASSWORD,
      ]);
      return { rows: [] };
    }
    assert.match(sql, /current_database|log_parameter_max_length/);
    return { rows: [{ target: this.database }] };
  });
  const deployed = [];
  await run('migrate', env, (url) => deployed.push(new URL(url).pathname));
  assert.deepEqual(deployed, ['/orbyte_echo', '/orbyte_echo_test']);
  assert.equal(end.mock.callCount(), 3);
});

test('no migration if either marker is wrong', async (t) => {
  const { end } = stub(t, async () => ({ rows: [{ target: 'orbyte_echo' }] }));
  const deploy = t.mock.fn();
  await assert.rejects(run('migrate', env, deploy), /marker/);
  assert.equal(deploy.mock.callCount(), 0);
  assert.equal(end.mock.callCount(), 2);
});

test('reject unsafe identity passwords before touching the cluster', async (t) => {
  const { connect } = stub(t, async () => ({ rows: [] }));
  for (const password of ['', 'a'.repeat(47), 'A'.repeat(48), env.ORBYTE_ECHO_DB_PASSWORD]) {
    await assert.rejects(
      run('migrate', { ...env, ORBYTE_ECHO_IDENTITY_PASSWORD: password }),
      /Invalid ORBYTE_ECHO_IDENTITY_PASSWORD/,
    );
  }
  assert.equal(connect.mock.callCount(), 0);
});

test('redact provisioning failures and disconnect after both deployments', async (t) => {
  const { end } = stub(t, async function (sql) {
    if (sql.includes('provision_identity')) throw new Error(env.ORBYTE_ECHO_IDENTITY_PASSWORD);
    return { rows: [{ target: this.database }] };
  });
  await assert.rejects(
    run('migrate', env, () => {}),
    { message: 'Local identity provisioning failed' },
  );
  assert.equal(end.mock.callCount(), 3);
});

test('reject invalid and reused worker passwords before migration', async (t) => {
  const { connect } = stub(t, async () => ({ rows: [] }));
  for (const password of [
    '',
    'x'.repeat(48),
    env.ORBYTE_ECHO_IDENTITY_PASSWORD,
    env.ORBYTE_ECHO_DB_PASSWORD,
  ]) {
    await assert.rejects(
      run('migrate', { ...env, ORBYTE_ECHO_WORKER_PASSWORD: password }),
      /Invalid ORBYTE_ECHO_WORKER_PASSWORD/,
    );
  }
  assert.equal(connect.mock.callCount(), 0);
});

test('dashboard storage deploys restricted policies without destructive schema changes', () => {
  const migration = readFileSync(
    new URL('../prisma/migrations/202612220001_dashboard/migration.sql', import.meta.url),
    'utf8',
  );
  for (const table of ['workspace_profiles', 'workspace_notifications', 'notification_state']) {
    assert.ok(migration.includes('ALTER TABLE public.' + table + ' ENABLE ROW LEVEL SECURITY'));
  }
  assert.doesNotMatch(migration, /\b(DROP|TRUNCATE|DISABLE)\b/i);
});
