import type { PoolClient } from 'pg';
import type { Command } from './workspace-http.js';

type Window = { start: string; end: string; timezone: string };
type Input = Window & {
  now: Date;
  active: boolean;
  recipient: string | null;
  channel: string;
  evidence: { withdrawn: boolean; expiresAt: Date } | undefined;
  suppressed: boolean;
  review: boolean;
};

// A preview is an explanation, never a dispatch token.
export function exclusions(input: Input) {
  const { now, active, recipient, channel, evidence, suppressed, review, start, end, timezone } =
    input;
  const reasons: string[] = [];
  if (suppressed) reasons.push('suppressed');
  else if (!recipient) reasons.push('missing-recipient');
  else if (!evidence) reasons.push('missing-evidence');
  else if (evidence.withdrawn) reasons.push('withdrawn');
  else if (now >= evidence.expiresAt) reasons.push('expired');
  else if (!active) reasons.push('evidence-mismatch');
  if (review) reasons.push('manual-review');
  if (channel === 'voice') {
    const local = new Intl.DateTimeFormat('en-GB', {
      timeZone: timezone,
      hour: '2-digit',
      minute: '2-digit',
      hourCycle: 'h23',
    }).format(now);
    if (local < start || local >= end) reasons.push('outside-window');
  }
  return [...reasons, 'delivery-disabled'];
}

export async function currentReview(db: PoolClient, c: Command) {
  const { rows } = await db.query(
    `SELECT id,kind FROM policy_decisions WHERE workspace_id=$1 AND lead_id=$2 AND kind<>'preview' ORDER BY sequence_no DESC LIMIT 1`,
    [c.id, c.leadId],
  );
  const last = rows[0];
  return {
    reviewVersion: last?.id ?? '',
    review: last?.kind === 'resolved' ? '' : (last?.kind ?? ''),
  };
}

export async function recordDecision(
  db: PoolClient,
  c: Command,
  actor: string,
  window: Window,
  reasons: string[],
  consentId?: string,
) {
  await db.query(
    `INSERT INTO policy_decisions(workspace_id,lead_id,actor_id,kind,channel,purpose,scope,reasons,consent_id,timezone,window_start,window_end)
 VALUES($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,$12)`,
    [
      c.id,
      c.leadId,
      actor,
      c.review || 'preview',
      c.channel,
      c.purpose,
      c.scope,
      reasons,
      consentId,
      window.timezone,
      window.start,
      window.end,
    ],
  );
}

export async function reviewLead(db: PoolClient, c: Command, actor: string, window: Window) {
  const { reviewVersion, review } = await currentReview(db, c);
  if (c.version !== reviewVersion || Boolean(review) !== (c.review === 'resolved')) return 409;
  await recordDecision(db, c, actor, window, []);
  return { status: 'ok' };
}

// Reuse the original grant, withdrawal and opt-out records, including pre-migration evidence.
export async function history(db: PoolClient, c: Command, timezone: string) {
  const { rows } = await db.query(
    `WITH grants AS (
 SELECT * FROM consents WHERE workspace_id=$1 AND lead_id=$2
 ), entries AS (
 SELECT d.id,d.kind,d.created_at,d.actor_id,d.channel,d.purpose,d.scope,d.reasons,
 g.source,g.reference,g.granted_at,g.expires_at,d.timezone,d.window_start,d.window_end
 FROM policy_decisions d LEFT JOIN grants g ON g.id=d.consent_id
 WHERE d.workspace_id=$1 AND d.lead_id=$2
 UNION ALL
 SELECT id,'granted',recorded_at,actor_id,channel,purpose,scope,'{}',source,reference,granted_at,expires_at,$3,'','' FROM grants
 UNION ALL
 SELECT g.id,'withdrawn',w.withdrawn_at,w.actor_id,g.channel,g.purpose,g.scope,'{}',g.source,g.reference,g.granted_at,g.expires_at,$3,'',''
 FROM withdrawals w JOIN grants g ON g.id=w.consent_id WHERE w.workspace_id=$1 AND w.lead_id=$2
 UNION ALL
 SELECT lead_id,'suppressed',suppressed_at,actor_id,'','','','{}',NULL,NULL,NULL,NULL,$3,'',''
 FROM suppressions WHERE workspace_id=$1 AND lead_id=$2
 ), ordered AS (
 SELECT *,md5(kind||id::text)::uuid AS cursor FROM entries
 )
 SELECT cursor,kind,created_at AS "at",actor_id AS "actorId",channel,purpose,scope,reasons,
 source,reference,granted_at AS "grantedAt",expires_at AS "expiresAt",timezone,window_start AS start,window_end AS "end"
 FROM ordered WHERE $4::uuid IS NULL OR (created_at,cursor)<(SELECT created_at,cursor FROM ordered WHERE cursor=$4)
 ORDER BY created_at DESC,cursor DESC LIMIT 26`,
    [c.id, c.leadId, timezone, c.before],
  );
  return { events: rows.slice(0, 25), hasMore: rows.length > 25 };
}
