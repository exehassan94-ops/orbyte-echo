import type { PoolClient } from 'pg';
import type { Command } from './workspace-http.js';
import { withinLimit } from './costs.js';
import { price } from './wallet.js';

type Current = { revision: number; version: string; minimum: string };
type Tariff = { version: number; unit_ms: number; paise: number };
const plan = `plan_id AS "planId",tool,state,cost_paise AS "costPaise",reasons,expires_at AS "expiresAt"`;

// Tools, prices and authority come only from this registry and server records. Published text is data.
async function tariff(db: PoolClient) {
  return (
    await db.query<Tariff>(
      'SELECT version,unit_ms,paise FROM rate_versions ORDER BY version DESC LIMIT 1',
    )
  ).rows[0];
}

// The caller holds the workspace lock, plan access and the current published head.
export async function planner(
  db: PoolClient,
  c: Command,
  actor: string,
  role: string,
  head: Current,
) {
  if (c.op === 'planCommand') {
    const amount = Number(c.amount);
    const chargeable = c.tool === 'prepare_campaign';
    if (chargeable && role !== 'owner') return 403;
    const rate = chargeable ? await tariff(db) : undefined;
    const reasons: string[] = [];
    let cost = 0;
    if (!chargeable) {
      if (amount < Number(head.minimum)) reasons.push('below-minimum');
    } else if (!rate) reasons.push('no-tariff');
    else {
      cost = price(amount * rate.unit_ms, rate.unit_ms, rate.paise).paise;
      if (!(await withinLimit(db, c.id, cost))) reasons.push('over-spend-cap');
    }
    const state = reasons.length ? 'denied' : chargeable ? 'awaiting-approval' : 'ready';
    return (
      await db.query(
        `INSERT INTO assistant_plans(workspace_id,assistant_id,revision,actor_id,tool,amount,cost_paise,tariff_version,state,reasons)
 VALUES($1,$2,$3,$4,$5,$6,$7,$8,$9,$10) RETURNING ${plan}`,
        [
          c.id,
          c.assistantId,
          head.revision,
          actor,
          c.tool,
          amount,
          reasons.length ? 0 : cost,
          rate?.version ?? null,
          state,
          reasons,
        ],
      )
    ).rows[0];
  }
  // Approval repeats every check that can change between planning and acceptance.
  if (role !== 'owner') return 403;
  const found = (
    await db.query(
      `SELECT cost_paise,tariff_version,revision,state,expires_at>clock_timestamp() AS live,
 EXISTS(SELECT FROM assistant_plan_approvals a WHERE a.workspace_id=p.workspace_id AND a.plan_id=p.plan_id) AS done
 FROM assistant_plans p WHERE workspace_id=$1 AND assistant_id=$2 AND plan_id=$3`,
      [c.id, c.assistantId, c.planId],
    )
  ).rows[0];
  if (
    !found ||
    found.state !== 'awaiting-approval' ||
    found.revision !== head.revision ||
    !found.live ||
    found.done ||
    (await tariff(db))?.version !== found.tariff_version ||
    !(await withinLimit(db, c.id, found.cost_paise))
  )
    return 409;
  const { approvedAt } = (
    await db.query(
      `INSERT INTO assistant_plan_approvals(workspace_id,plan_id,actor_id,cost_paise) VALUES($1,$2,$3,$4)
 RETURNING approved_at AS "approvedAt"`,
      [c.id, c.planId, actor, found.cost_paise],
    )
  ).rows[0];
  return { planId: c.planId, state: 'approved', costPaise: found.cost_paise, approvedAt };
}
