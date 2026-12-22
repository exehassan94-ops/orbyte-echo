import type { PoolClient } from 'pg';
import type { Command } from './workspace-http.js';
import { canUse } from './quotas.js';

const receipt = `SELECT plan,version,amount_paise AS "amountPaise",'month' AS interval,true AS simulated,ends_at AS "endsAt"
 FROM fake_checkouts JOIN plan_versions USING (plan,version)
 WHERE workspace_id=$1`;
// The caller holds the workspace transaction lock and has verified current membership.
export async function billing(db: PoolClient, command: Command, owner: boolean) {
  const { id, plan, requestId, feature, op } = command;
  if (op === 'entitlement') {
    const current = await db.query(
      `SELECT advanced FROM fake_checkouts JOIN plan_versions USING(plan,version)
 WHERE workspace_id=$1 AND started_at<=statement_timestamp() AND ends_at>statement_timestamp()`,
      [id],
    );
    return canUse(current.rows[0], feature) ? { status: 'ok' } : 403;
  }
  if (!owner) return 403;
  if (op === 'subscription') {
    const result = await db.query(
      receipt + ' AND started_at<=statement_timestamp() AND ends_at>statement_timestamp()',
      [id],
    );
    const members = await db.query(
      'SELECT count(*)::int AS total FROM memberships WHERE workspace_id=$1',
      [id],
    );
    return { subscription: result.rows[0] ?? null, members: members.rows[0].total };
  }
  const previous = (await db.query(receipt + ' AND request_id=$2', [id, requestId])).rows[0];
  if (previous) return previous.plan === plan ? previous : 409;
  // The insert is the fake payment. No network operation or separate grant can outlive a rollback.
  const inserted = await db.query(
    `INSERT INTO fake_checkouts(workspace_id,request_id,plan,version)
 SELECT $1,$2,plan,version FROM plan_versions
 WHERE plan=$3 AND NOT EXISTS(SELECT 1 FROM fake_checkouts WHERE workspace_id=$1 AND ends_at>statement_timestamp())
 ORDER BY version DESC LIMIT 1`,
    [id, requestId, plan],
  );
  if (!inserted.rowCount) return 409;
  return (await db.query(receipt + ' AND request_id=$2', [id, requestId])).rows[0];
}
