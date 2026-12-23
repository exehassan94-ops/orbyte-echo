'use client';
import { billingTime } from './billing-time';
import { useState, useRef, useEffect } from 'react';
import { workspaces } from '@orbyte-echo/contracts';
import { plans } from './plans';
import './checkout.css';
type Plan = (typeof plans)[number];
type Summary = Awaited<ReturnType<typeof workspaces.subscription>>;
export default function Checkout({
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
  const [summary, setSummary] = useState<Summary>();
  const [selection, select] = useState<{ plan: Plan; requestId: string }>();
  const [busy, setBusy] = useState(true);
  const [error, fail] = useState('');
  const current = useRef<AbortController | null>(null);
  async function run(order?: typeof selection) {
    if (current.current) return;
    const controller = new AbortController();
    current.current = controller;
    const signal = AbortSignal.any([controller.signal, AbortSignal.timeout(15000)]);
    setBusy(true);
    fail('');
    try {
      if (order) {
        await workspaces.checkout(
          bearer,
          id,
          { plan: order.plan.name, interval: order.plan.interval, requestId: order.requestId },
          signal,
        );
        if (controller.signal.aborted) return;
      }
      const result = await workspaces.subscription(bearer, id, signal);
      if (controller.signal.aborted) return;
      setSummary(result);
      if (result.subscription) select(undefined);
    } catch (reason) {
      if (controller.signal.aborted) return;
      const status =
        typeof reason === 'object' && reason !== null && 'status' in reason
          ? reason.status
          : undefined;
      if (status === 401 || status === 403) {
        expire('Sign in again to verify owner access.');
        return;
      }
      if (status === 409) select(undefined);
      fail(
        status === 409
          ? 'A subscription is already active or this reference was used. Refresh its status.'
          : order
            ? 'Could not confirm checkout. Check status before retrying.'
            : 'Could not load subscription status.',
      );
    } finally {
      if (!controller.signal.aborted) {
        setBusy(false);
        current.current = null;
      }
    }
  }
  useEffect(() => {
    void run();
    return () => {
      current.current?.abort();
      current.current = null;
    };
  }, []);
  const receipt = summary?.subscription;

  return (
    <section className="checkout" aria-label="Monthly subscription">
      <div className="micro">Simulation only</div>
      <p>
        No money changes hands. This preview applies workspace limits for one month without
        automatic renewal or spendable calling credits.
      </p>
      {busy && <p role="status">{selection ? 'Checking simulation…' : 'Checking subscription…'}</p>}
      {error && <p role="alert">{error}</p>}
      {!busy &&
        !error &&
        summary &&
        (receipt ? (
          <div className="terms">
            <h2>{receipt.plan} active</h2>
            <p>
              ₹{receipt.amountPaise / 100} / month · Version {receipt.version}
            </p>
            <p>
              Simulated month ends{' '}
              <time dateTime={receipt.endsAt}>
                {billingTime(receipt.endsAt, timezone)} {timezone}
              </time>
              .
            </p>
            <p>
              {summary.members} of {receipt.memberLimit} seats used
            </p>
            {summary.members > receipt.memberLimit && (
              <p role="status">
                Over quota. Existing members keep access. Remove members before adding another.
              </p>
            )}
          </div>
        ) : selection ? (
          <div className="terms">
            <h2>Confirm {selection.plan.name}</h2>
            <p>
              ₹{selection.plan.price} / month · {summary.members} of {selection.plan.members} seats
              used
            </p>
            {summary.members > selection.plan.members && (
              <p role="alert">
                Existing members keep access. New invitations and joins will be blocked until seats
                are available.
              </p>
            )}
            <button className="action" onClick={() => void run(selection)}>
              Confirm simulation
            </button>{' '}
            <button className="secondary" onClick={() => select(undefined)}>
              Cancel
            </button>
          </div>
        ) : (
          <div className="plan-pair">
            {plans.map((plan) => (
              <article className="terms" key={plan.name}>
                <h2>{plan.name}</h2>
                <strong>₹{plan.price} / month</strong>
                <p>
                  {plan.members} {plan.members === 1 ? 'seat' : 'seats'} including owner
                  <br />
                  {plan.assistants} published {plan.assistants === 1 ? 'assistant' : 'assistants'}
                  <br />
                  {plan.leads.toLocaleString('en-IN')} stored leads
                  <br />
                  {plan.campaigns} active campaigns
                </p>
                <button
                  className={plan.advanced ? 'action' : 'secondary'}
                  onClick={() => select({ plan, requestId: crypto.randomUUID() })}
                >
                  Choose {plan.name}
                </button>
              </article>
            ))}
          </div>
        ))}
      {!busy && (
        <button className="secondary" onClick={() => void run()}>
          Refresh status
        </button>
      )}
    </section>
  );
}
