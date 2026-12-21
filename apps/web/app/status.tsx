'use client';

import { useEffect, useState } from 'react';
import { checkHealth } from '@orbyte-echo/contracts';

export default function Status() {
  const [attempt, retry] = useState(0);
  const [result, update] = useState<Awaited<ReturnType<typeof checkHealth>>>();
  useEffect(() => {
    const controller = new AbortController();
    const signal = AbortSignal.any([controller.signal, AbortSignal.timeout(5000)]);
    void checkHealth(signal).then((value) => {
      if (!controller.signal.aborted) update(value);
    });
    return () => controller.abort();
  }, [attempt]);
  const state = !result
    ? 'Checking'
    : !result.live
      ? 'Offline'
      : !result.ready
        ? 'Not ready'
        : 'Operational';
  return (
    <section aria-label="System status" className="status">
      <div role="status">
        <div>
          <small>System status</small>
          <strong>
            <i data-state={state} />
            {state}
          </strong>
        </div>
        <div>
          <small>API liveness</small>
          <strong>{!result ? '—' : result.live ? 'Live' : 'Unreachable'}</strong>
        </div>
        <div>
          <small>API readiness</small>
          <strong>{!result ? '—' : result.ready ? 'Ready' : 'Unavailable'}</strong>
        </div>
      </div>
      <button
        disabled={!result}
        onClick={() => {
          update(undefined);
          retry(attempt + 1);
        }}
      >
        <svg
          viewBox="0 0 24 24"
          width="18"
          height="18"
          fill="none"
          stroke="currentColor"
          strokeWidth="2"
          aria-hidden="true"
        >
          <path d="M20 11a8 8 0 1 0-1 5M20 4v7h-7" />
        </svg>
        Check again
      </button>
      {result && state !== 'Operational' && (
        <p className="error" role="alert">
          Check the API connection and try again.
        </p>
      )}
    </section>
  );
}
