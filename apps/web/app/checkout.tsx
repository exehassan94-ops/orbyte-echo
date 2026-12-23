'use client';
import { billingTime } from './billing-time';
import { useState, useRef, useEffect } from 'react';
import { workspaces } from '@orbyte-echo/contracts';
import Wallet from './wallet';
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
  const [payment, setPayment] = useState<Awaited<ReturnType<typeof workspaces.verifySandbox>>>();
  const [summary, setSummary] = useState<Summary>();
  const [selection, select] = useState<{ plan: Plan; requestId: string }>();

  const [history, show] = useState<Awaited<ReturnType<typeof workspaces.invoices>>>();
  const [confirm, ask] = useState('');
  const [busy, setBusy] = useState(true);
  const [error, fail] = useState('');
  const current = useRef<AbortController | null>(null);
  async function run(
    order?: typeof selection,
    invoices = false,
    invoiceId?: string,
    verify = false,
  ) {
    if (current.current) return;
    const controller = new AbortController();
    current.current = controller;
    const signal = AbortSignal.any([controller.signal, AbortSignal.timeout(15000)]);
    setBusy(true);
    fail('');
    ask('');
    show(undefined);
    try {
      if (invoiceId) await workspaces.cancelSubscription(bearer, id, { invoiceId }, signal);
      if (invoices) {
        const rows = await workspaces.invoices(bearer, id, signal);
        if (!controller.signal.aborted) show(rows);
      }

      if (verify || (order && summary?.sandbox)) {
        const result = order
          ? await workspaces.startSandbox(
              bearer,
              id,
              { plan: order.plan.name, interval: order.plan.interval, requestId: order.requestId },
              signal,
            )
          : await workspaces.verifySandbox(bearer, id, signal);
        if (controller.signal.aborted) return;
        select(undefined);
        setPayment(result);
      } else if (order) {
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

      if (result.subscription || (!verify && !order)) setPayment(undefined);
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
        verify || (summary?.sandbox && order)
          ? 'Could not confirm payment. Refresh status before retrying.'
          : invoices
            ? 'Could not verify billing changes. Refresh status before retrying.'
            : status === 409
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

  const pending = payment?.status === 'pending' || summary?.sandbox === 'pending';
  const grace = summary?.graceEndsAt;
  return (
    <section className="checkout" aria-label="Monthly subscription">
      <div className="micro">{summary?.sandbox ? 'Razorpay test mode' : 'Simulation only'}</div>
      <p>
        No money changes hands. This preview applies workspace limits for one month without
        automatic renewal or spendable calling credits.
      </p>
      {busy && <p role="status">{selection ? 'Checking simulation…' : 'Checking subscription…'}</p>}
      {error && <p role="alert">{error}</p>}

      {!busy && !error && payment?.status === 'failed' && (
        <p role="alert">Payment link expired or cancelled. No access granted.</p>
      )}
      {!busy &&
        !error &&
        summary &&
        (receipt ? (
          <div className="terms">
            <h2>
              {receipt.plan} {grace ? 'in grace' : 'active'}
            </h2>
            <p>
              ₹{receipt.amountPaise / 100} / month · Version {receipt.version}
            </p>
            <p>
              {grace ? 'Payment failed. Grace ends' : 'Simulated month ends'}{' '}
              <time dateTime={grace ?? receipt.endsAt}>
                {billingTime(grace ?? receipt.endsAt, timezone)} {timezone}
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
        ) : summary.sandbox === 'unavailable' ? (
          <p role="status">Test payment verification is unavailable. Contact the local operator.</p>
        ) : pending ? (
          <div className="terms">
            <h2 role="status">Verification pending</h2>
            <p>
              Only the server can confirm a test payment. Refresh after paying. Do not pay twice.
            </p>
            {payment?.url && (
              <a className="action" href={payment.url} referrerPolicy="no-referrer">
                Open Razorpay test checkout
              </a>
            )}
            <button
              className="secondary"
              onClick={() => void run(undefined, false, undefined, true)}
            >
              Verify payment
            </button>
          </div>
        ) : selection ? (
          <div className="terms">
            <h2>Confirm {selection.plan.name}</h2>
            <p>
              {selection.plan.minutes} included simulated minutes expire at the end of the paid
              month. Expiring allowances come first. No wallet spending is enabled.
            </p>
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
              {summary.sandbox ? 'Start test checkout' : 'Confirm simulation'}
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

      {!busy && !error && !selection && (
        <button
          className="secondary"
          onClick={() => (history ? show(undefined) : void run(undefined, true))}
        >
          {history ? 'Hide invoices' : 'View invoices'}
        </button>
      )}
      {!busy && !error && history && (
        <section aria-label="Simulated invoices">
          {!history.invoices.length && <p>No invoices yet.</p>}
          {history.invoices.map((row) => (
            <article className="terms" key={row.invoiceId}>
              <h2>
                {row.plan} · {row.state}
              </h2>
              <p>Invoice {row.invoiceId}</p>
              <p>
                ₹{row.amountPaise / 100} · {row.minutes} included minutes · Version {row.version}
              </p>
              <p>
                {billingTime(row.startsAt, timezone)} to {billingTime(row.endsAt, timezone)}{' '}
                {timezone}
              </p>
              {row.state === 'refunded' && <p>Fully refunded. This allowance is void.</p>}
              {row.state === 'grace' && <p>No additional minutes during grace.</p>}
              {(row.state === 'paid' || row.state === 'grace' || row.state === 'due') &&
                (confirm === row.invoiceId ? (
                  <div>
                    <p>
                      Stop renewal? Paid access lasts until the end of the month shown above. Grace
                      access ends immediately.
                    </p>
                    <button
                      className="action"
                      onClick={() => void run(undefined, true, row.invoiceId)}
                    >
                      Confirm cancellation
                    </button>
                    <button className="secondary" onClick={() => ask('')}>
                      Keep plan
                    </button>
                  </div>
                ) : (
                  <button className="secondary" onClick={() => ask(row.invoiceId)}>
                    Cancel renewal
                  </button>
                ))}
            </article>
          ))}
        </section>
      )}
      {!busy && !error && !selection && (
        <Wallet timezone={timezone} id={id} bearer={bearer} expire={expire} />
      )}
    </section>
  );
}
