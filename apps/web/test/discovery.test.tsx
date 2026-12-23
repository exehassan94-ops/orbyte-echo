import { cleanup, fireEvent, render, screen } from '@testing-library/react';
import { it, vi, expect, afterEach } from 'vitest';
import { workspaces } from '@orbyte-echo/contracts';
import Discovery from '../app/discovery';
const expire = vi.fn();
const view = () =>
  render(<Discovery id="a" bearer="test" expire={expire} timezone="Asia/Kolkata" />);
const click = async (name: string) => fireEvent.click(await screen.findByRole('button', { name }));
const createdAt = '2026-01-12T05:00:00.000Z',
  run = {
    createdAt,
    requestId: 'abc',
    city: 'Delhi',
    sector: 'Retail',
    budget: '2',
    used: 1,
    results: [
      {
        name: 'Cedar',
        city: 'Delhi',
        sector: 'Retail',
        sources: [{ source: 'Directory', observedAt: createdAt }],
      },
    ],
  };
afterEach(() => {
  cleanup();
  vi.restoreAllMocks();
});
it('restores filters and reuses the same request after a network failure', async () => {
  vi.spyOn(workspaces, 'savedSearches').mockResolvedValue({ searches: [run] });
  const post = vi
    .spyOn(workspaces, 'discover')
    .mockRejectedValueOnce(Error())
    .mockResolvedValue({ ...run, requestId: 'def', used: 0, results: [] });
  view();
  await click('Delhi · Retail · 2 units');
  await screen.findByText('Cedar');
  expect(screen.getByText(/Directory/).textContent).toContain('10:30');
  await click('Search and save');
  await screen.findByRole('alert');
  await click('Search and save');
  await screen.findByText(/No matches/);
  expect(post.mock.calls[0]![2]).toEqual(post.mock.calls[1]![2]);
});
it('shows access restrictions and expires invalid sessions', async () => {
  vi.spyOn(workspaces, 'savedSearches')
    .mockRejectedValueOnce({ status: 403 })
    .mockRejectedValueOnce({ status: 401 });
  view();
  await screen.findByText(/active plan/);
  await click('Retry');
  await vi.waitFor(() => expect(expire).toHaveBeenCalled());
});
it('uses selected filters and allows a fresh search', async () => {
  vi.spyOn(workspaces, 'savedSearches').mockResolvedValue({ searches: [] });
  const post = vi.spyOn(workspaces, 'discover').mockResolvedValue(run);
  view();
  await screen.findByText('No saved searches yet.');
  for (const [label, value] of [
    ['City', 'Delhi'],
    ['Sector', 'Retail'],
    ['Source budget', '2'],
  ] as const)
    fireEvent.change(screen.getByLabelText(label), { target: { value } });
  await click('Search and save');
  await screen.findByText('Cedar');
  expect(post.mock.calls[0]![2]).toMatchObject({ city: 'Delhi', sector: 'Retail', budget: '2' });
});
it('aborts obsolete searches when leaving the workspace', async () => {
  vi.spyOn(workspaces, 'savedSearches').mockResolvedValue({ searches: [] });
  const late = Promise.withResolvers<typeof run>();
  const search = vi.spyOn(workspaces, 'discover').mockReturnValue(late.promise);
  const instance = view();
  await click('Search and save');
  instance.unmount();
  expect(search.mock.calls[0]![3].aborted).toBe(true);
  late.resolve(run);
  await late.promise;
});
it('cancels the initial read on unmount', async () => {
  const late = Promise.withResolvers<{ searches: (typeof run)[] }>();
  const read = vi.spyOn(workspaces, 'savedSearches').mockReturnValue(late.promise);
  view().unmount();
  expect(read.mock.calls[0]![2].aborted).toBe(true);
  late.reject(Error());
  await expect(late.promise).rejects.toThrow();
});
it('renews the request ID after a definitive conflict', async () => {
  vi.spyOn(workspaces, 'savedSearches').mockResolvedValue({ searches: [] });
  const post = vi
    .spyOn(workspaces, 'discover')
    .mockRejectedValueOnce({ status: 409 })
    .mockResolvedValue(run);
  view();
  await click('Search and save');
  await screen.findByRole('alert');
  await click('Search and save');
  await screen.findByText('Cedar');
  expect(post.mock.calls[0]![2].requestId).not.toBe(post.mock.calls[1]![2].requestId);
});
