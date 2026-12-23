import { useEffect, useRef, useState } from 'react';
import { workspaces } from '@orbyte-echo/contracts';

type Page = Awaited<ReturnType<typeof workspaces.walletEntries>>;
const labels = {
  included: 'Plan credit',
  purchased: 'Top-up',
  promotional: 'Promotion',
  adjust: 'Adjustment',
  hold: 'Reserved',
  release: 'Released',
  settle: 'Settled',
  expired: 'Expired',
  refunded: 'Refunded',
};
export default function Statement({
  bearer,
  id,
  expire,
}: {
  bearer: string;
  id: string;
  expire: (reason?: string) => void;
}) {
  const [page, setPage] = useState<Page>();
  const [busy, loading] = useState(false);
  const [failed, fail] = useState(false);
  const active = useRef<AbortController | null>(null);
  useEffect(() => () => active.current?.abort(), []);
  async function load() {
    if (active.current) return;
    const controller = new AbortController();
    active.current = controller;
    loading(true);
    fail(false);
    try {
      const result = await workspaces.walletEntries(
        bearer,
        id,
        page?.entries.at(-1)?.cursor ?? null,
        AbortSignal.any([controller.signal, AbortSignal.timeout(15000)]),
      );
      if (!controller.signal.aborted)
        setPage({
          entries: [...(page?.entries ?? []), ...result.entries],
          hasMore: result.hasMore,
        });
    } catch (error) {
      if (controller.signal.aborted) return;
      if (
        error &&
        typeof error === 'object' &&
        'status' in error &&
        (error.status === 401 || error.status === 403)
      )
        expire('Sign in again to verify owner access.');
      else fail(true);
    } finally {
      if (!controller.signal.aborted) {
        active.current = null;
        loading(false);
      }
    }
  }
  return (
    <section aria-label="Usage statement">
      <h3>Usage statement</h3>
      {page && !page.entries.length && <p>No wallet events yet.</p>}
      {page?.entries.map((e) => (
        <details key={e.cursor}>
          <summary>
            {labels[e.kind]} · {e.units} min <span>{e.balance} min available</span>
          </summary>
          <p>
            <time dateTime={e.createdAt}>
              {new Date(e.createdAt).toLocaleString('en-IN', { timeZone: e.timezone })}
            </time>{' '}
            · {e.timezone}
          </p>
          <p>
            {e.ratePaise === null
              ? 'No per-minute rate'
              : '₹' + (e.ratePaise / 100).toFixed(2) + ' / min'}
            {e.version && ' · Tariff v' + e.version}
            {e.released > 0 && ' · ' + e.released + ' min released'}
          </p>
          <p>Event · {e.eventId}</p>
          {e.holdId && <p>Reservation · {e.holdId}</p>}
        </details>
      ))}
      {failed && <p role="alert">Usage statement unavailable. Try again.</p>}
      {busy && <p role="status">Loading usage statement…</p>}
      {(!page || page.hasMore) && (
        <button className="secondary" disabled={busy} onClick={() => void load()}>
          {failed ? 'Retry statement' : page ? 'Load older events' : 'View usage statement'}
        </button>
      )}
      {page && (
        <button
          className="secondary"
          disabled={busy}
          onClick={() => {
            setPage(undefined);
            fail(false);
          }}
        >
          Hide statement
        </button>
      )}
    </section>
  );
}
