import { website } from './website.js';
import type { PoolClient } from 'pg';
import { discover } from '@orbyte-echo/providers';
import type { Command } from './workspace-http.js';
import { canUse } from './quotas.js';
const columns =
  'request_id AS "requestId",city,sector,budget::text,used,results,created_at AS "createdAt"';
// The caller holds the workspace lock and has rechecked membership.
// Synchronous local fixtures only. No external I/O in this transaction.
export async function discovery(db: PoolClient, c: Command, actor: string) {
  const plan = await db.query('SELECT advanced FROM public.active_limits()');
  if (!canUse(plan.rows[0], 'discovery')) return 403;
  if (c.op === 'saveRecommendation' || c.op === 'website') return website(db, c, actor);
  if (c.op === 'savedSearches') {
    const saved = await db.query(
      'SELECT ' +
        columns +
        ' FROM discovery_runs WHERE workspace_id=$1 ORDER BY created_at DESC,request_id DESC LIMIT 20',
      [c.id],
    );
    return { searches: saved.rows };
  }
  const { id, requestId } = c,
    city = c.city!,
    sector = c.sector!,
    budget = c.budget!;
  const prior = (
    await db.query(
      'SELECT ' + columns + ' FROM discovery_runs WHERE workspace_id=$1 AND request_id=$2',
      [id, requestId],
    )
  ).rows[0];
  if (prior)
    return prior.city === city && prior.sector === sector && prior.budget === budget ? prior : 409;
  const { used, results } = discover(city, sector, Number(budget));
  const saved = await db.query(
    'INSERT INTO discovery_runs(workspace_id,request_id,actor_id,city,sector,budget,used,results) VALUES($1,$2,$3,$4,$5,$6,$7,$8) RETURNING ' +
      columns,
    [id, requestId, actor, city, sector, budget, used, JSON.stringify(results)],
  );
  return saved.rows[0];
}
