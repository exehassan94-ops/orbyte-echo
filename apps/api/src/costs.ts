import type { PoolClient } from 'pg';
import type { Command } from './workspace-http.js';

async function controls(db: PoolClient, id: string) {
  const result = await db.query(
    `SELECT coalesce(c.limit_paise,10000) AS "limitPaise",coalesce(c.threshold,2) AS threshold,coalesce(c.version::text,'') AS version,
coalesce(v.spent,0)::bigint AS spent,coalesce(v.reserved,0)::bigint AS reserved,
(EXISTS(SELECT FROM current_terms WHERE workspace_id=$1 AND state IN ('paid','cancelled'))
 AND (SELECT count(*) FROM pack_invoices WHERE workspace_id=$1 AND created_at>=public.wallet_month())<10) AS "canBuy"
FROM (SELECT $1::uuid AS workspace_id) target LEFT JOIN wallet_controls c USING(workspace_id) LEFT JOIN voice_spend v USING(workspace_id)`,
    [id],
  );
  const { spent, reserved, ...settings } = result.rows[0];
  return { ...settings, spentPaise: Number(spent), reservedPaise: Number(reserved) };
}

export async function withinLimit(db: PoolClient, id: string, cost: number) {
  const { spentPaise, reservedPaise, limitPaise } = await controls(db, id);
  return spentPaise + reservedPaise + cost <= limitPaise;
}

// The workspace transaction serializes these changes with holds and subscription changes.
export async function costs(db: PoolClient, c: Command, actor: string, simulation: boolean) {
  const { op, id, requestId } = c;
  let settings = await controls(db, id);
  if (op === 'topUp') {
    if (!simulation) return 403;
    const existing = await db.query(
      'SELECT FROM pack_invoices WHERE workspace_id=$1 AND request_id=$2',
      [id, requestId],
    );
    if (!existing.rowCount) {
      if (!settings.canBuy) return 409;
      await db.query(
        'INSERT INTO pack_invoices(workspace_id,request_id,actor_id) VALUES($1,$2,$3)',
        [id, requestId, actor],
      );
    }
  }
  if (op === 'saveLimits') {
    if (settings.version !== c.version) return 409;
    await db.query(
      `INSERT INTO wallet_controls(workspace_id,limit_paise,threshold,version) VALUES($1,$2,$3,gen_random_uuid())
 ON CONFLICT(workspace_id) DO UPDATE SET limit_paise=excluded.limit_paise,threshold=excluded.threshold,version=excluded.version`,
      [id, c.limitPaise, c.threshold],
    );
  }
  if (op !== 'walletSummary') {
    await db.query('SELECT public.owner_wallet_alert()');
    settings = await controls(db, id);
  }
  const summary = (
    await db.query(
      `SELECT coalesce(sum(available),0) AS available,coalesce(sum(held),0) AS held,
 (SELECT count(*)::int FROM wallet_reviews WHERE workspace_id=$1) AS "reviewCount" FROM wallet_balances WHERE workspace_id=$1`,
      [id],
    )
  ).rows[0];
  const invoices = (
    await db.query(
      `SELECT request_id AS "requestId",invoice_id AS "invoiceId",amount_paise AS "amountPaise",minutes,created_at AS "createdAt" FROM pack_invoices WHERE workspace_id=$1 ORDER BY created_at DESC`,
      [id],
    )
  ).rows;
  return {
    ...settings,
    canBuy: simulation && settings.canBuy,
    available: Number(summary.available),
    held: Number(summary.held),
    reviewCount: summary.reviewCount,
    invoices,
  };
}
