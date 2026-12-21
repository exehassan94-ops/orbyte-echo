import { randomUUID } from 'node:crypto';
import { Queue, QueueEvents, Worker } from 'bullmq';
import { Client } from 'pg';
import { fakeSales } from '@orbyte-echo/providers';

type Sample = { workspaceId: string; jobId: string };
type Options = Sample & { redisUrl: string; databaseUrl: string };
const uuid = /^[0-9a-f]{8}-(?:[0-9a-f]{4}-){3}[0-9a-f]{12}$/i;

// One disposable queue per demonstration. PostgreSQL owns the durable replay key.
export async function runSample({
  workspaceId,
  jobId,
  redisUrl,
  databaseUrl,
}: Options): Promise<void> {
  if (![workspaceId, jobId].every((id) => uuid.test(id)))
    throw new Error('Expected UUID identifiers');
  // This demo is allowed to persist effects only in the loopback test database.
  if (
    !/^postgresql:\/\/(?:echo_worker_login:[a-f0-9]{48}@)?(?:localhost|127\.0\.0\.1)(?::5432)?\/orbyte_echo_test$/.test(
      databaseUrl,
    )
  )
    throw new Error('Expected local test database');
  const url = new URL(redisUrl);
  if (!['localhost', '127.0.0.1'].includes(url.hostname) || url.search || url.hash)
    throw new Error('Expected local Redis endpoint');
  if (url.protocol !== 'redis:' || !['', '/', '/0'].includes(url.pathname))
    throw new Error('Expected local Redis database 0');
  const connection = {
    host: url.hostname,
    port: Number(url.port || 6379),
    username: decodeURIComponent(url.username),
    password: decodeURIComponent(url.password),
    connectTimeout: 3000,
    retryStrategy: () => null,
    maxRetriesPerRequest: null,
  };
  const name = `sample-${workspaceId}-${randomUUID()}`;
  const queue = new Queue<Sample>(name, { connection });
  const events = new QueueEvents(name, { connection });
  const worker = new Worker<Sample>(
    name,
    async (job) => {
      if (job.data.workspaceId !== workspaceId || job.data.jobId !== jobId)
        throw new Error('Unexpected sample payload');
      const result = await fakeSales.draftFollowUp();
      const db = new Client({
        connectionString: databaseUrl,
        connectionTimeoutMillis: 3000,
        statement_timeout: 5000,
      });
      try {
        await db.connect();
        await db.query('BEGIN; SET LOCAL ROLE echo_worker');
        await db.query("SELECT set_config('echo.workspace_id',$1,true)", [
          workspaceId.toLowerCase(),
        ]);
        await db.query(
          'INSERT INTO job_effects (workspace_id, job_id, result) VALUES ($1, $2, $3) ON CONFLICT (workspace_id, job_id) DO NOTHING',
          [workspaceId, jobId, result],
        );
        await db.query('COMMIT');
      } finally {
        await db.end();
      }
    },
    { connection },
  );
  const errors = Promise.withResolvers<never>();
  const onError = () => errors.reject(new Error('Sample queue unavailable'));
  queue.on('error', onError);
  worker.on('error', onError);
  events.on('error', onError);
  try {
    await Promise.race([events.waitUntilReady(), errors.promise]);
    const job = await Promise.race([
      queue.add(
        'follow-up',
        { workspaceId, jobId },
        { jobId, attempts: 3, backoff: { type: 'fixed', delay: 100 } },
      ),
      errors.promise,
    ]);
    await Promise.race([job.waitUntilFinished(events, 15000), errors.promise]);
  } finally {
    try {
      await Promise.all([worker.close(), events.close()]);
      await queue.obliterate();
    } finally {
      await queue.close();
    }
  }
}
