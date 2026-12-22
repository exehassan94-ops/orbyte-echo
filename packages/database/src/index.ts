import { validateLocal } from '@orbyte-echo/config';
import { Client } from 'pg';

export const workspaceIds = [
  '11111111-1111-4111-8111-111111111111',
  '22222222-2222-4222-8222-222222222222',
] as const;

export type LocalTarget = 'development' | 'test';

export function localOptions(target: LocalTarget, env: NodeJS.ProcessEnv) {
  for (const key of Object.keys(env)) {
    if (/^orbyte_echo_/i.test(key) && key !== key.toUpperCase())
      throw new Error('Noncanonical environment key');
  }
  const config = validateLocal(env);
  if (target !== 'development' && target !== 'test') throw new Error('Unknown target');
  if (env.NODE_ENV && !['development', 'test'].includes(env.NODE_ENV))
    throw new Error('Unsafe NODE_ENV');
  const password = env.ORBYTE_ECHO_DB_PASSWORD;
  if (!password || !/^[0-9a-f]{48}$/i.test(password))
    throw new Error('Invalid ORBYTE_ECHO_DB_PASSWORD');
  const source = target === 'test' ? config.testDatabaseUrl : config.databaseUrl;
  return {
    host: '127.0.0.1',
    port: 5432,
    user: 'echo_admin',
    password,
    database: new URL(source).pathname.slice(1),
    ssl: false,
    connectionTimeoutMillis: 5000,
    statement_timeout: 5000,
  };
}

export async function connectLocal(target: LocalTarget, env = process.env) {
  const options = localOptions(target, env);
  const client = new Client(options);
  try {
    await client.connect();
    const { rows } = await client.query<{ target: string | null }>(
      'SELECT CASE WHEN current_database() = target THEN target END AS target FROM echo_bootstrap.echo_local_marker',
    );
    if (rows.length !== 1 || rows[0]?.target !== options.database)
      throw new Error('Invalid local database marker');
    return client;
  } catch (error) {
    await client.end();
    throw error;
  }
}
