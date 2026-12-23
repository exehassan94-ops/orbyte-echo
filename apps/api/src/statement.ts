import type { PoolClient } from 'pg';

// Compute balances before pagination. A release after closure cannot restore expired credits.
export async function statement(db: PoolClient, id: string, before?: string) {
  const { rows } = await db.query(
    `WITH buckets AS (
 SELECT b.*,coalesce(p.request_id,i.request_id,b.id) AS source,p.amount_paise/p.minutes AS rate,
 least(b.expires_at,r.received_at) AS deadline,r.event_id AS refund
 FROM credit_buckets b
 LEFT JOIN pack_invoices p ON p.workspace_id=b.workspace_id AND p.invoice_id=b.id
 LEFT JOIN invoices i ON i.workspace_id=b.workspace_id AND i.invoice_id=b.invoice_id
 LEFT JOIN LATERAL (
   SELECT event_id,received_at FROM billing_events
   WHERE workspace_id=b.workspace_id AND invoice_id=b.invoice_id AND kind='refunded'
   ORDER BY received_at,event_id LIMIT 1
 ) r ON r.received_at<b.expires_at
 WHERE b.workspace_id=$1
), movements AS (
 SELECT o.request_id,o.created_at,o.kind,o.hold_id,o.version,r.paise,b.id,
 e.held,e.consumed,e.adjustment,
 CASE WHEN o.created_at>=b.created_at AND (b.deadline IS NULL OR o.created_at<b.deadline)
 THEN e.adjustment-e.held-e.consumed ELSE 0 END AS delta
 FROM wallet_operations o JOIN ledger_entries e USING(workspace_id,request_id)
 JOIN buckets b ON b.id=e.bucket_id AND b.workspace_id=e.workspace_id
 LEFT JOIN rate_versions r ON r.version=o.version
 WHERE o.workspace_id=$1
), events AS (
 SELECT created_at,0 AS priority,kind,id AS ref,source AS "eventId",NULL::uuid AS "holdId",
 units,0 AS released,rate AS "ratePaise",NULL::integer AS version,
 CASE WHEN deadline<=created_at THEN 0 ELSE units END AS delta FROM buckets
 UNION ALL
 SELECT created_at,1,kind,request_id,request_id,hold_id,
 sum(CASE kind WHEN 'hold' THEN held WHEN 'release' THEN -held WHEN 'settle' THEN consumed ELSE adjustment END),
 sum(CASE WHEN kind='settle' THEN -held-consumed ELSE 0 END),paise,version,sum(delta)
 FROM movements GROUP BY request_id,created_at,kind,hold_id,paise,version
 UNION ALL
 SELECT b.deadline,2,CASE WHEN b.refund IS NULL THEN 'expired' ELSE 'refunded' END,
 b.id,coalesce(b.refund,b.id),NULL,remaining,0,NULL,NULL,-remaining
 FROM (SELECT b.*,b.units+coalesce(m.total,0) AS remaining FROM buckets b
 LEFT JOIN (SELECT id,sum(delta) AS total FROM movements GROUP BY id) m USING(id)) b WHERE b.deadline<=statement_timestamp() AND b.deadline>b.created_at
), history AS (
 SELECT *,md5(kind||ref::text)::uuid AS cursor,row_number() OVER chronology AS seq,
 sum(delta) OVER chronology AS balance FROM events
 WINDOW chronology AS (ORDER BY created_at,priority,ref ROWS UNBOUNDED PRECEDING)
)
SELECT cursor,created_at AS "createdAt",kind,"eventId","holdId",units::float8,released::float8,
 "ratePaise",version,balance::float8,(SELECT timezone FROM workspaces WHERE id=$1) AS timezone
 FROM history WHERE $2::uuid IS NULL OR seq<(SELECT seq FROM history WHERE cursor=$2)
 ORDER BY seq DESC LIMIT 26`,
    [id, before],
  );
  return { entries: rows.slice(0, 25), hasMore: rows.length > 25 };
}
