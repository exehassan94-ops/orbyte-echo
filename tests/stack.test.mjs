import { exerciseWorkspaces } from './workspaces.mjs';
import { exerciseAuth } from './identity.mjs';
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { randomBytes, randomUUID } from 'node:crypto';
import { execFileSync } from 'node:child_process';
import { readFileSync } from 'node:fs';
import { parseEnv } from 'node:util';
import { connectLocal, workspaceIds } from '@orbyte-echo/database';
import { runSample } from '@orbyte-echo/workers';
import {
  CreateBucketCommand,
  ListObjectsV2Command,
  PutObjectCommand,
  GetObjectCommand,
  S3Client,
} from '@aws-sdk/client-s3';
import process from 'node:process';
import { listen } from '../apps/api/dist/main.js';
import { dependencyProbe } from '../apps/api/dist/dependencies.js';

const secret = () => randomBytes(24).toString('hex');
const env = {
  ...process.env,
  ...parseEnv(readFileSync('.env.example', 'utf8')),
  ORBYTE_ECHO_APP_ENV: 'test',
  ORBYTE_ECHO_DB_PASSWORD: secret(),
  ORBYTE_ECHO_FAKE_WEBHOOK_SECRET: randomBytes(32).toString('hex'),
  ORBYTE_ECHO_SESSION_SECRET: secret(),
  ORBYTE_ECHO_IDENTITY_PASSWORD: secret(),
  ORBYTE_ECHO_WORKER_PASSWORD: secret(),
  ORBYTE_ECHO_REDIS_PASSWORD: secret(),
  ORBYTE_ECHO_STORAGE_SECRET: secret(),
};
const project = 'echo-test-' + randomUUID();
function compose(...args) {
  return execFileSync('docker', ['compose', '-f', 'compose.yaml', '-p', project, ...args], {
    env,
    encoding: 'utf8',
    timeout: 420000,
    stdio: ['ignore', 'pipe', 'inherit'],
  }).trim();
}
function cli(cmd) {
  execFileSync(process.execPath, ['packages/database/src/cli.ts', cmd], {
    env,
    timeout: 90000,
    stdio: 'inherit',
  });
}

test('isolated migration, recovery, private storage, Redis fault and replay', async (t) => {
  const context = execFileSync(
    'docker',
    ['context', 'inspect', '--format', '{{.Endpoints.docker.Host}}'],
    { encoding: 'utf8' },
  ).trim();
  assert.match(process.env.DOCKER_HOST || context, /^(unix:\/\/\/|npipe:\/\/)/);
  compose('config', '--quiet');
  // Only this randomly named test project is eligible for cleanup.
  try {
    compose('up', '-d', '--wait', '--wait-timeout', '120');
    assert.match(compose('exec', '-T', 'redis', 'redis-cli', 'ping'), /NOAUTH/);
    cli('migrate');
    cli('seed');
    cli('migrate');
    cli('seed');
    const dev = await connectLocal('development', env);
    try {
      assert.equal((await dev.query('SELECT * FROM workspaces')).rowCount, 0);
    } finally {
      await dev.end();
    }
    const db = await connectLocal('test', env);
    try {
      await t.test('identity lifecycle and contention', () => exerciseAuth(db, env));
      const tenants = await db.query('SELECT id FROM workspaces ORDER BY id');
      assert.deepEqual(
        tenants.rows.map((r) => r.id),
        workspaceIds,
      );
      await t.test('workspace membership and invitation isolation', () =>
        exerciseWorkspaces(db, env),
      );
      await db.query("SELECT '[1,2]'::vector");
      await assert.rejects(
        db.query('INSERT INTO job_effects VALUES ($1,$2,$3)', [
          randomUUID(),
          randomUUID(),
          'invalid',
        ]),
        { code: '23503' },
      );
      await t.test('private S3 round trip', async () => {
        const client = new S3Client({
          endpoint: env.ORBYTE_ECHO_STORAGE_ENDPOINT,
          forcePathStyle: true,
          region: 'us-east-1',
          credentials: {
            accessKeyId: 'echo_storage',
            secretAccessKey: env.ORBYTE_ECHO_STORAGE_SECRET,
          },
        });
        const Bucket = project;
        const Key = workspaceIds[0] + '/fixture.txt';
        try {
          const exports = await client.send(
            new ListObjectsV2Command({ Bucket: 'echo-private-exports' }),
          );
          assert.equal(exports.KeyCount, 0);
          assert.equal(
            (
              await globalThis.fetch(
                env.ORBYTE_ECHO_STORAGE_ENDPOINT + '/echo-private-exports?list-type=2',
              )
            ).status,
            403,
          );
          await client.send(new CreateBucketCommand({ Bucket }));
          await client.send(new PutObjectCommand({ Bucket, Key, Body: 'synthetic' }));
          const obj = await client.send(new GetObjectCommand({ Bucket, Key }));
          assert.equal(await obj.Body.transformToString(), 'synthetic');
          assert.equal(
            (await globalThis.fetch(env.ORBYTE_ECHO_STORAGE_ENDPOINT + '/' + Bucket + '/' + Key))
              .status,
            403,
          );
        } finally {
          client.destroy();
        }
      });
      const app = await listen(0, dependencyProbe(env));
      try {
        const base = await app.getUrl();
        const probe = async (name) => (await globalThis.fetch(base + '/health/' + name)).status;
        assert.equal(await probe('ready'), 200);
        compose('stop', 'redis');
        assert.equal(await probe('ready'), 503);
        assert.equal(await probe('live'), 200);
        // Replace the stopped container, retaining its volume, so Compose waits on the new process.
        compose('up', '-d', '--force-recreate', '--wait', 'redis');
        assert.equal(await probe('ready'), 200);
      } finally {
        await app.close();
      }
      const jobId = randomUUID();
      const sample = (workspaceId) =>
        runSample({
          workspaceId,
          jobId,
          redisUrl: 'redis://default:' + env.ORBYTE_ECHO_REDIS_PASSWORD + '@127.0.0.1:6379',
          databaseUrl:
            'postgresql://echo_worker_login:' +
            env.ORBYTE_ECHO_WORKER_PASSWORD +
            '@127.0.0.1:5432/orbyte_echo_test',
        });
      await Promise.all([sample(workspaceIds[0]), sample(workspaceIds[0])]);
      await sample(workspaceIds[1]);
      const { rows } = await db.query(
        'SELECT workspace_id,result FROM job_effects WHERE job_id=$1 ORDER BY workspace_id',
        [jobId],
      );
      assert.deepEqual(
        rows,
        workspaceIds.map((workspace_id) => ({ workspace_id, result: 'Simulated sales follow-up' })),
      );
    } finally {
      await db.end();
    }
    await dbWorkerScope();
    async function dbWorkerScope() {
      const worker = await connectLocal('test', env);
      try {
        await worker.query('BEGIN; SET LOCAL ROLE echo_worker');
        assert.equal((await worker.query('SELECT * FROM job_effects')).rowCount, 0);
        await worker.query("SELECT set_config('echo.workspace_id',$1,true)", [workspaceIds[0]]);
        assert.equal((await worker.query('SELECT * FROM job_effects')).rowCount, 1);
        await assert.rejects(
          worker.query("INSERT INTO job_effects VALUES ($1,$2,'denied')", [
            workspaceIds[1],
            randomUUID(),
          ]),
          { code: '42501' },
        );
      } finally {
        await worker.end();
      }
    }
    const pg = (...args) => compose('exec', '-T', 'postgres', ...args);
    pg('createdb', '-U', 'echo_admin', 'echo_upgrade');
    const upgrade = (sql) =>
      pg('psql', '-U', 'echo_admin', '-v', 'ON_ERROR_STOP=1', '-d', 'echo_upgrade', '-Atc', sql);
    const migration = (name) =>
      readFileSync('packages/database/prisma/migrations/' + name + '/migration.sql', 'utf8');
    upgrade(migration('202612200001_foundation'));
    upgrade("INSERT INTO workspaces VALUES(gen_random_uuid(),'Synthetic upgrade')");
    upgrade(migration('202612210001_identity'));
    upgrade(migration('202612210002_identity_login'));
    upgrade(migration('202612210003_workspaces'));
    upgrade(migration('202612210004_isolation'));
    upgrade(migration('202612220001_dashboard'));
    upgrade(migration('202612220002_checkout'));

    upgrade(
      "INSERT INTO fake_checkouts(workspace_id,request_id,plan,version) SELECT id,gen_random_uuid(),'Basic',1 FROM workspaces",
    );
    upgrade(migration('202612220003_lifecycle'));
    upgrade(migration('202612220004_sandbox'));
    upgrade(migration('202612220005_wallet'));
    upgrade(migration('202612220006_controls'));
    upgrade(migration('202612220007_crm'));
    upgrade(migration('202612220008_permissions'));
    upgrade(migration('202612220009_policy'));
    upgrade(migration('202612230001_discovery'));
    upgrade(migration('202612230002_website'));
    upgrade(migration('202612230003_recommendations'));
    upgrade(migration('202612230004_assistants'));
    upgrade(
      `INSERT INTO assistant_versions(workspace_id,assistant_id,actor_id,revision,profile) SELECT id,id,id,n,jsonb_build_object('name','Sample','language','Hindi','service','Studio','pricePaise','200','minimumPaise','100','escalation','handoff','documents',jsonb_build_array(jsonb_build_object('title','Guide','text','revision '||n)),'faqs','[]'::jsonb) FROM workspaces CROSS JOIN generate_series(1,2) n`,
    );
    upgrade(migration('202612230005_passages'));
    assert.equal(upgrade('SELECT content FROM assistant_passages'), 'revision 2');
    assert.equal(upgrade('SELECT count(*) FROM leads'), '0');
    assert.equal(upgrade('SELECT units FROM credit_buckets'), '10');
    assert.equal(upgrade('SELECT count(*) FROM invoices'), '1');
    assert.equal(upgrade('SELECT minutes FROM monthly_grants'), '10');
    assert.equal(upgrade('SELECT count(*) FROM plan_versions'), '2');
    assert.equal(upgrade('SELECT count(*) FROM workspace_profiles'), '0');
    assert.equal(upgrade('SELECT count(*) FROM workspaces'), '1');
    assert.equal(upgrade('SELECT count(*) FROM auth_users'), '0');
    pg('pg_dump', '-U', 'echo_admin', '-Fc', '-f', '/tmp/fixture.dump', 'orbyte_echo_test');
    pg('createdb', '-U', 'echo_admin', 'echo_restore');
    pg(
      'pg_restore',
      '-U',
      'echo_admin',
      '--exit-on-error',
      '-d',
      'echo_restore',
      '/tmp/fixture.dump',
    );
    assert.equal(
      pg('psql', '-U', 'echo_admin', '-d', 'echo_restore', '-Atc', 'SELECT count(*) FROM leads'),
      '1004',
    );
    assert.equal(
      pg(
        'psql',
        '-U',
        'echo_admin',
        '-d',
        'echo_restore',
        '-Atc',
        "SELECT count(*) FROM policy_decisions WHERE kind='resolved'",
      ),
      '1',
    );
    for (const [table, total] of [
      ['discovery_runs', '3'],
      ['website_evidence', '5'],
      ['recommendations', '1'],
      ['assistant_versions', '6'],
      ['assistant_plans', '12'],
      ['assistant_plan_approvals', '2'],
      ['assistant_passages', '8'],
      ['consents', '4'],
      ['withdrawals', '3'],
      ['suppressions', '3'],
    ])
      assert.equal(
        pg(
          'psql',
          '-U',
          'echo_admin',
          '-d',
          'echo_restore',
          '-Atc',
          'SELECT count(*) FROM ' + table,
        ),
        total,
      );

    assert.equal(
      pg(
        'psql',
        '-U',
        'echo_admin',
        '-d',
        'echo_restore',
        '-Atc',
        'SELECT sum(consumed) FROM ledger_entries',
      ),
      '4',
    );
    assert.equal(
      pg(
        'psql',
        '-U',
        'echo_admin',
        '-d',
        'echo_restore',
        '-Atc',
        'SELECT name FROM workspace_profiles',
      ),
      'Revised',
    );
    assert.equal(
      pg(
        'psql',
        '-U',
        'echo_admin',
        '-d',
        'echo_restore',
        '-Atc',
        'SELECT count(*) FROM job_effects',
      ),
      '2',
    );
  } finally {
    compose('down', '--volumes');
  }
});
