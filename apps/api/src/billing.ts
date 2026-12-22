import type { PoolClient } from 'pg';
import type { Command } from './workspace-http.js';
import { canUse } from './quotas.js';

const columns = ` plan,version,members AS "memberLimit",amount_paise AS "amountPaise",'month' AS interval,true AS simulated,ends_at AS "endsAt"`;
const receipt = `SELECT ${columns} FROM public.billing_terms
 WHERE workspace_id=$1`;
// The caller holds the workspace transaction lock and has verified current membership.
export async function billing(db: PoolClient, command: Command, owner: boolean, enabled: boolean) {
  const { id, plan, requestId, feature, op } = command;
  if (op === 'entitlement') {
    const current = await db.query(`SELECT advanced FROM public.active_limits()`);
    return canUse(current.rows[0], feature) ? { status: 'ok' } : 403;
  }
  if (!owner) return 403;

  if (op === 'cancelSubscription') {
    const result = await db.query('SELECT public.cancel_renewal($1) AS ok', [requestId]);
    return result.rows[0].ok ? { status: 'ok' } : 409;
  }
  if (op === 'invoices') {
    const result = await db.query(
      'SELECT invoice_id AS "invoiceId",plan,version,amount_paise AS "amountPaise",minutes,state,started_at AS "startsAt",ends_at AS "endsAt" FROM public.billing_terms WHERE workspace_id=$1 ORDER BY started_at DESC',
      [id],
    );
    return { invoices: result.rows };
  }

  const pending = (
    await db.query("SELECT 1 FROM sandbox_orders WHERE workspace_id=$1 AND status='pending'", [id])
  ).rowCount;
  if (op === 'subscription') {
    const result = await db.query(
      `SELECT ${columns}, CASE WHEN state='grace' THEN ends_at+interval '96 hours' END AS "graceEndsAt" FROM public.current_terms WHERE workspace_id=$1`,
      [id],
    );
    const members = await db.query(
      'SELECT count(*)::int AS total FROM memberships WHERE workspace_id=$1',
      [id],
    );

    const { graceEndsAt, ...term } = result.rows[0] ?? {};
    return {
      ...(pending
        ? { sandbox: enabled ? 'pending' : 'unavailable' }
        : enabled
          ? { sandbox: 'ready' }
          : {}),
      subscription: result.rowCount ? term : null,
      members: members.rows[0].total,
      ...(graceEndsAt ? { graceEndsAt } : {}),
    };
  }
  if (enabled || pending) return 409;
  const previous = (await db.query(receipt + ' AND request_id=$2', [id, requestId])).rows[0];
  if (previous) return previous.plan === plan ? previous : 409;
  // The insert is the fake payment. No network operation or separate grant can outlive a rollback.
  const inserted = await db.query(
    `INSERT INTO fake_checkouts(workspace_id,request_id,plan,version)
 SELECT $1,$2,plan,version FROM plan_versions
 WHERE plan=$3 AND NOT EXISTS(SELECT 1 FROM public.current_terms WHERE workspace_id=$1)
 ORDER BY version DESC LIMIT 1`,
    [id, requestId, plan],
  );
  if (!inserted.rowCount) return 409;
  return (await db.query(receipt + ' AND request_id=$2', [id, requestId])).rows[0];
}
