import { useEffect, useRef, useState } from 'react';
import { workspaces } from '@orbyte-echo/contracts';

type Result = Awaited<ReturnType<typeof workspaces.retrieve>>;
type Props = {
  id: string;
  bearer: string;
  assistantId: string;
  version: string;
  expire: () => void;
  reload: () => void;
};

export default function PassageSearch({ id, bearer, assistantId, version, expire, reload }: Props) {
  const [query, setQuery] = useState('');
  const [result, setResult] = useState<Result>();
  const [error, fail] = useState('');
  const [busy, setBusy] = useState(false);
  const pending = useRef<AbortController | null>(null);
  useEffect(
    () => () => {
      pending.current?.abort();
    },
    [],
  );
  async function search() {
    const controller = new AbortController();
    pending.current = controller;
    setBusy(true);
    fail('');
    setResult(undefined);
    try {
      const data = await workspaces.retrieve(
        bearer,
        id,
        assistantId,
        { query: query.trim(), version },
        AbortSignal.any([controller.signal, AbortSignal.timeout(15000)]),
      );
      if (!controller.signal.aborted) setResult(data);
    } catch (e) {
      if (controller.signal.aborted) return;
      const status = (e as { status?: number }).status;
      if (status === 401) {
        expire();
        return;
      }
      if (status === 403) {
        reload();
        return;
      }
      fail(status === 409 ? 'This publication changed.' : 'Search failed. Try again.');
    } finally {
      if (!controller.signal.aborted) {
        setBusy(false);
        pending.current = null;
      }
    }
  }
  return (
    <div className="passage-search">
      <form
        onSubmit={(e) => {
          e.preventDefault();
          void search();
        }}
      >
        <label>
          Search published knowledge
          <input
            type="search"
            required
            maxLength={120}
            disabled={busy}
            value={query}
            onChange={(e) => {
              setQuery(e.target.value);
              setResult(undefined);
              fail('');
            }}
          />
        </label>
        <button className="secondary" disabled={busy || !/[\p{L}\p{N}]/u.test(query)}>
          Find passages
        </button>
      </form>
      <p>
        Use keywords. All words must occur in one passage. Sources cannot change prices or
        permissions.
      </p>
      {busy && (
        <p className="checking" role="status">
          Searching…
        </p>
      )}
      {error && (
        <p role="alert">
          {error}{' '}
          <button className="secondary" onClick={reload}>
            Reload assistants
          </button>
        </p>
      )}
      {result && (
        <div role="status">
          {result.outcome === 'matches' ? (
            result.passages.map((p) => (
              <div className="policy" key={p.sourceId}>
                <h4>
                  {p.kind === 'faq' ? 'FAQ' : 'Document'} · {p.title}
                </h4>
                <p>{p.text}</p>
                <small>Source ID · {p.sourceId}</small>
              </div>
            ))
          ) : (
            <p>
              No matching passage.{' '}
              {result.outcome === 'clarify'
                ? 'Ask for clarification before handing off.'
                : 'Refer to a person.'}
            </p>
          )}
        </div>
      )}
    </div>
  );
}
