import type { PoolClient } from 'pg';
import type { AssistantVersion } from '@orbyte-echo/contracts';
import type { Command } from './workspace-http.js';
import { canAdd } from './quotas.js';
import { planner } from './planner.js';
const columns =
  'assistant_id AS "assistantId",revision,version,published_at AS "publishedAt",profile';
// The caller holds the transaction-scoped workspace lock through quota check and publication.
export async function assistants(db: PoolClient, c: Command, actor: string, role: string) {
  const limit: number | null = (await db.query('SELECT public.assistant_limit() AS capacity'))
    .rows[0].capacity;
  if (!limit) return 403;
  if (c.op === 'retrieve') {
    const current = (
      await db.query(
        `SELECT revision,version,profile->>'escalation' AS fallback FROM assistant_versions
WHERE workspace_id=$1 AND assistant_id=$2 ORDER BY revision DESC LIMIT 1`,
        [c.id, c.assistantId],
      )
    ).rows[0];
    if (current?.version !== c.version.toLowerCase()) return 409;
    const { rows: passages } = await db.query(
      `SELECT source_id AS "sourceId",kind,title,content AS text FROM assistant_passages
 WHERE workspace_id=$1 AND assistant_id=$2 AND revision=$3
 AND terms @> public.passage_terms($4) AND cardinality(public.passage_terms($4))>0
 ORDER BY strpos(lower(content),lower($4))>0 DESC, cardinality(terms),source_id LIMIT 3`,
      [c.id, c.assistantId, current.revision, c.query],
    );
    return { outcome: passages.length ? 'matches' : current.fallback, passages };
  }
  if (c.op === 'planCommand' || c.op === 'approvePlan') {
    const head = (
      await db.query(
        `SELECT revision,version,profile->>'minimumPaise' AS minimum FROM assistant_versions
WHERE workspace_id=$1 AND assistant_id=$2 ORDER BY revision DESC LIMIT 1`,
        [c.id, c.assistantId],
      )
    ).rows[0];
    return head?.version === c.version.toLowerCase() ? planner(db, c, actor, role, head) : 409;
  }
  if (c.op === 'assistantVersion') {
    return (
      (
        await db.query<AssistantVersion>(
          'SELECT ' +
            columns +
            ' FROM assistant_versions WHERE workspace_id=$1 AND assistant_id=$2 AND revision=$3',
          [c.id, c.assistantId, c.revision],
        )
      ).rows[0] ?? 409
    );
  }
  const latest = (
    await db.query<AssistantVersion>(
      'SELECT DISTINCT ON (assistant_id) ' +
        columns +
        ' FROM assistant_versions WHERE workspace_id=$1 ORDER BY assistant_id,revision DESC',
      [c.id],
    )
  ).rows;
  if (c.op === 'assistants') return { limit, assistants: latest };
  const previous = latest.find((row) => row.assistantId === c.assistantId!.toLowerCase());
  if (
    (previous?.version ?? '') !== c.version.toLowerCase() ||
    (!previous && !canAdd({ assistants: limit }, 'assistants', latest.length))
  )
    return 409;
  return (
    await db.query<AssistantVersion>(
      'INSERT INTO assistant_versions(workspace_id,assistant_id,actor_id,revision,profile) VALUES($1,$2,$3,$4,$5) RETURNING ' +
        columns,
      [c.id, c.assistantId, actor, (previous?.revision ?? 0) + 1, c.profile],
    )
  ).rows[0]!;
}
