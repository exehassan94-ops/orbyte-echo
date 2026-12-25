import type { PoolClient } from 'pg';
import { analyzeWebsite } from '@orbyte-echo/providers';
import type { Command } from './workspace-http.js';

// Serialized by the parent workspace lock. A stale version cannot replace another editor's draft.
async function save(db: PoolClient, c: Command, actor: string, key: string[]) {
  const values = [...key, actor, c.note, c.focus];
  const result = c.version
    ? await db.query(
        'UPDATE recommendations SET actor_id=$5,note=$6,focus=$7,version=gen_random_uuid(),updated_at=clock_timestamp() WHERE ' +
          scope +
          ' AND version=$8 RETURNING note,focus,version',
        [...values, c.version],
      )
    : await db.query(
        'INSERT INTO recommendations(workspace_id,business,city,sector,actor_id,note,focus) VALUES($1,$2,$3,$4,$5,$6,$7) ON CONFLICT DO NOTHING RETURNING note,focus,version',
        values,
      );
  return result.rows[0] ?? 409;
}
const scope = 'workspace_id=$1 AND business=$2 AND city=$3 AND sector=$4';
const fields = 'captured_at AS "capturedAt", evidence';
// Membership, plan and workspace lock are checked by discovery. No URL or client claims are accepted.
export async function website(db: PoolClient, c: Command, actor: string) {
  const match = (
    await db.query(
      'SELECT results -> $3::int AS item FROM discovery_runs WHERE workspace_id=$1 AND request_id=$2',
      [c.id, c.requestId, c.position],
    )
  ).rows[0]?.item;
  if (!match) return 409;
  const key = [c.id, match.name, match.city, match.sector];
  let row = (await db.query('SELECT ' + fields + ' FROM website_evidence WHERE ' + scope, key))
    .rows[0];
  if (c.op === 'saveRecommendation') return row?.evidence ? save(db, c, actor, key) : 409;
  if (!row) {
    if (c.operation === 'remove') return 409;
    const report = analyzeWebsite(match.name);
    row = (
      await db.query(
        'INSERT INTO website_evidence(workspace_id,business,city,sector,actor_id,evidence) VALUES($1,$2,$3,$4,$5,$6) RETURNING ' +
          fields,
        [...key, actor, report],
      )
    ).rows[0];
  } else if (c.operation === 'remove' && row.evidence) {
    row = (
      await db.query(
        'UPDATE website_evidence SET evidence=NULL,removed_at=clock_timestamp(),removed_by=$5 WHERE ' +
          scope +
          ' RETURNING ' +
          fields,
        [...key, actor],
      )
    ).rows[0];
  }
  const draft = row.evidence
    ? (await db.query('SELECT note,focus,version FROM recommendations WHERE ' + scope, key)).rows[0]
    : null;
  return {
    ...(draft ? { recommendation: draft } : {}),
    capturedAt: row.capturedAt,
    ...(row.evidence ?? { status: 'removed', reason: 'removed', evidence: [] }),
  };
}
