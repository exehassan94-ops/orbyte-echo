import { assistants } from './assistants.js';
import { discovery } from './discovery.js';
import { permissions } from './consent.js';
import { crm } from './crm.js';
import { statement } from './statement.js';
import { costs } from './costs.js';
import { wallet, type WalletAction } from './wallet.js';
import { razorpay, type SandboxProvider } from '@orbyte-echo/providers';
import { sandbox, type Proof } from './sandbox.js';
import { fakeWebhook } from './webhook.js';
import { billing } from './billing.js';
import { canAdd } from './quotas.js';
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
  provider: SandboxProvider | undefined = razorpay(env),
): WorkspaceHandler {
  const { options, digest } = identityOptions(env);
  const pool = new Pool({ ...options, max: poolSize });
  pool.on('error', () => console.error(JSON.stringify({ event: 'workspace_pool_error' })));
  const transaction = async (
    command: Command,
    checkOnly = false,
    proof?: Proof,
    action?: WalletAction,
  ) => {
    const db = await pool.connect();
    let clean = false;
    try {
      await db.query('BEGIN; SET LOCAL ROLE echo_identity');
      const result = await execute(
        db,
        command,
        digest,
        deliver,
        env,
        checkOnly,
        !!provider,
        proof,
        action,
      );
      await db.query(typeof result === 'number' ? 'ROLLBACK' : 'COMMIT');
      clean = true;
      return result;
    } finally {
      db.release(!clean);
    }
  };
  const run: WorkspaceHandler = async (command) => {
    const result = await transaction(command);
    // Commit the reservation before external I/O. Reauthorize and lock again on completion.
    if (provider && typeof result === 'object' && 'reservation' in result) {
      const order = result.reservation as { reference: string; amount: number; fresh: boolean };
      const payment = await (order.fresh ? provider.create(order) : provider.lookup(order));
      return transaction(command, false, { reference: order.reference, payment });
    }
    if (typeof result !== 'number' && ['accept', 'remove', 'changeRole'].includes(command.op))
      await run.publish?.(command.id);
    return result;
  };
  const memberCommand = (bearer: string, id: string): Command => ({
    op: 'members',
    plan: '',
    requestId: '',
    feature: '',
    id,
    bearer,
    userId: '',
    name: '',
    role: '',
    email: '',
    token: '',
    industry: '',
    language: '',
    description: '',
    version: '',
    action: '',
    through: '',
  });
  run.authorize = async (bearer, id) =>
    typeof (await transaction(memberCommand(bearer, id), true)) !== 'number';
  run.wallet = (bearer, id, action) =>
    transaction(memberCommand(bearer, id.toLowerCase()), false, undefined, action);
  if (!provider) run.webhook = fakeWebhook(pool, env);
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
  enabled: boolean,
  proof?: Proof,
  action?: WalletAction,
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
      'SELECT coalesce((SELECT members FROM public.active_limits()),1) AS members, count(*)::int AS used FROM memberships WHERE workspace_id=$1',
      [id],
    );
    const { members, used } = result.rows[0];
    return !canAdd({ members }, 'members', used);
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
  if (
    c.op === 'retrieve' ||
    c.op === 'assistants' ||
    c.op === 'publishAssistant' ||
    c.op === 'assistantVersion' ||
    c.op === 'planCommand' ||
    c.op === 'approvePlan'
  )
    return actor.privileged && ['owner', 'administrator'].includes(role)
      ? assistants(db, c, actor.id, role)
      : 403;
  if (
    c.op === 'saveRecommendation' ||
    c.op === 'website' ||
    c.op === 'discover' ||
    c.op === 'savedSearches'
  )
    return actor.privileged && ['owner', 'administrator'].includes(role)
      ? discovery(db, c, actor.id)
      : 403;
  if (
    [
      'policyHistory',
      'reviewLead',
      'eligibility',
      'grantConsent',
      'withdrawConsent',
      'suppress',
    ].includes(c.op)
  )
    return actor.privileged && ['owner', 'administrator'].includes(role)
      ? permissions(db, c, actor.id)
      : 403;
  if (['leads', 'importLeads', 'timeline', 'updateLead'].includes(c.op))
    return actor.privileged && ['owner', 'administrator'].includes(role)
      ? crm(db, c, actor.id)
      : 403;
  if (c.op === 'walletEntries')
    return actor.privileged && role === 'owner' ? statement(db, c.id, c.before) : 403;
  if (c.op === 'walletSummary' || c.op === 'topUp' || c.op === 'saveLimits')
    return actor.privileged && role === 'owner' ? costs(db, c, actor.id, !enabled) : 403;
  if (action)
    return actor.privileged && role === 'owner' ? wallet(db, c.id, actor.id, action) : 403;

  if (c.op === 'startSandbox' || c.op === 'verifySandbox') {
    if (!enabled || role !== 'owner' || !actor.privileged) return 403;
    return sandbox(db, c, proof);
  }
  if (
    c.op === 'invoices' ||
    c.op === 'cancelSubscription' ||
    c.op === 'subscription' ||
    c.op === 'checkout' ||
    c.op === 'entitlement'
  )
    return billing(db, c, actor.privileged && role === 'owner', enabled);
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
  const notify = async (message: string) => {
    await db.query('INSERT INTO workspace_notifications(workspace_id,message) VALUES($1,$2)', [
      c.id,
      message,
    ]);
  };
  if (c.op === 'dashboard') {
    const profile = await db.query(
      'SELECT name,industry,language,description,version FROM workspace_profiles WHERE workspace_id=$1',
      [c.id],
    );
    const notifications = await db.query(
      `SELECT n.id,n.message,n.id<=coalesce(s.read_through,0) AS "read"
       FROM workspace_notifications n
       LEFT JOIN notification_state s ON n.workspace_id=s.workspace_id AND s.user_id=$2
       WHERE n.workspace_id=$1 AND n.id>coalesce(s.cleared_through,0)
       ORDER BY n.id DESC LIMIT 50`,
      [c.id, actor.id],
    );
    const zone = await db.query('SELECT timezone FROM workspaces WHERE id=$1', [c.id]);
    return {
      timezone: zone.rows[0].timezone,
      profile: profile.rows[0] ?? null,
      notifications: notifications.rows,
    };
  }
  if (c.op === 'updateNotifications') {
    // Never advance a cursor to a future or foreign workspace notification.
    const result = await db.query(
      `INSERT INTO notification_state(workspace_id,user_id,read_through,cleared_through)
       SELECT workspace_id,$2,id,CASE WHEN $3='clear' THEN id ELSE 0 END
       FROM workspace_notifications WHERE workspace_id=$1 AND id=$4
       ON CONFLICT(workspace_id,user_id) DO UPDATE SET
       read_through=greatest(notification_state.read_through,excluded.read_through),
       cleared_through=greatest(notification_state.cleared_through,excluded.cleared_through)`,
      [c.id, actor.id, c.action, c.through],
    );
    return result.rowCount ? ok : 409;
  }
  const owner = role === 'owner';
  if (
    !actor.privileged ||
    (!owner && role !== 'administrator') ||
    (!owner && c.role === 'administrator')
  )
    return 403;
  if (c.op === 'saveProfile') {
    const values = [c.id, c.name, c.industry, c.language, c.description, randomUUID()];
    const changed = c.version
      ? await db.query(
          'UPDATE workspace_profiles SET name=$2,industry=$3,language=$4,description=$5,version=$6 WHERE workspace_id=$1 AND version=$7',
          [...values, c.version],
        )
      : await db.query(
          'INSERT INTO workspace_profiles(workspace_id,name,industry,language,description,version) VALUES($1,$2,$3,$4,$5,$6) ON CONFLICT(workspace_id) DO NOTHING',
          values,
        );
    if (!changed.rowCount) return 409;
    await notify('Business profile updated');
    return ok;
  }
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
    const removed = await db.query(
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
    if (c.op === 'revoke') {
      if (removed.rowCount) await notify('Invitation revoked');
      return ok;
    }
    const token = randomBytes(32).toString('base64url');
    await db.query(
      "INSERT INTO invitations(workspace_id,email,role,digest,invited_by,expires_at) VALUES($1,$2,$3,$4,$5,clock_timestamp()+interval '24 hours')",
      [c.id, c.email, c.role, digest(token), actor.id],
    );
    await notify('Invitation created');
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
  await notify(c.op === 'remove' ? 'Member removed' : 'Member role updated');
  return ok;
}
