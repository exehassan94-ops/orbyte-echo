import type { PoolClient } from 'pg';
import type { SandboxProvider } from '@orbyte-echo/providers';
import type { Command } from './workspace-http.js';

type Reservation = { reference: string; amount: number; fresh: boolean };
export type Proof = { reference: string; payment: Awaited<ReturnType<SandboxProvider['lookup']>> };
export async function sandbox(db: PoolClient, c: Command, proof?: Proof) {
  if (proof) {
    const { reference, payment } = proof;
    const row = (
      await db.query(
        'SELECT status,link_id FROM sandbox_orders WHERE workspace_id=$1 AND reference=$2',
        [c.id, reference],
      )
    ).rows[0];
    if (!row) return 409;
    if (row.status !== 'pending') return { status: row.status };

    if (row.link_id && payment.linkId && row.link_id !== payment.linkId) return 409;
    if (payment.status === 'pending') {
      if (!row.link_id && payment.linkId)
        await db.query(
          'UPDATE sandbox_orders SET link_id=$3 WHERE workspace_id=$1 AND reference=$2',
          [c.id, reference, payment.linkId],
        );
      return payment.url ? { status: 'pending', url: payment.url } : { status: 'pending' };
    }
    await db.query(
      'UPDATE sandbox_orders SET status=$3,link_id=$4 WHERE workspace_id=$1 AND reference=$2',
      [c.id, reference, payment.status, payment.linkId ?? row.link_id],
    );
    return { status: payment.status };
  }
  const start = c.op === 'startSandbox';
  if (start) {
    const match = (
      await db.query(
        'SELECT status,plan FROM sandbox_orders WHERE workspace_id=$1 AND request_id=$2',
        [c.id, c.requestId],
      )
    ).rows[0];
    if (match && match.plan !== c.plan) return 409;
    if (match && match.status !== 'pending') return { status: match.status };
  }
  const reservation = (
    await db.query<Reservation & { plan: string }>(
      `SELECT reference,amount_paise AS amount,plan,false AS fresh FROM sandbox_orders JOIN plan_versions USING(plan,version)
 WHERE workspace_id=$1 AND status='pending'`,
      [c.id],
    )
  ).rows[0];
  if (reservation) return start && reservation.plan !== c.plan ? 409 : { reservation };
  if (!start) return 409;
  const order = await db.query<Reservation>(
    `WITH chosen AS (SELECT * FROM plan_versions WHERE plan=$3 ORDER BY version DESC LIMIT 1),
 inserted AS (INSERT INTO sandbox_orders(workspace_id,request_id,plan,version)
 SELECT $1,$2,plan,version FROM chosen WHERE NOT EXISTS(SELECT FROM current_terms WHERE workspace_id=$1)
 RETURNING reference)
 SELECT reference,amount_paise AS amount,true AS fresh FROM inserted CROSS JOIN chosen`,
    [c.id, c.requestId, c.plan],
  );
  return order.rowCount ? { reservation: order.rows[0]! } : 409;
}
