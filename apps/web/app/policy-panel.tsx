import { useState } from 'react';
import { workspaces } from '@orbyte-echo/contracts';
type Preview = Awaited<ReturnType<typeof workspaces.eligibility>>;
type History = Awaited<ReturnType<typeof workspaces.policyHistory>>;
type Action = Parameters<typeof workspaces.reviewLead>[2]['review'];
const reasons = {
  'missing-recipient': 'No recipient for this channel.',
  'missing-evidence': 'No evidence for this channel, purpose and scope.',
  expired: 'Permission expired.',
  withdrawn: 'Permission withdrawn.',
  suppressed: 'Opt-out applies to every channel.',
  'evidence-mismatch': 'Evidence does not match the current recipient or time.',
  'manual-review': 'Manual review is pending for this lead.',
  'outside-window': 'Outside daily calling hours.',
  'delivery-disabled': 'Live delivery is disabled.',
};
const labels = {
  preview: 'Permission checked',
  granted: 'Permission recorded',
  withdrawn: 'Permission withdrawn',
  suppressed: 'All channels suppressed',
  'verify-source': 'Review requested · Evidence source',
  'verify-recipient': 'Review requested · Recipient identity',
  resolved: 'Review resolved',
};
type Props = {
  id: string;
  bearer: string;
  leadId: string;
  preview: Preview;
  voice: boolean;
  run: (task: (signal: AbortSignal) => Promise<void>, conflict?: string) => Promise<void>;
  refresh: (signal: AbortSignal) => Promise<void>;
};
export function PolicyPanel({ id, bearer, leadId, preview, voice, run, refresh }: Props) {
  const [audit, show] = useState<History>();
  const [reason, set] = useState<Action>('verify-source');
  const [stale, mark] = useState(false);
  function review() {
    void run(async (signal) => {
      mark(true);
      await workspaces.reviewLead(
        bearer,
        id,
        { leadId, version: preview.reviewVersion, review: preview.review ? 'resolved' : reason },
        signal,
      );
      await refresh(signal);
    }, 'Review changed. Check permission again.');
  }
  function load() {
    void run(async (signal) => {
      const next = await workspaces.policyHistory(
        bearer,
        id,
        leadId,
        audit?.events.at(-1)?.cursor ?? null,
        signal,
      );
      show({ ...next, events: [...(audit?.events ?? []), ...next.events] });
    });
  }
  return (
    <section className="policy" aria-label="Contact policy">
      <h4>Outreach blocked</h4>
      {voice && (
        <p>
          Daily calling window · {preview.start}–{preview.end} · {preview.timezone}
        </p>
      )}
      <ul>
        {preview.reasons.map((r) => (
          <li key={r}>{reasons[r]}</li>
        ))}
      </ul>
      {preview.review ? (
        <p>
          Review pending ·{' '}
          {preview.review === 'verify-source' ? 'Evidence source' : 'Recipient identity'}. Resolving
          this hold does not grant permission.
        </p>
      ) : (
        <label>
          Review reason
          <select value={reason} onChange={(e) => set(e.target.value as Action)}>
            <option value="verify-source">Evidence source</option>
            <option value="verify-recipient">Recipient identity</option>
          </select>
        </label>
      )}
      <button type="button" className="secondary" disabled={stale} onClick={review}>
        {preview.review ? 'Resolve manual review' : 'Request manual review'}
      </button>
      <button
        type="button"
        className="secondary"
        onClick={() => (audit ? show(undefined) : load())}
      >
        {audit ? 'Hide audit history' : 'View audit history'}
      </button>
      {audit && (
        <section aria-label="Lead policy history">
          <h4>Audit history · All channels</h4>
          {audit.events.map((e) => (
            <details key={e.cursor}>
              <summary>
                {labels[e.kind]} ·{' '}
                {new Date(e.at).toLocaleString('en-IN', { timeZone: e.timezone })} · {e.timezone}
              </summary>
              <p>Actor · {e.actorId}</p>
              {e.channel && (
                <p>
                  {e.channel} · {e.purpose} · {e.scope}
                </p>
              )}
              {e.source && (
                <p>
                  {e.source} · {e.reference}
                </p>
              )}
              {e.grantedAt && e.expiresAt && (
                <p>
                  Evidence period ·{' '}
                  {new Date(e.grantedAt).toLocaleString('en-IN', { timeZone: e.timezone })} –{' '}
                  {new Date(e.expiresAt).toLocaleString('en-IN', { timeZone: e.timezone })}
                </p>
              )}
              {e.channel === 'voice' && e.start && (
                <p>
                  Calling window · {e.start}–{e.end}
                </p>
              )}
              {e.reasons.map((r) => (
                <p key={r}>{reasons[r]}</p>
              ))}
            </details>
          ))}
          {audit.hasMore && (
            <button className="secondary" onClick={load}>
              Older decisions
            </button>
          )}
        </section>
      )}
    </section>
  );
}
