import { useEffect, useRef, useState } from 'react';
import { workspaces } from '@orbyte-echo/contracts';
type Report = Awaited<ReturnType<typeof workspaces.website>>;
type Focus = NonNullable<Report['recommendation']>['focus'];
type Props = {
  report: Report;
  sourceCount: number;
  id: string;
  requestId: string;
  position: number;
  bearer: string;
  disabled: boolean;
  busy: boolean;
  setBusy: (saving: boolean) => void;
  invalidate: (status: number) => void;
};
const questions = {
  booking: 'Would it help to walk through how customers request a booking?',
  'follow-up': 'How would you like to follow up on booking requests?',
  tour: 'Would a short demonstration of a booking assistant be useful?',
};
// One point per independent directory, two only for an unambiguous website observation.
function assess(report: Report) {
  if (report.status === 'conflict')
    return {
      reason: 'Website sources disagree',
      note: 'Resolve the conflicting booking details before suggesting changes.',
      opening: 'Which booking options do you currently offer?',
    };
  if (report.status === 'unknown')
    return {
      reason:
        report.reason === 'timeout'
          ? 'Website unavailable at capture'
          : 'No supported website evidence',
      note: 'Ask how customers currently arrange a booking.',
      opening: 'How do customers currently arrange a booking?',
    };
  const online = report.evidence[0]!.availability === 'online';
  return {
    reason: 'Consistent booking evidence',
    note: online
      ? 'Explore how online requests are confirmed.'
      : 'Check whether customers would benefit from remote booking.',
    opening: online
      ? 'Your website listed online booking. Is that still current?'
      : 'Your website listed in-person booking only. Is that still current?',
  };
}
export default function Pitch({
  report,
  sourceCount,
  id,
  requestId,
  position,
  bearer,
  disabled,
  busy,
  setBusy,
  invalidate,
}: Props) {
  const basis = assess(report);
  const points = report.status === 'known' ? 2 : 0;
  const suggested = points ? 'follow-up' : 'booking';
  const [saved, setSaved] = useState(report.recommendation);
  const [note, setNote] = useState(saved?.note ?? basis.note);
  const [focus, setFocus] = useState<Focus>(saved?.focus ?? suggested);

  const [error, fail] = useState(false);
  const [done, notify] = useState(false);
  const active = useRef<AbortController | null>(null);
  useEffect(() => () => active.current?.abort(), []);
  function edit(text: string, topic: Focus) {
    setNote(text);
    setFocus(topic);
    fail(false);
    notify(false);
  }
  async function save() {
    if (active.current) return;
    const control = new AbortController();
    active.current = control;
    setBusy(true);
    fail(false);
    try {
      const next = await workspaces.saveRecommendation(
        bearer,
        id,
        {
          requestId,
          position: String(position),
          note: note.trim(),
          focus,
          version: saved?.version ?? '',
        },
        AbortSignal.any([control.signal, AbortSignal.timeout(15000)]),
      );
      if (control.signal.aborted) return;
      setSaved(next);
      setNote(next.note);
      notify(true);
    } catch (e) {
      if (control.signal.aborted) return;
      const status = (e as { status?: number } | null)?.status;
      if (status === 401 || status === 403 || status === 409) invalidate(status);
      else fail(true);
    } finally {
      if (!control.signal.aborted) {
        active.current = null;
        setBusy(false);
      }
    }
  }
  return (
    <section className="pitch" aria-label="Pitch preparation">
      <div className="crm-bar">
        <h4>Evidence score</h4>
        <strong>{sourceCount + points} / 4</strong>
      </div>
      <ul>
        <li>+{sourceCount} · One point per directory above</li>
        <li>
          +{points} · {basis.reason}
        </li>
      </ul>
      <small>Measures evidence coverage only. No contact permission or outreach.</small>
      <fieldset disabled={disabled || busy}>
        <legend>Recommendation</legend>
        <label>
          Internal recommendation
          <input maxLength={300} value={note} onChange={(e) => edit(e.target.value, focus)} />
        </label>
        <small>Shared within this workspace. Notes stay out of the pitch.</small>
        <label>
          Pitch focus
          <select value={focus} onChange={(e) => edit(note, e.target.value as Focus)}>
            <option value="booking">Booking process</option>
            <option value="follow-up">Follow-up</option>
            <option value="tour">Assistant demo</option>
          </select>
        </label>
        <div className="crm-bar">
          <button
            className="secondary"
            disabled={!note.trim() || (note.trim() === saved?.note && focus === saved.focus)}
            onClick={() => void save()}
          >
            Save recommendation
          </button>
          <button className="secondary" onClick={() => edit(basis.note, suggested)}>
            Reset suggestion
          </button>
        </div>
      </fieldset>
      {busy && <p role="status">Saving…</p>}
      {done && <p role="status">Saved to this workspace.</p>}
      {error && <p role="alert">Could not save. Check your connection and try again.</p>}
      <h4>Pitch preview</h4>
      <div role="region" aria-label="Pitch preview" aria-live="polite">
        {basis.opening} {questions[focus]}
      </div>
    </section>
  );
}
