import { privateExport } from './export.js';
import console from 'node:console';
import { Pool, type PoolClient } from 'pg';
import { randomBytes, randomUUID } from 'node:crypto';
import { identityOptions, localMailbox } from './identity.js';
import type { Command, WorkspaceHandler } from './workspace-http.js';

type Actor = { id: string; email: string; privileged: boolean };
const ok = { status: 'ok' };
export function workspaces(
  env: NodeJS.ProcessEnv,
  deliver = localMailbox(),
  poolSize = 4,
): WorkspaceHandler {
  const { options, digest } = identityOptions(env);
  const pool = new Pool({ ...options, max: poolSize });
  pool.on('error', () => console.error(JSON.stringify({ event: 'workspace_pool_error' })));
  const transaction = async (command: Command, checkOnly = false) => {
    const db = await pool.connect();
    let clean = false;
    try {
      await db.query('BEGIN; SET LOCAL ROLE echo_identity');
      const result = await execute(db, command, digest, deliver, env, checkOnly);
      await db.query(typeof result === 'number' ? 'ROLLBACK' : 'COMMIT');
      clean = true;
      return result;
    } finally {
      db.release(!clean);
    }
  };
  const run: WorkspaceHandler = async (command) => {
    const result = await transaction(command);
    if (typeof result !== 'number' && ['accept', 'remove', 'changeRole'].includes(command.op))
      await run.publish?.(command.id);
    return result;
  };
  run.authorize = async (bearer, id) =>
    typeof (await transaction(
      {
        op: 'members',
        id,
        bearer,
        userId: '',
        name: '',
        role: '',
        email: '',
        token: '',
      },
      true,
    )) !== 'number';
  run.close = () => pool.end();
  return run;
}

async function execute(
  db: PoolClient,
  c: Command,
  digest: (s: string) => string,
  deliver: ReturnType<typeof localMailbox>,
  env: NodeJS.ProcessEnv,
  checkOnly: boolean,
) {
  const session = [digest(c.bearer)];
  const actor = (
    await db.query<Actor>(
      "SELECT u.id,u.email,u.privileged FROM auth_users u JOIN auth_tokens t ON t.user_id=u.id WHERE t.digest=$1 AND t.kind='session' AND u.verified FOR SHARE OF u",
      session,
    )
  ).rows[0];
  // Recheck after a concurrent reset or logout releases the account row.
  if (
    !actor ||
    !(
      await db.query(
        'SELECT 1 FROM auth_tokens WHERE digest=$1 AND expires_at>clock_timestamp()',
        session,
      )
    ).rowCount
  )
    return 401;
  await db.query("SELECT set_config('echo.user_id',$1,true),set_config('echo.email',$2,true)", [
    actor.id,
    actor.email,
  ]);
  if (c.op === 'list') {
    const result = await db.query(
      'SELECT w.id,w.name,m.role FROM workspaces w JOIN memberships m ON w.id=m.workspace_id WHERE m.user_id=$1 ORDER BY w.id',
      [actor.id],
    );
    return { workspaces: result.rows };
  }
  const context = async (id: string) => {
    await db.query('SELECT pg_advisory_xact_lock(hashtextextended($1,0))', [id]);
    await db.query("SELECT set_config('echo.workspace_id',$1,true)", [id]);
  };
  if (c.op === 'create') {
    if (!actor.privileged) return 403;
    const id = randomUUID();
    await context(id);
    await db.query('INSERT INTO workspaces(id,name) VALUES($1,$2)', [id, c.name]);

    return { id, name: c.name, role: 'owner' };
  }
  async function full(id: string) {
    const result = await db.query(
      'SELECT member_limit <= (SELECT count(*) FROM memberships WHERE workspace_id=$1) AS full FROM workspaces WHERE id=$1',
      [id],
    );
    return result.rows[0].full as boolean;
  }
  if (c.op === 'accept') {
    const hash = digest(c.token);
    const target = (
      await db.query('SELECT workspace_id FROM invitations WHERE digest=$1 AND email=$2', [
        hash,
        actor.email,
      ])
    ).rows[0];
    if (!target) return 403;
    const id: string = target.workspace_id;
    await context(id);
    const status = (
      await db.query<{ status: 200 | 403 | 409 }>('SELECT public.accept_invitation($1) AS status', [
        hash,
      ])
    ).rows[0]!.status;
    if (status !== 200) return status;
    c.id = id;
    return ok;
  }
  const membership = async () =>
    (
      await db.query('SELECT role FROM memberships WHERE workspace_id=$1 AND user_id=$2', [
        c.id,
        actor.id,
      ])
    ).rows[0]?.role as string | undefined;
  if (!(await membership())) return 403;
  if (checkOnly) return ok;
  await context(c.id);
  const role = await membership();
  if (!role) return 403;
  if (c.op === 'export' && (!actor.privileged || !['owner', 'administrator'].includes(role)))
    return 403;
  if (c.op === 'members' || c.op === 'search' || c.op === 'export') {
    const result = await db.query(
      'SELECT user_id AS "userId", role FROM memberships WHERE workspace_id=$1 AND ($2::text IS NULL OR role=$2) ORDER BY user_id',
      [c.id, c.op === 'search' ? c.role : null],
    );
    if (c.op === 'export') return privateExport(env, c.id, result.rows);
    return { members: result.rows };
  }
  const owner = role === 'owner';
  if (
    !actor.privileged ||
    (!owner && role !== 'administrator') ||
    (!owner && c.role === 'administrator')
  )
    return 403;
  if (c.op === 'invite' || c.op === 'revoke') {
    if (c.op === 'invite') {
      if (
        (await full(c.id)) ||
        (
          await db.query(
            'SELECT 1 FROM memberships m JOIN auth_users u ON m.user_id=u.id WHERE m.workspace_id=$1 AND u.email=$2',
            [c.id, c.email],
          )
        ).rowCount
      )
        return 409;
    }
    await db.query(
      "DELETE FROM invitations WHERE workspace_id=$1 AND email=$2 AND ($3 OR role<>'administrator')",
      [c.id, c.email, owner],
    );

    if (
      !owner &&
      (
        await db.query('SELECT 1 FROM invitations WHERE workspace_id=$1 AND email=$2', [
          c.id,
          c.email,
        ])
      ).rowCount
    )
      return 403;
    if (c.op === 'revoke') return ok;
    const token = randomBytes(32).toString('base64url');
    await db.query(
      "INSERT INTO invitations(workspace_id,email,role,digest,invited_by,expires_at) VALUES($1,$2,$3,$4,$5,clock_timestamp()+interval '24 hours')",
      [c.id, c.email, c.role, digest(token), actor.id],
    );
    await deliver({ email: c.email, kind: 'invite', token });
    return ok;
  }
  const target = (
    await db.query(
      'SELECT m.role,u.privileged FROM memberships m JOIN auth_users u ON m.user_id=u.id WHERE m.workspace_id=$1 AND m.user_id=$2',
      [c.id, c.userId],
    )
  ).rows[0];
  if (
    !target ||
    target.role === 'owner' ||
    (!owner && target.role === 'administrator') ||
    (c.role === 'administrator' && !target.privileged)
  )
    return 403;
  await db.query('DELETE FROM invitations WHERE workspace_id=$1 AND invited_by=$2', [
    c.id,
    c.userId,
  ]);
  if (c.op === 'remove')
    await db.query('DELETE FROM memberships WHERE workspace_id=$1 AND user_id=$2', [
      c.id,
      c.userId,
    ]);
  else
    await db.query('UPDATE memberships SET role=$3 WHERE workspace_id=$1 AND user_id=$2', [
      c.id,
      c.userId,
      c.role,
    ]);
  return ok;
}
