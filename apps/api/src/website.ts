import type { PoolClient } from 'pg';
import { analyzeWebsite } from '@orbyte-echo/providers';
import type { Command } from './workspace-http.js';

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
  return {
    capturedAt: row.capturedAt,
    ...(row.evidence ?? { status: 'removed', reason: 'removed', evidence: [] }),
  };
}
