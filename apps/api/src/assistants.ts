import type { PoolClient } from 'pg';
import type { AssistantVersion } from '@orbyte-echo/contracts';
import type { Command } from './workspace-http.js';
import { canAdd } from './quotas.js';
const columns =
  'assistant_id AS "assistantId",revision,version,published_at AS "publishedAt",profile';
// The caller holds the transaction-scoped workspace lock through quota check and publication.
export async function assistants(db: PoolClient, c: Command, actor: string) {
  const limit: number | null = (await db.query('SELECT public.assistant_limit() AS capacity'))
    .rows[0].capacity;
  if (!limit) return 403;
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
