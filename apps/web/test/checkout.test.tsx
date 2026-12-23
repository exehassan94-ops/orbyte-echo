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

it('shows the paid-through instant in the workspace timezone across midnight', async () => {
  vi.spyOn(workspaces, 'subscription').mockResolvedValue({ members: 1, subscription: basic });
  render(<Checkout id="a" bearer="synthetic" expire={expire} timezone="America/New_York" />);
  await screen.findByText('Basic active');
  const time = document.querySelector('time')!;
  expect(time.dateTime).toBe(basic.endsAt);
  expect(time.textContent).toContain('28 Feb 2030');
  expect(time.textContent).toContain('America/New_York');
});
