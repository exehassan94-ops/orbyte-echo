import { history, reviewLead, currentReview, recordDecision, exclusions } from './policy.js';
import type { PoolClient } from 'pg';
import type { Command } from './workspace-http.js';

type Target = {
  leadId: string;
  recipient: string;
  channel: string;
  scope: string;
  purpose: string;
};
type Evidence = Target & {
  id: string;
  grantedAt: Date;
  expiresAt: Date;
  withdrawn: boolean;
  withdrawnAt: Date | null;
  source: string;
  reference: string;
};

// The permission gate alone can never authorize delivery.
export function permissionActive(
  target: Target,
  e: Evidence | undefined,
  suppressed: boolean,
  now: Date,
) {
  return (
    !!e &&
    !suppressed &&
    !e.withdrawn &&
    !!target.recipient &&
    target.leadId === e.leadId &&
    target.recipient === e.recipient &&
    target.channel === e.channel &&
    target.purpose === e.purpose &&
    target.scope === e.scope &&
    e.grantedAt <= now &&
    now < e.expiresAt
  );
}

const accepted = { status: 'ok' };
async function optOut(db: PoolClient, c: Command, actor: string) {
  // A composite FK checks ownership even when the plan has expired and CRM reads are unavailable.
  try {
    if (c.op === 'suppress')
      await db.query(
        'INSERT INTO suppressions(workspace_id,lead_id,actor_id) VALUES($1,$2,$3) ON CONFLICT DO NOTHING',
        [c.id, c.leadId, actor],
      );
    else
      await db.query(
        'INSERT INTO withdrawals(workspace_id,lead_id,actor_id,consent_id) VALUES($1,$2,$3,$4) ON CONFLICT DO NOTHING',
        [c.id, c.leadId, actor, c.consentId],
      );
    return accepted;
  } catch (e) {
    if (e && typeof e === 'object' && 'code' in e && e.code === '23503') return 409;
    throw e;
  }
}

// Run inside the membership-verified workspace transaction, after acquiring its advisory lock.
export async function permissions(db: PoolClient, c: Command, actor: string) {
  if (c.op === 'withdrawConsent' || c.op === 'suppress') return optOut(db, c, actor);
  const { id, leadId, channel, purpose, scope } = c;
  const params = [id, leadId, channel, purpose, scope];
  const { rows } = await db.query(
    `SELECT l.id AS "leadId",CASE WHEN $3='voice' THEN l.phone ELSE l.email END AS recipient,
 w.timezone,to_char(w.call_start,'HH24:MI') AS start,to_char(w.call_end,'HH24:MI') AS "end",statement_timestamp() AS instant,
 EXISTS(SELECT FROM suppressions s WHERE s.workspace_id=l.workspace_id AND s.lead_id=l.id) AS suppressed
 FROM leads l JOIN workspaces w ON w.id=l.workspace_id WHERE l.workspace_id=$1 AND l.id=$2`,
    params.slice(0, 3),
  );
  if (!rows.length) return 409;
  const { recipient, timezone, instant, suppressed } = rows[0];

  const { start, end } = rows[0];
  const window = { start, end, timezone };
  if (c.op === 'policyHistory') return history(db, c, timezone);
  if (c.op === 'reviewLead') return reviewLead(db, c, actor, window);
  const evidence = (
    await db.query<Evidence>(
      `SELECT c.id,c.lead_id AS "leadId",c.recipient,c.channel,c.purpose,c.scope,c.source,c.reference,
 c.granted_at AS "grantedAt",c.expires_at AS "expiresAt",r.withdrawn_at AS "withdrawnAt",r.withdrawn_at IS NOT NULL AS withdrawn
 FROM consents c LEFT JOIN withdrawals r ON r.workspace_id=c.workspace_id AND r.lead_id=c.lead_id AND r.consent_id=c.id
 WHERE c.workspace_id=$1 AND c.lead_id=$2 AND c.channel=$3 AND c.purpose=$4 AND c.scope=$5
 ORDER BY c.recorded_at DESC,c.id DESC LIMIT 1`,
      params,
    )
  ).rows[0];
  const active = permissionActive(
    { recipient, leadId: rows[0].leadId, channel: channel!, purpose: purpose!, scope: scope! },
    evidence,
    suppressed,
    instant,
  );
  if (c.op === 'eligibility') {
    const state = await currentReview(db, c);
    const reasons = exclusions({
      ...window,
      now: instant,
      active,
      recipient,
      channel: channel!,
      evidence,
      suppressed,
      review: !!state.review,
    });
    await recordDecision(db, c, actor, window, reasons, evidence?.id);
    return {
      ...state,
      start,
      end,
      reasons,
      permissionActive: active,
      contactAllowed: false,
      suppressed,
      consentId: active ? evidence!.id : null,
      expiresAt: active ? evidence!.expiresAt : null,
      timezone,
    };
  }
  const granted = new Date(c.grantedAt!),
    expires = new Date(c.expiresAt!);
  if (!recipient || suppressed || granted > instant || expires <= instant) return 409;
  if (active)
    return evidence!.reference === c.reference &&
      evidence!.source === c.source &&
      +evidence!.grantedAt === +granted &&
      +evidence!.expiresAt === +expires
      ? accepted
      : 409;
  if (evidence && granted <= (evidence.withdrawnAt ?? evidence.expiresAt)) return 409;
  const result = await db.query(
    `INSERT INTO consents(workspace_id,lead_id,channel,purpose,scope,recipient,actor_id,source,reference,granted_at,expires_at)
 VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11) ON CONFLICT(workspace_id,reference) DO NOTHING`,
    [...params, recipient, actor, c.source, c.reference, granted, expires],
  );
  return result.rowCount ? accepted : 409;
}
