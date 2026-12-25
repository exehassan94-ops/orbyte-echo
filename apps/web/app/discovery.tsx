import { useEffect, useRef, useState } from 'react';
import { workspaces } from '@orbyte-echo/contracts';
import Website from './website';
import { billingTime } from './billing-time';
import './crm.css';
import './discovery.css';
type Run = Awaited<ReturnType<typeof workspaces.discover>>;
type Props = { id: string; bearer: string; timezone: string; expire: () => void };
const options = {
  city: ['All', 'Delhi', 'Pune', 'Mumbai'],
  sector: ['All', 'Retail', 'Health'],
  budget: ['1', '2', '3', '4', '5', '6'],
};
const labels = { city: 'City', sector: 'Sector', budget: 'Source budget' };
export default function Discovery({ id, bearer, timezone, expire }: Props) {
  const [saved, setSaved] = useState<Run[]>();
  const [current, select] = useState<Run>();
  const [filters, setFilters] = useState({ city: 'All', sector: 'All', budget: '3' });
  const [error, fail] = useState('');
  const [busy, setBusy] = useState(true);
  const pending = useRef('');
  const active = useRef<AbortController | null>(null);
  async function request(submit: boolean) {
    if (active.current) return;
    const control = new AbortController();
    active.current = control;
    setBusy(true);
    fail('');
    const signal = AbortSignal.any([control.signal, AbortSignal.timeout(15000)]);
    try {
      if (submit) {
        pending.current ||= crypto.randomUUID();
        const result = await workspaces.discover(
          bearer,
          id,
          { ...filters, requestId: pending.current },
          signal,
        );
        if (control.signal.aborted) return;
        pending.current = '';
        select(result);
        setSaved((previous) =>
          [result, ...previous!.filter((r) => r.requestId !== result.requestId)].slice(0, 20),
        );
      } else {
        const page = await workspaces.savedSearches(bearer, id, signal);
        if (!control.signal.aborted) setSaved(page.searches);
      }
    } catch (e) {
      if (control.signal.aborted) return;
      const status = (e as { status?: number } | null)?.status;
      if (status === 401) {
        expire();
        return;
      }
      if (status === 409) {
        pending.current = '';
        fail(
          'This request was already used for different filters. Submit again to start a new search.',
        );
        return;
      }
      if (status === 403) {
        setSaved(undefined);
        select(undefined);
      }
      fail(
        status === 403
          ? 'An active plan and owner or administrator access are required.'
          : 'Unable to confirm the search. Please retry.',
      );
    } finally {
      if (!control.signal.aborted) {
        active.current = null;
        setBusy(false);
      }
    }
  }
  useEffect(() => {
    void request(false);
    return () => {
      active.current?.abort();
      active.current = null;
    };
  }, [id, bearer]);
  function choose(r: Run) {
    pending.current = '';
    fail('');
    select(r);
    setFilters({ city: r.city, sector: r.sector, budget: r.budget });
  }
  return (
    <section className="crm discovery" aria-label="Business discovery">
      <div className="micro">Synthetic directories · Local preview</div>
      <h2>Find businesses</h2>
      <p>
        Each source record uses one simulation unit, including duplicates. No charges, calls or CRM
        changes.
      </p>
      {busy && (
        <p role="status" className="checking">
          Loading discovery…
        </p>
      )}
      {error && (
        <p role="alert">
          {error}{' '}
          {!saved && (
            <button className="secondary" disabled={busy} onClick={() => void request(false)}>
              Retry
            </button>
          )}
        </p>
      )}
      {saved && (
        <>
          <fieldset disabled={busy}>
            <legend>Search filters</legend>
            <form
              onSubmit={(e) => {
                e.preventDefault();
                void request(true);
              }}
            >
              {(['city', 'sector', 'budget'] as const).map((k) => (
                <label key={k}>
                  {labels[k]}
                  <select
                    value={filters[k]}
                    onChange={(e) => {
                      pending.current = '';
                      select(undefined);
                      fail('');
                      setFilters({ ...filters, [k]: e.target.value });
                    }}
                  >
                    {options[k].map((o) => (
                      <option key={o}>{o}</option>
                    ))}
                  </select>
                </label>
              ))}
              <button type="submit" className="action">
                Search and save
              </button>
            </form>
            <small>
              Maximum {filters.budget} source {filters.budget === '1' ? 'record' : 'records'} · ₹0
            </small>
          </fieldset>
          {current && (
            <div aria-live="polite">
              <h3>
                {current.results.length} {current.results.length === 1 ? 'business' : 'businesses'}{' '}
                · {current.used} of {current.budget} units used
              </h3>
              {!current.results.length && <p>No matches. Try a broader filter.</p>}
              {current.results.map((row, position) => (
                <article key={current.requestId + position}>
                  <div className="micro">
                    {row.city} / {row.sector}
                  </div>
                  <h3>{row.name}</h3>
                  {row.sources.map((s) => (
                    <p key={s.source}>
                      {s.source} · Observed{' '}
                      <time dateTime={s.observedAt}>{billingTime(s.observedAt, timezone)}</time>{' '}
                      {timezone}
                    </p>
                  ))}
                  <Website
                    sourceCount={row.sources.length}
                    id={id}
                    bearer={bearer}
                    requestId={current.requestId}
                    position={position}
                    timezone={timezone}
                    expire={expire}
                  />
                </article>
              ))}
            </div>
          )}
          <h3>Saved searches</h3>
          {!saved.length ? (
            <p>No saved searches yet.</p>
          ) : (
            <>
              <p>Reopen any of the last 20 searches without using units.</p>
              {saved.map((r) => (
                <div key={r.requestId} className="crm-bar">
                  <button className="secondary" disabled={busy} onClick={() => choose(r)}>
                    {r.city} · {r.sector} · {r.budget} {r.budget === '1' ? 'unit' : 'units'}
                  </button>
                  <small>
                    {billingTime(r.createdAt, timezone)} {timezone}
                  </small>
                </div>
              ))}
            </>
          )}
        </>
      )}
    </section>
  );
}
