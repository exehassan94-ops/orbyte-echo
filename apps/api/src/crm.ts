import type { PoolClient } from 'pg';
import type { Command } from './workspace-http.js';
import { canAdd } from './quotas.js';
import { parseCsv } from './csv.js';

async function imports(db: PoolClient, c: Command, actor: string, used: number, limit: number) {
  const rows = parseCsv(c.csv!);
  if (!rows) return 409;
  const valid = rows.filter((r) => !r.error);
  const existing = await db.query(
    'SELECT email,phone FROM leads WHERE workspace_id=$1 AND (email=ANY($2::text[]) OR phone=ANY($3::text[]))',
    [c.id, valid.map((r) => r.email), valid.map((r) => r.phone)],
  );
  const emails = new Set(existing.rows.map((r) => r.email)),
    phones = new Set(existing.rows.map((r) => r.phone));
  for (const row of rows) {
    if (row.error) continue;
    if ((row.email && emails.has(row.email)) || (row.phone && phones.has(row.phone))) {
      row.status = 'duplicate';
      row.error = 'Email or phone already present';
      continue;
    }
    emails.add(row.email);
    phones.add(row.phone);
  }
  const ready = rows
    .filter((r) => r.status === 'ready')
    .map((r) => ({ ...r, key: r.company.toLowerCase() }));
  if (c.mode === 'preview' || !ready.length) return { rows, imported: 0 };
  if (!canAdd({ leads: limit }, 'leads', used, ready.length)) return 409;
  const input = JSON.stringify(ready);
  await db.query(
    `INSERT INTO companies(workspace_id,name,normalized)
 SELECT $1,company,key FROM jsonb_to_recordset($2) AS r(company text,key text)
 WHERE key<>'' ON CONFLICT(workspace_id,normalized) DO NOTHING`,
    [c.id, input],
  );
  await db.query(
    `INSERT INTO leads(workspace_id,owner_id,name,email,phone,company_id)
 SELECT $1,$3,r.name,nullif(r.email,''),nullif(r.phone,''),co.id
 FROM jsonb_to_recordset($2) AS r(name text,email text,phone text,key text)
 LEFT JOIN companies co ON co.workspace_id=$1 AND co.normalized=r.key`,
    [c.id, input, actor],
  );
  return { rows, imported: ready.length };
}

// Membership and the workspace transaction lock are held throughout preview or mutation.
export async function crm(db: PoolClient, c: Command, actor: string) {
  const { id, leadId, op } = c;
  const { limit, used } = (
    await db.query(
      'SELECT public.lead_limit() AS "limit", count(*)::int AS used FROM leads WHERE workspace_id=$1',
      [id],
    )
  ).rows[0];
  if (!limit) return 403;
  if (op === 'importLeads') return imports(db, c, actor, used, limit);
  if (op === 'timeline') {
    const { rows } = await db.query(
      `SELECT kind,stage,owner_id AS "ownerId",actor_id AS "actorId",version,created_at AS "createdAt",
 (SELECT timezone FROM workspaces WHERE id=$1) AS timezone FROM lead_events WHERE workspace_id=$1 AND lead_id=$2 ORDER BY created_at DESC,version DESC LIMIT 100`,
      [id, leadId],
    );
    return rows.length ? { events: rows } : 409;
  }
  if (op === 'updateLead') {
    const result = await db.query(
      `UPDATE leads SET owner_id=$3,stage=$4
 WHERE workspace_id=$1 AND id=$2 AND version=$5 AND (owner_id IS DISTINCT FROM $3 OR stage<>$4)
 AND EXISTS(SELECT FROM memberships WHERE workspace_id=$1 AND user_id=$3 AND role IN ('owner','administrator','manager','sales'))`,
      [id, leadId, c.ownerId, c.stage, c.version],
    );
    return result.rowCount ? { status: 'ok' } : 409;
  }
  const owners = await db.query(
    `SELECT user_id AS "userId",role FROM memberships WHERE workspace_id=$1 AND role IN ('owner','administrator','manager','sales') ORDER BY role,user_id`,
    [id],
  );
  const { rows } = await db.query(
    `SELECT l.id,l.name,coalesce(l.email,'') AS email,coalesce(l.phone,'') AS phone,coalesce(co.name,'') AS company,
 l.owner_id AS "ownerId",l.stage,l.version,false AS "contactAllowed" FROM leads l LEFT JOIN companies co ON co.workspace_id=l.workspace_id AND co.id=l.company_id
 WHERE l.workspace_id=$1 AND ($2::uuid IS NULL OR (l.created_at,l.id)<(SELECT created_at,id FROM leads WHERE workspace_id=$1 AND id=$2))
 ORDER BY l.created_at DESC,l.id DESC LIMIT 26`,
    [id, c.before],
  );
  return { leads: rows.slice(0, 25), owners: owners.rows, hasMore: rows.length > 25, used, limit };
}
