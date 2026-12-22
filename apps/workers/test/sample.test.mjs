import { test, mock } from 'node:test';
import assert from 'node:assert/strict';

const input = {
  redisUrl: 'redis://user:test%21@localhost:6380/0',
  databaseUrl: 'postgresql://localhost/orbyte_echo_test',
  workspaceId: '11111111-1111-1111-1111-111111111111',
  jobId: '22222222-2222-2222-2222-222222222222',
};

const effects = [];
const closed = [];
let processJob;
let corrupt = false;
let offline = false;

class Resource {
  constructor(name, { connection }) {
    assert.ok(name.includes(input.workspaceId));
    assert.equal(connection.password, 'test!');
    assert.equal(connection.port, offline ? 6379 : 6380);
    assert.equal(connection.retryStrategy(), null);
  }
  on(event, handler) {
    assert.equal(event, 'error');
    if (offline) handler();
  }
  async close() {
    closed.push(this.constructor.name);
  }
}
class QueueEvents extends Resource {
  async waitUntilReady() {}
}
class Worker extends Resource {
  constructor(name, process, options) {
    super(name, options);
    processJob = process;
  }
}
class Queue extends Resource {
  async add(name, data, opts) {
    assert.ok(opts.attempts > 1);
    assert.deepEqual(data, { workspaceId: input.workspaceId, jobId: input.jobId });
    const payload = corrupt ? { ...data, workspaceId: input.jobId } : data;
    return { waitUntilFinished: async () => processJob({ name, data: payload, id: opts.jobId }) };
  }
  async obliterate() {
    closed.push('removed');
  }
}
class Client {
  async connect() {}
  scoped = false;
  restricted = false;
  async query(sql, values) {
    if (sql === 'BEGIN; SET LOCAL ROLE echo_worker') {
      this.restricted = true;
      return;
    }
    if (sql === "SELECT set_config('echo.workspace_id',$1,true)") {
      assert.equal(this.restricted, true);
      assert.deepEqual(values, [input.workspaceId]);
      this.scoped = true;
      return;
    }
    assert.equal(this.scoped, true);
    if (sql === 'COMMIT') return;
    assert.match(sql, /on conflict\s*\(workspace_id, job_id\) do nothing/i);
    effects.push(values);
  }
  async end() {
    closed.push('postgres');
  }
}
mock.module('bullmq', { exports: { Worker, Queue, QueueEvents } });
mock.module('pg', { exports: { Client } });
const { runSample } = await import('../src/index.ts');

test('uses the same SQL effect key on repeated delivery and closes resources', async () => {
  for (let i = 0; i < 2; i++) await runSample(input);
  const effect = [input.workspaceId, input.jobId, 'Simulated sales follow-up'];
  assert.deepEqual(effects, [effect, effect]);
  assert.equal(closed.length, 10);
});
test('rejects cross-workspace payload and cleans up', async () => {
  corrupt = true;
  const count = closed.length;
  await assert.rejects(runSample(input), /payload/);
  assert.equal(closed.length - count, 4);
  assert.equal(effects.length, 2);
});
test('rejects invalid IDs before opening resources', async () => {
  await assert.rejects(runSample({ ...input, jobId: '*' }), /UUID/);
});

test('rejects unsupported Redis databases', async () => {
  await assert.rejects(runSample({ ...input, redisUrl: 'redis://localhost/1' }), /database 0/);
});

test('Redis connection errors propagate', async () => {
  offline = true;
  await assert.rejects(
    runSample({ ...input, redisUrl: input.redisUrl.replace(':6380', '') }),
    /queue unavailable/,
  );
});

test('reject external endpoints, production databases and database option overrides', async () => {
  for (const overrides of [
    { databaseUrl: 'postgresql://localhost/production' },
    { databaseUrl: 'postgresql://example.org/orbyte_echo_test' },
    { databaseUrl: 'postgresql://localhost/orbyte_echo_test?host=example.org' },
    { redisUrl: 'redis://example.org/0' },
  ])
    await assert.rejects(runSample({ ...input, ...overrides }), /local/);
});

test('wallet sweep rolls back one failed workspace, continues and safely retries', async (t) => {
  const { reconcile } = await import('../src/reconcile.ts');
  const env = { ORBYTE_ECHO_APP_ENV: 'test', ORBYTE_ECHO_WORKER_PASSWORD: 'a'.repeat(48) };
  await assert.rejects(reconcile({}), /credentials/);
  await assert.rejects(reconcile({ ...env, ORBYTE_ECHO_WORKER_PASSWORD: 'x' }), /credentials/);
  const seen = [];
  let fail = true;
  t.mock.method(Client.prototype, 'query', async (sql) => {
    if (sql.includes('wallet_targets'))
      return { rows: [{ id: input.workspaceId }, { id: input.jobId }] };
    if (sql.includes('reconcile_wallet') && fail) {
      fail = false;
      throw Error('simulated');
    }
    if (sql === 'COMMIT' || sql === 'ROLLBACK') seen.push(sql);
  });
  await assert.rejects(reconcile(env), /incomplete/);
  assert.deepEqual(seen, ['ROLLBACK', 'COMMIT']);
  assert.equal(await reconcile({ ...env, ORBYTE_ECHO_APP_ENV: 'development' }), 2);
});
