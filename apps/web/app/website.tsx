import { useEffect, useRef, useState } from 'react';
import { workspaces } from '@orbyte-echo/contracts';
import Pitch from './pitch';
import { billingTime } from './billing-time';
type Report = Awaited<ReturnType<typeof workspaces.website>>;
type Props = {
  sourceCount: number;
  id: string;
  bearer: string;
  requestId: string;
  position: number;
  timezone: string;
  expire: () => void;
};
function finding(report: Report) {
  switch (report.status) {
    case 'conflict':
      return 'Conflicting evidence. Review both sources before drawing conclusions.';
    case 'known':
      return 'Booking information found';
    case 'removed':
      return 'Website evidence removed. This workspace cannot recapture it.';
    case 'unknown':
      return report.reason === 'timeout'
        ? 'Unknown — the website timed out.'
        : 'Unknown — no supported booking information.';
  }
}
export default function Website({
  sourceCount,
  id,
  bearer,
  requestId,
  position,
  timezone,
  expire,
}: Props) {
  const [report, setReport] = useState<Report>();
  const [saving, setSaving] = useState(false);
  const [confirm, setConfirm] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const active = useRef<AbortController | null>(null);
  useEffect(() => () => active.current?.abort(), []);
  async function run(operation: 'analyze' | 'remove') {
    if (active.current) return;
    const control = new AbortController();
    active.current = control;
    setBusy(true);
    setError('');
    setConfirm(false);
    try {
      const next = await workspaces.website(
        bearer,
        id,
        { requestId, position: String(position), operation },
        AbortSignal.any([control.signal, AbortSignal.timeout(15000)]),
      );
      if (!control.signal.aborted) setReport(next);
    } catch (e) {
      if (control.signal.aborted) return;
      setReport(undefined);
      const status = (e as { status?: number } | null)?.status;
      if (status === 401) expire();
      else
        setError(
          status === 403
            ? 'Access denied. Check your plan and role.'
            : 'Could not confirm the result. Reopen the search or try again.',
        );
    } finally {
      if (!control.signal.aborted) {
        active.current = null;
        setBusy(false);
      }
    }
  }
  return (
    <div className="website">
      <h4>Website · Simulated booking check</h4>
      {busy && (
        <p className="checking" role="status">
          Checking website evidence…
        </p>
      )}
      {error && <p role="alert">{error}</p>}
      {!report ? (
        <button className="secondary" disabled={busy} onClick={() => void run('analyze')}>
          Analyze website
        </button>
      ) : (
        <>
          <p role="status">{finding(report)}</p>
          {report.status !== 'removed' && (
            <>
              <small>
                Captured {billingTime(report.capturedAt, timezone)} {timezone}
              </small>
              {report.evidence.map((e) => (
                <blockquote key={e.page}>
                  <p>“{e.quote}”</p>
                  <small>
                    {e.page} · Observed {billingTime(e.observedAt, timezone)} {timezone}
                  </small>
                </blockquote>
              ))}
              <Pitch
                report={report}
                sourceCount={sourceCount}
                id={id}
                bearer={bearer}
                requestId={requestId}
                position={position}
                busy={saving}
                setBusy={setSaving}
                disabled={busy || confirm}
                invalidate={(status) => {
                  setReport(undefined);
                  if (status === 401) expire();
                  else
                    setError(
                      status === 409
                        ? 'This recommendation changed or was removed. Analyze again to reload.'
                        : 'Access denied. Check your plan and role.',
                    );
                }}
              />
              {confirm ? (
                <>
                  <p>
                    Remove this website report and its recommendation from all searches in this
                    workspace? This cannot be undone. Directory records remain.
                  </p>
                  <div className="crm-bar">
                    <button className="secondary" onClick={() => setConfirm(false)}>
                      Keep evidence
                    </button>
                    <button className="secondary" onClick={() => void run('remove')}>
                      Confirm removal
                    </button>
                  </div>
                </>
              ) : (
                <button
                  className="secondary"
                  disabled={busy || saving}
                  onClick={() => setConfirm(true)}
                >
                  Remove website evidence
                </button>
              )}
            </>
          )}
        </>
      )}
    </div>
  );
}
