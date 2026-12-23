import { cleanup, fireEvent, screen, render, waitFor } from '@testing-library/react';
import { it, expect, vi, afterEach } from 'vitest';
import { workspaces } from '@orbyte-echo/contracts';
import Checkout from '../app/checkout';
const view = () => render(<Checkout id="a" bearer="synthetic" expire={expire} />);
const expire = vi.fn();
const click = async (name: string) => fireEvent.click(await screen.findByRole('button', { name }));
const basic = {
  plan: 'Basic',
  version: 1,
  amountPaise: 39900,
  memberLimit: 1,
  simulated: true,
  endsAt: '2030-03-01T00:00:00.000Z',
  interval: 'month',
} as const;
afterEach(() => {
  cleanup();
  vi.restoreAllMocks();
  expire.mockClear();
});
it('confirms before requesting a simulation and reloads the seat status', async () => {
  vi.spyOn(workspaces, 'subscription')
    .mockResolvedValueOnce({ members: 2, subscription: null })
    .mockResolvedValue({ members: 2, subscription: basic });
  const post = vi.spyOn(workspaces, 'checkout').mockResolvedValue(basic);
  view();
  await click('Choose Premium');
  await click('Cancel');
  expect(post).not.toHaveBeenCalled();
  await click('Choose Basic');
  expect(screen.getByText(/existing members/i)).toBeTruthy();
  await click('Confirm simulation');
  await screen.findByText('Basic active');
  expect(post).toHaveBeenCalledWith(
    'synthetic',
    'a',
    { plan: 'Basic', interval: 'month', requestId: expect.any(String) },
    expect.anything(),
  );
  expect(screen.getByText(/over quota/i)).toBeTruthy();
});
it('reads status before offering another attempt and preserves the request ID', async () => {
  vi.spyOn(workspaces, 'subscription')
    .mockRejectedValueOnce(Error())
    .mockResolvedValue({ members: 1, subscription: null });
  const post = vi
    .spyOn(workspaces, 'checkout')
    .mockRejectedValueOnce(Error())
    .mockRejectedValueOnce({ status: 409 });
  view();
  await click('Refresh status');
  await click('Choose Premium');
  await click('Confirm simulation');
  await screen.findByText(/could not confirm/i);
  await click('Refresh status');
  await click('Confirm simulation');
  await screen.findByText(/already active/i);
  expect(post.mock.calls[0]![2]).toEqual(post.mock.calls[1]![2]);
});
it('drops access on denial and cancels reads on unmount', async () => {
  const get = vi
    .spyOn(workspaces, 'subscription')
    .mockRejectedValueOnce({ status: 403 })
    .mockImplementation(() => new Promise(() => {}));
  view();
  await waitFor(() => expect(expire).toHaveBeenCalled());
  cleanup();
  view().unmount();
  expect(get.mock.calls[1]![2].aborted).toBe(true);
});

it('displays the seat limit from a pinned version', async () => {
  vi.spyOn(workspaces, 'subscription').mockResolvedValue({
    members: 2,
    subscription: { ...basic, version: 2, memberLimit: 2 },
  });
  view();
  await screen.findByText('2 of 2 seats used');
  expect(screen.queryByText(/over quota/i)).toBeNull();
});

it('lists simulated invoices and confirms cancellation against the selected invoice', async () => {
  vi.spyOn(workspaces, 'subscription').mockResolvedValue({ members: 1, subscription: basic });
  const row = {
    invoiceId: crypto.randomUUID(),
    plan: 'Basic',
    version: 1,
    minutes: 10,
    amountPaise: 39900,
    startsAt: '2030-02-01T00:00:00.000Z',
    endsAt: basic.endsAt,
    state: 'paid',
  } as const;
  vi.spyOn(workspaces, 'invoices')
    .mockResolvedValueOnce({ invoices: [row] })
    .mockResolvedValue({ invoices: [{ ...row, state: 'cancelled' }] });
  const cancel = vi.spyOn(workspaces, 'cancelSubscription').mockResolvedValue({ status: 'ok' });
  view();
  await click('View invoices');
  await click('Cancel renewal');
  await click('Keep plan');
  expect(cancel).not.toHaveBeenCalled();
  await click('Cancel renewal');
  await click('Confirm cancellation');
  await screen.findByText(/cancelled/i);
  expect(cancel).toHaveBeenCalledWith(
    'synthetic',
    'a',
    { invoiceId: row.invoiceId },
    expect.anything(),
  );
});

it('uses server grace even when the device clock disagrees and handles billing outages', async () => {
  vi.spyOn(workspaces, 'subscription').mockResolvedValue({
    members: 1,
    subscription: basic,
    graceEndsAt: '2030-03-05T00:00:00.000Z',
  });
  vi.spyOn(workspaces, 'invoices')
    .mockRejectedValueOnce(Error())
    .mockResolvedValue({ invoices: [] });
  view();
  await screen.findByText('Basic in grace');
  await click('View invoices');
  await screen.findByText(/could not verify billing/i);
  await click('Refresh status');
  await click('View invoices');
  await screen.findByText('No invoices yet.');
  await click('Hide invoices');
  expect(screen.queryByText('No invoices yet.')).toBeNull();
});

it('keeps a sandbox return pending until verified by the server', async () => {
  const read = vi
    .spyOn(workspaces, 'subscription')
    .mockResolvedValue({ members: 1, subscription: null, sandbox: 'ready' });
  const start = vi
    .spyOn(workspaces, 'startSandbox')
    .mockResolvedValue({ status: 'pending', url: 'https://rzp.io/i/Synthetic' });
  const verify = vi
    .spyOn(workspaces, 'verifySandbox')
    .mockResolvedValueOnce({ status: 'pending' })
    .mockResolvedValue({ status: 'verified' });
  view();
  await click('Choose Basic');
  await click('Start test checkout');
  expect(start).toHaveBeenCalled();
  await screen.findByRole('link', { name: 'Open Razorpay test checkout' });
  await click('Verify payment');
  await screen.findByText(/verification pending/i);
  expect(screen.queryByText('Basic active')).toBeNull();
  read.mockResolvedValue({ members: 1, subscription: basic });
  await click('Verify payment');
  await screen.findByText('Basic active');
  expect(verify).toHaveBeenCalledTimes(2);
});

it('blocks unavailable orders and handles an expired test payment', async () => {
  vi.spyOn(workspaces, 'subscription')
    .mockResolvedValueOnce({ members: 1, subscription: null, sandbox: 'unavailable' })
    .mockResolvedValueOnce({ members: 1, subscription: null, sandbox: 'pending' })
    .mockResolvedValue({ members: 1, subscription: null, sandbox: 'ready' });
  vi.spyOn(workspaces, 'verifySandbox')
    .mockRejectedValueOnce(Error())
    .mockResolvedValue({ status: 'failed' });
  view();
  await screen.findByText(/verification is unavailable/);
  await click('Refresh status');
  await click('Verify payment');
  await screen.findByText(/could not confirm payment/i);
  cleanup();
  view();
  await click('Choose Premium');
  vi.spyOn(workspaces, 'startSandbox').mockResolvedValue({ status: 'failed' });
  await click('Start test checkout');
  await screen.findByText(/expired or cancelled/i);
});

const wallet = {
  available: 1,
  held: 0,
  spentPaise: 300,
  reservedPaise: 0,
  limitPaise: 10000,
  threshold: 2,
  version: '',
  canBuy: true,
  reviewCount: 1,
  invoices: [],
};
it('opens wallet, confirms one simulated pack and saves controls', async () => {
  vi.spyOn(workspaces, 'subscription').mockResolvedValue({ members: 1, subscription: basic });
  vi.spyOn(workspaces, 'walletSummary').mockResolvedValue(wallet);
  const buy = vi
    .spyOn(workspaces, 'topUp')
    .mockImplementation(async (_bearer, _space, { requestId }) => ({
      ...wallet,
      available: 11,
      invoices: [
        {
          invoiceId: crypto.randomUUID(),
          requestId,
          createdAt: basic.endsAt,
          minutes: 10,
          amountPaise: 1000,
        },
      ],
    }));
  const save = vi.spyOn(workspaces, 'saveLimits').mockResolvedValue({ ...wallet, limitPaise: 0 });
  view();
  await click('Open wallet');
  await screen.findByText(/Low balance/);
  await click('Add 10 minutes');
  await click('Go back');
  expect(buy).not.toHaveBeenCalled();
  await click('Add 10 minutes');
  await click('Confirm test top-up');
  await screen.findByText(/11 minutes available/);
  expect(buy).toHaveBeenCalledTimes(1);
  fireEvent.change(screen.getByLabelText(/Monthly limit/), { target: { value: '0' } });
  await click('Save limits');
  await waitFor(() =>
    expect(save).toHaveBeenCalledWith(
      'synthetic',
      'a',
      { limitPaise: '0', threshold: '2', version: '' },
      expect.anything(),
    ),
  );
  await click('Close wallet');
});

it('recovers after an ambiguous top-up without charging twice', async () => {
  vi.spyOn(workspaces, 'subscription').mockResolvedValue({ members: 1, subscription: basic });
  let requestId = '';
  vi.spyOn(workspaces, 'walletSummary')
    .mockResolvedValueOnce(wallet)
    .mockImplementation(async () => ({
      ...wallet,
      canBuy: false,
      invoices: [
        {
          invoiceId: crypto.randomUUID(),
          requestId,
          createdAt: basic.endsAt,
          minutes: 10,
          amountPaise: 1000,
        },
      ],
    }));
  const buy = vi.spyOn(workspaces, 'topUp').mockImplementation(async (_b, _w, body) => {
    requestId = body.requestId;
    throw Error();
  });
  view();
  await click('Open wallet');
  await click('Add 10 minutes');
  await click('Confirm test top-up');
  await screen.findByText(/Unable to confirm wallet/);
  await click('Refresh wallet');
  await screen.findByText('Test top-up confirmed.');
  expect(buy).toHaveBeenCalledTimes(1);
});
it('requires refresh after stale settings and expires on access loss', async () => {
  vi.spyOn(workspaces, 'subscription').mockResolvedValue({ members: 1, subscription: basic });
  vi.spyOn(workspaces, 'walletSummary')
    .mockResolvedValueOnce(wallet)
    .mockRejectedValue({ status: 403 });
  vi.spyOn(workspaces, 'saveLimits').mockRejectedValue({ status: 409 });
  view();
  await click('Open wallet');
  await click('Save limits');
  await screen.findByText(/Wallet changed/);
  await click('Refresh wallet');
  await waitFor(() => expect(expire).toHaveBeenCalled());
});

it('opens the usage statement on demand', async () => {
  vi.spyOn(workspaces, 'walletSummary').mockResolvedValue(wallet);
  vi.spyOn(workspaces, 'subscription').mockResolvedValue({ members: 1, subscription: basic });
  vi.spyOn(workspaces, 'walletEntries')
    .mockRejectedValueOnce(Error('offline'))
    .mockResolvedValueOnce({ entries: [], hasMore: false })
    .mockResolvedValueOnce({
      entries: [
        {
          kind: 'settle' as const,
          cursor: 'one',
          eventId: 'one',
          holdId: 'one',
          createdAt: '2030-01-01T00:00:00.000Z',
          timezone: 'Asia/Kolkata',
          units: 2,
          released: 1,
          version: 1,
          ratePaise: 100,
          balance: 8,
        },
      ],
      hasMore: true,
    })
    .mockRejectedValueOnce({ status: 403 });
  view();
  await click('Open wallet');
  await click('View usage statement');
  await click('Retry statement');
  await screen.findByText('No wallet events yet.');
  await click('Hide statement');
  await click('View usage statement');
  await screen.findByText(/Tariff v1/);
  await click('Load older events');
  await waitFor(() => expect(expire).toHaveBeenCalled());
});

it('shows the paid-through instant in the workspace timezone across midnight', async () => {
  vi.spyOn(workspaces, 'subscription').mockResolvedValue({ members: 1, subscription: basic });
  render(<Checkout id="a" bearer="synthetic" expire={expire} timezone="America/New_York" />);
  await screen.findByText('Basic active');
  const time = document.querySelector('time')!;
  expect(time.dateTime).toBe(basic.endsAt);
  expect(time.textContent).toContain('28 Feb 2030');
  expect(time.textContent).toContain('America/New_York');
});
it('converts both invoice boundaries and grace expiry in workspace time', async () => {
  vi.spyOn(workspaces, 'subscription').mockResolvedValue({
    members: 1,
    subscription: basic,
    graceEndsAt: '2030-03-05T00:00:00.000Z',
  });
  vi.spyOn(workspaces, 'invoices').mockResolvedValue({
    invoices: [
      {
        invoiceId: 'test',
        plan: 'Basic',
        amountPaise: 39900,
        version: 1,
        minutes: 10,
        startsAt: '2030-02-01T00:00:00.000Z',
        endsAt: basic.endsAt,
        state: 'grace',
      },
    ],
  });
  render(<Checkout id="a" bearer="synthetic" expire={expire} timezone="America/New_York" />);
  await screen.findByText('Basic in grace');
  expect(document.querySelector('time')?.textContent).toContain('4 Mar 2030');
  await click('View invoices');
  await screen.findByText(/31 Jan 2030/);
  expect(screen.getByText(/31 Jan 2030/).textContent).toContain('28 Feb 2030');
});
