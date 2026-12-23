'use client';
import { billingTime } from './billing-time';
import Statement from './statement';
import { useEffect, useRef, useState } from 'react';
import { workspaces } from '@orbyte-echo/contracts';
type Summary = Awaited<ReturnType<typeof workspaces.walletSummary>>;
const money = (paise: number) => '₹' + (paise / 100).toFixed(2);
export default function Wallet({
  id,
  bearer,
  timezone = 'Asia/Kolkata',
  expire,
}: {
  id: string;
  bearer: string;
  timezone?: string | undefined;
  expire: (reason?: string) => void;
}) {
  const [data, setData] = useState<Summary>();
  const [open, toggle] = useState(false);
  const [busy, loading] = useState(false);
  const [error, fail] = useState('');
  const [message, announce] = useState('');
  const [order, confirm] = useState('');
  const [limit, changeLimit] = useState('');
  const [threshold, changeThreshold] = useState('');
  const active = useRef<AbortController | null>(null);
  useEffect(
    () => () => {
      active.current?.abort();
    },
    [],
  );
  async function run(mode: 'read' | 'save' | 'buy') {
    if (active.current) return;
    const controller = new AbortController();
    active.current = controller;
    const signal = AbortSignal.any([controller.signal, AbortSignal.timeout(15000)]);
    toggle(true);
    loading(true);
    fail('');
    announce('');
    try {
      const result =
        mode === 'buy'
          ? await workspaces.topUp(bearer, id, { requestId: order }, signal)
          : mode === 'save'
            ? await workspaces.saveLimits(
                bearer,
                id,
                {
                  limitPaise: String(Math.round(Number(limit) * 100)),
                  threshold,
                  version: data!.version,
                },
                signal,
              )
            : await workspaces.walletSummary(bearer, id, signal);
      if (controller.signal.aborted) return;
      if (mode === 'buy' && !result.invoices.some((i) => i.requestId === order))
        throw Error('Missing invoice');
      setData(result);
      changeLimit((result.limitPaise / 100).toFixed(2));
      changeThreshold(String(result.threshold));
      if (order && result.invoices.some((i) => i.requestId === order)) {
        confirm('');
        announce('Test top-up confirmed.');
      } else if (mode === 'save') announce('Limits saved.');
    } catch (e) {
      if (controller.signal.aborted) return;
      const status = e && typeof e === 'object' && 'status' in e ? e.status : null;
      if (status === 401 || status === 403) {
        expire('Sign in again to verify owner access.');
        return;
      }
      fail(
        status === 409
          ? 'Wallet changed. Refresh before continuing.'
          : 'Unable to confirm wallet status. Refresh before retrying.',
      );
    } finally {
      if (!controller.signal.aborted) {
        loading(false);
        active.current = null;
      }
    }
  }
  if (!open)
    return (
      <button className="secondary" onClick={() => void run('read')}>
        Open wallet
      </button>
    );
  return (
    <section className="terms wallet" aria-label="Calling wallet">
      <p className="micro">Calling wallet · Simulation</p>
      {busy ? (
        <p role="status">Checking wallet…</p>
      ) : error ? (
        <p role="alert">{error}</p>
      ) : (
        data && (
          <>
            <h2>{data.available} minutes available</h2>
            <p>
              {data.held} held · {money(data.reservedPaise)} reserved
            </p>
            {data.available <= data.threshold && (
              <p role="alert">Low balance. Review your calling credits.</p>
            )}
            {data.reviewCount > 0 && (
              <p role="status">Ledger items awaiting review · {data.reviewCount}</p>
            )}
            <p>
              {money(data.spentPaise)} used this month · {money(data.limitPaise)} limit
            </p>
            {data.spentPaise + data.reservedPaise >= data.limitPaise && (
              <p role="status">New reservations paused at the spending limit.</p>
            )}
            {message && <p role="status">{message}</p>}
            {order && data.canBuy ? (
              <div>
                <h3>10 calling minutes · ₹10 test total</h3>
                <p>
                  No real charge, taxes or refunds. Up to 10 packs per calendar month (India).
                  Credits never expire while the workspace exists. Expiring credits are used first.
                  No subscription changes.
                </p>
                <button className="action" onClick={() => void run('buy')}>
                  Confirm test top-up
                </button>
                <button className="secondary" onClick={() => confirm('')}>
                  Go back
                </button>
              </div>
            ) : (
              <>
                <form
                  onSubmit={(e) => {
                    e.preventDefault();
                    void run('save');
                  }}
                >
                  <label>
                    Monthly limit (₹, IST)
                    <input
                      required
                      type="number"
                      min="0"
                      max="1000000"
                      step="0.01"
                      value={limit}
                      onChange={(e) => changeLimit(e.target.value)}
                    />
                  </label>
                  <label>
                    Alert at or below (minutes)
                    <input
                      required
                      type="number"
                      min="0"
                      max="1000000"
                      step="1"
                      value={threshold}
                      onChange={(e) =>
                        changeThreshold(e.target.value === '' ? '' : String(Number(e.target.value)))
                      }
                    />
                  </label>
                  <button className="secondary">Save limits</button>
                </form>
                {data.canBuy ? (
                  <button className="action" onClick={() => confirm(crypto.randomUUID())}>
                    Add 10 minutes
                  </button>
                ) : (
                  <p>
                    Test packs require a paid month, simulation mode and remaining pack capacity.
                  </p>
                )}
              </>
            )}
            <Statement id={id} bearer={bearer} expire={expire} />
            <h3>Test top-up invoices</h3>
            {!data.invoices.length && <p>No top-ups yet.</p>}
            {data.invoices.map((i) => (
              <article key={i.invoiceId}>
                <strong>
                  {money(i.amountPaise)} · {i.minutes} minutes
                </strong>
                <p>
                  {billingTime(i.createdAt, timezone)} {timezone}· {i.invoiceId}
                </p>
              </article>
            ))}
          </>
        )
      )}
      {!busy && (
        <>
          <button className="secondary" onClick={() => void run('read')}>
            Refresh wallet
          </button>
          <button
            className="secondary"
            onClick={() => {
              toggle(false);
              confirm('');
            }}
          >
            Close wallet
          </button>
        </>
      )}
    </section>
  );
}
