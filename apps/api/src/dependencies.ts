import { S3Client, ListBucketsCommand } from '@aws-sdk/client-s3';
import { validateLocal } from '@orbyte-echo/config';
import { Redis } from 'ioredis';
import { Client } from 'pg';

type Resources = {
  database(): Promise<unknown>;
  redis(): Promise<unknown>;
  storage(): Promise<unknown>;
  close(): Promise<unknown>;
};

function settings(env: NodeJS.ProcessEnv) {
  const config = validateLocal(env);
  const secret = (key: string) => {
    const value = env[key];
    if (!value || !/^[a-f0-9]{48}$/.test(value)) throw new Error('Invalid ' + key);
    return value;
  };
  if (env.ORBYTE_ECHO_REDIS_URL !== 'redis://127.0.0.1:6379')
    throw new Error('Invalid ORBYTE_ECHO_REDIS_URL');
  if (env.ORBYTE_ECHO_STORAGE_ENDPOINT !== 'http://127.0.0.1:9000')
    throw new Error('Invalid ORBYTE_ECHO_STORAGE_ENDPOINT');
  return {
    database: new URL(config.databaseUrl).pathname.slice(1),
    password: secret('ORBYTE_ECHO_DB_PASSWORD'),
    redis: secret('ORBYTE_ECHO_REDIS_PASSWORD'),
    storage: secret('ORBYTE_ECHO_STORAGE_SECRET'),
    endpoint: env.ORBYTE_ECHO_STORAGE_ENDPOINT,
  };
}

function resources(config: ReturnType<typeof settings>, signal: AbortSignal): Resources {
  const db = new Client({
    host: '127.0.0.1',
    port: 5432,
    user: 'echo_admin',
    database: config.database,
    password: config.password,
    ssl: false,
    connectionTimeoutMillis: 900,
    query_timeout: 1000,
  });
  const redis = new Redis({
    host: '127.0.0.1',
    port: 6379,
    password: config.redis,
    connectTimeout: 900,
    commandTimeout: 1000,
    lazyConnect: true,
    retryStrategy: () => null,
    maxRetriesPerRequest: 0,
  });
  // The command rejection reports connection errors to the readiness controller.
  redis.on('error', () => redis.disconnect());
  const storage = new S3Client({
    region: 'us-east-1',
    endpoint: config.endpoint,
    forcePathStyle: true,
    credentials: { accessKeyId: 'echo_storage', secretAccessKey: config.storage },
    maxAttempts: 1,
  });
  const close = async () => {
    redis.disconnect();
    storage.destroy();
    await db.end();
  };
  return {
    async database() {
      await db.connect();
      await db.query("SELECT 'vector'::regtype, id FROM public.workspaces LIMIT 0");
    },
    async redis() {
      await redis.connect();
      await redis.ping();
    },
    storage: () => storage.send(new ListBucketsCommand({}), { abortSignal: signal }),
    close,
  };
}

export function dependencyProbe(
  env: NodeJS.ProcessEnv,
  create: (options: ReturnType<typeof settings>, signal: AbortSignal) => Resources = resources,
) {
  const config = settings(env);
  return async (signal: AbortSignal) => {
    signal.throwIfAborted();
    const clients = create(config, signal);
    try {
      await Promise.all([clients.database(), clients.redis(), clients.storage()]);
      return true;
    } finally {
      await clients.close();
    }
  };
}
