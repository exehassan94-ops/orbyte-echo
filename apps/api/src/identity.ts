import { createHmac, randomBytes } from 'node:crypto';
import { mkdir, writeFile } from 'node:fs/promises';
import { homedir } from 'node:os';
import { join } from 'node:path';
import { Client } from 'pg';
import { validateLocal } from '@orbyte-echo/config';
import { hashPassword, matchesPassword, totpStep } from './credentials.js';
import type { Handler, Input, Operation } from './auth.js';

type Message = { email: string; kind: 'verify' | 'reset' | 'invite'; token: string };
type Deliver = (message: Message) => Promise<void>;
type Account = {
  id: string;
  verified: boolean;
  privileged: boolean;
  mfa_secret: Buffer;
  password_hash: string;
  last_step: string | null;
};
const ok = { status: 'ok' } as const;
const lifetime = { verify: '1 hour', reset: '15 minutes', session: '30 minutes' };

export function localMailbox(directory = join(homedir(), '.orbyte-echo', 'mail')): Deliver {
  return async (message) => {
    await mkdir(directory, { recursive: true, mode: 0o700 });
    await writeFile(
      join(directory, randomBytes(16).toString('hex') + '.json'),
      JSON.stringify(message),
      { mode: 0o600, flag: 'wx' },
    );
  };
}

export function identityOptions(env: NodeJS.ProcessEnv) {
  const config = validateLocal(env);
  const key = env.ORBYTE_ECHO_SESSION_SECRET;
  if (
    !/^[a-f0-9]{48}$/.test(env.ORBYTE_ECHO_IDENTITY_PASSWORD ?? '') ||
    !key ||
    !/^[a-f0-9]{48}$/.test(key)
  )
    throw Error('Run pnpm env:init for local identity');
  const digest = (value: string) => createHmac('sha256', key).update(value).digest('hex');
  return {
    digest,
    options: {
      host: '127.0.0.1',
      port: 5432,
      user: 'echo_identity_login',
      password: env.ORBYTE_ECHO_IDENTITY_PASSWORD,
      database: config.appEnv === 'test' ? 'orbyte_echo_test' : 'orbyte_echo',
      ssl: false,
      connectionTimeoutMillis: 3000,
      statement_timeout: 10000,
    },
  };
}
export function identity(env: NodeJS.ProcessEnv, deliver: Deliver = localMailbox()): Handler {
  const { options, digest } = identityOptions(env);
  return async (op, input) => {
    const db = new Client(options);
    try {
      await db.connect();
      await db.query('BEGIN; SET LOCAL ROLE echo_identity');
      const result = await transact(db, op, input, digest, deliver);
      await db.query(result ? 'COMMIT' : 'ROLLBACK');
      return result;
    } finally {
      // Dedicated connection. Disconnect also aborts any unfinished transaction.
      await db.end();
    }
  };
}

async function transact(
  db: Client,
  op: Operation,
  input: Input,
  digest: (token: string) => string,
  deliver: Deliver,
) {
  async function issue(id: string, kind: keyof typeof lifetime) {
    const token = randomBytes(32).toString('base64url');
    await db.query(
      'DELETE FROM auth_tokens WHERE user_id=$1 AND (kind=$2 OR expires_at<=clock_timestamp())',
      [id, kind],
    );
    await db.query(
      'INSERT INTO auth_tokens(digest,user_id,kind,expires_at) VALUES($1,$2,$3,clock_timestamp()+$4::interval)',
      [digest(token), id, kind, lifetime[kind]],
    );
    return token;
  }
  const { email, password } = input;
  if (op === 'register') {
    const result = await db.query<{ id: string }>(
      'INSERT INTO auth_users(email,password_hash) VALUES($1,$2) ON CONFLICT(email) DO UPDATE SET password_hash=excluded.password_hash WHERE NOT auth_users.verified RETURNING id',
      [email, await hashPassword(password)],
    );
    const account = result.rows[0];
    if (account) await deliver({ email, kind: 'verify', token: await issue(account.id, 'verify') });
    return ok;
  }
  if (op === 'sessions' || op === 'forgot') {
    const account = (
      await db.query<Account>('SELECT * FROM auth_users WHERE email=$1 FOR UPDATE', [email])
    ).rows[0];
    if (op === 'forgot') {
      if (account?.verified)
        await deliver({ email, kind: 'reset', token: await issue(account.id, 'reset') });
      return ok;
    }
    if (!(await matchesPassword(password, account?.password_hash ?? null)) || !account?.verified)
      return null;
    if (account.privileged) {
      const step = totpStep(account.mfa_secret, input.otp ?? '', Date.now());
      if (step === null || step <= Number(account.last_step ?? -1)) return null;
      await db.query('UPDATE auth_users SET last_step=$1 WHERE id=$2', [step, account.id]);
    }
    return { accessToken: await issue(account.id, 'session') };
  }
  // Lock the account before consuming a token. Reset and rotation share this lock.
  const kind = op === 'verify' || op === 'reset' ? op : 'session';
  const args = [digest(input.token), kind];
  const owner = (
    await db.query<{ id: string; password_hash: string }>(
      'SELECT u.id,u.password_hash FROM auth_users u JOIN auth_tokens t ON t.user_id=u.id WHERE t.digest=$1 AND t.kind=$2 FOR UPDATE OF u',
      args,
    )
  ).rows[0];
  if (!owner) return null;
  if (op === 'verify' && !(await matchesPassword(password, owner.password_hash))) return null;
  const consumed = await db.query(
    'DELETE FROM auth_tokens WHERE digest=$1 AND kind=$2 AND expires_at>clock_timestamp()',
    args,
  );
  if (!consumed.rowCount) return null;
  if (op === 'rotate') return { accessToken: await issue(owner.id, 'session') };
  if (op === 'verify')
    await db.query('UPDATE auth_users SET verified=true WHERE id=$1', [owner.id]);
  if (op === 'reset') {
    await db.query('UPDATE auth_users SET password_hash=$1 WHERE id=$2', [
      await hashPassword(password),
      owner.id,
    ]);
    await db.query('DELETE FROM auth_tokens WHERE user_id=$1', [owner.id]);
  }
  return ok;
}
