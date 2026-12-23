import { Client } from 'pg';
import process from 'node:process';

// A single sweep is safe to retry. Keep locks and session context local to one tenant.
export async function reconcile(env: NodeJS.ProcessEnv) {
  const test = env.ORBYTE_ECHO_APP_ENV === 'test';
  const database = test ? 'orbyte_echo_test' : 'orbyte_echo';
  const password = env.ORBYTE_ECHO_WORKER_PASSWORD;
  if (
    (!test && env.ORBYTE_ECHO_APP_ENV !== 'development') ||
    !password ||
    !/^[a-f0-9]{48}$/.test(password)
  )
    throw Error('Expected local worker credentials');
  const db = new Client({
    host: '127.0.0.1',
    port: 5432,
    user: 'echo_worker_login',
    password,
    database,
    ssl: false,
    connectionTimeoutMillis: 5000,
    statement_timeout: 10000,
  });
  try {
    await db.connect();
    await db.query('SET ROLE echo_worker');
    const targets = await db.query<{ id: string }>('SELECT public.wallet_targets() AS id');
    let failed = 0;
    for (const { id } of targets.rows) {
      try {
        await db.query('BEGIN');
        await db.query("SELECT set_config('echo.workspace_id',$1,true)", [id]);
        await db.query('SELECT public.reconcile_wallet()');
        await db.query('COMMIT');
      } catch {
        await db.query('ROLLBACK');
        failed++;
      }
    }
    if (failed) throw Error('Wallet reconciliation incomplete');
    return targets.rows.length;
  } finally {
    await db.end();
  }
}
if (import.meta.main) await reconcile(process.env);
