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

it('displays conflicting evidence and confirms removal', async () => {
  vi.spyOn(workspaces, 'savedSearches').mockResolvedValue({ searches: [run] });
  const website = vi.spyOn(workspaces, 'website');
  const source = {
    page: 'https://cedar.example.test/book',
    observedAt: createdAt,
    quote: 'Online booking available.',
    availability: 'online' as const,
  };
  website
    .mockResolvedValueOnce({
      status: 'conflict',
      reason: 'none',
      capturedAt: createdAt,
      evidence: [
        source,
        {
          ...source,
          page: 'https://cedar.example.test/faq',
          availability: 'in-person',
          quote: 'In-person booking only.',
        },
      ],
    })
    .mockResolvedValue({
      status: 'removed',
      reason: 'removed',
      capturedAt: createdAt,
      evidence: [],
    });
  view();
  await click('Delhi · Retail · 2 units');
  await click('Analyze website');
  await screen.findByText(/Conflicting evidence/);
  expect(screen.getByText(/Online booking available/)).toBeTruthy();
  expect(screen.getByText('1 / 4')).toBeTruthy();
  expect(screen.getByLabelText('Pitch preview').textContent).not.toMatch(
    /online booking|in-person/i,
  );
  await click('Remove website evidence');
  await click('Keep evidence');
  expect(website).toHaveBeenCalledTimes(1);
  await click('Remove website evidence');
  await click('Confirm removal');
  await screen.findByText(/Website evidence removed/);
  expect(screen.queryByText(/Online booking available/)).toBeNull();
  expect(screen.queryByLabelText('Pitch preview')).toBeNull();
});
it('reports unknown, restricted and unavailable website data', async () => {
  vi.spyOn(workspaces, 'savedSearches').mockResolvedValue({ searches: [run] });
  vi.spyOn(workspaces, 'website')
    .mockRejectedValueOnce(Error())
    .mockResolvedValueOnce({
      status: 'unknown',
      reason: 'timeout',
      capturedAt: createdAt,
      evidence: [],
    })
    .mockRejectedValueOnce({ status: 403 })
    .mockRejectedValueOnce({ status: 401 });
  view();
  await click('Delhi · Retail · 2 units');
  await click('Analyze website');
  await screen.findByRole('alert');
  await click('Analyze website');
  await screen.findByText(/timed out/);
  await click('Remove website evidence');
  await click('Confirm removal');
  await screen.findByText(/Access denied/);
  await click('Analyze website');
  await vi.waitFor(() => expect(expire).toHaveBeenCalled());
});
it('never treats missing observations as a negative and cancels an outstanding request', async () => {
  vi.spyOn(workspaces, 'savedSearches').mockResolvedValue({ searches: [run] });
  const api = vi.spyOn(workspaces, 'website').mockResolvedValueOnce({
    status: 'unknown',
    reason: 'missing',
    capturedAt: createdAt,
    evidence: [],
  });
  const first = view();
  await click('Delhi · Retail · 2 units');
  await click('Analyze website');
  await screen.findByText(/no supported booking information/);
  first.unmount();
  api.mockResolvedValueOnce({
    status: 'known',
    reason: 'none',
    capturedAt: createdAt,
    evidence: [
      {
        page: 'https://grove.example.test/book',
        quote: 'Online booking available.',
        observedAt: createdAt,
        availability: 'online',
      },
    ],
  });
  const next = view();
  await click('Delhi · Retail · 2 units');
  await click('Analyze website');
  await screen.findByText('Booking information found');
  next.unmount();
  const late = Promise.withResolvers<Awaited<ReturnType<typeof workspaces.website>>>();
  api.mockReturnValueOnce(late.promise);
  const last = view();
  await click('Delhi · Retail · 2 units');
  await click('Analyze website');
  last.unmount();
  expect(api.mock.calls.at(-1)![3].aborted).toBe(true);
  late.reject(Error());
  await expect(late.promise).rejects.toThrow();
});
it('scores evidence, saves an editable recommendation and keeps unverified claims out of the pitch', async () => {
  vi.spyOn(workspaces, 'savedSearches').mockResolvedValue({ searches: [run] });
  const quote = {
    page: 'https://grove.example.test/book',
    observedAt: createdAt,
    availability: 'online' as const,
    quote: 'Online booking available.',
  };
  vi.spyOn(workspaces, 'website').mockResolvedValue({
    capturedAt: createdAt,
    status: 'known',
    reason: 'none',
    evidence: [quote],
  });
  view();
  await click('Delhi · Retail · 2 units');
  await click('Analyze website');
  await screen.findByText('3 / 4');
  const preview = screen.getByLabelText('Pitch preview');
  expect(preview.textContent).toContain('online booking');
  const input = screen.getByLabelText('Internal recommendation');
  fireEvent.change(input, { target: { value: 'Guaranteed to double sales' } });
  fireEvent.change(screen.getByLabelText('Pitch focus'), { target: { value: 'follow-up' } });
  expect(preview.textContent).not.toContain('double sales');
  expect(preview.textContent).toContain('follow up');
  const draft = {
    note: 'Guaranteed to double sales',
    focus: 'follow-up' as const,
    version: crypto.randomUUID(),
  };
  const save = vi
    .spyOn(workspaces, 'saveRecommendation')
    .mockResolvedValueOnce(draft)
    .mockRejectedValueOnce({ status: 409 })
    .mockRejectedValueOnce(Error())
    .mockRejectedValueOnce({ status: 403 });
  await click('Save recommendation');
  await screen.findByText('Saved to this workspace.');
  expect(save.mock.calls[0]![2]).toEqual({
    ...draft,
    position: '0',
    requestId: 'abc',
    version: '',
  });
  fireEvent.change(input, { target: { value: 'Review' } });
  await click('Save recommendation');
  await screen.findByText(/changed or was removed/);
  expect(save.mock.calls[1]![2].version).toBe(draft.version);
});
it('reloads the saved draft and handles transient and denied saves', async () => {
  vi.spyOn(workspaces, 'savedSearches').mockResolvedValue({ searches: [run] });
  const recommendation = {
    note: 'Ask about scheduling',
    focus: 'booking' as const,
    version: crypto.randomUUID(),
  };
  vi.spyOn(workspaces, 'website').mockResolvedValue({
    status: 'unknown',
    reason: 'missing',
    evidence: [],
    capturedAt: createdAt,
    recommendation,
  });
  vi.spyOn(workspaces, 'saveRecommendation')
    .mockRejectedValueOnce(Error())
    .mockRejectedValueOnce({ status: 403 });
  view();
  await click('Delhi · Retail · 2 units');
  await click('Analyze website');
  await screen.findByDisplayValue(recommendation.note);
  await click('Reset suggestion');
  await click('Save recommendation');
  await screen.findByText(/Could not save/);
  await click('Save recommendation');
  await screen.findByText(/Access denied/);
  expect(screen.queryByLabelText('Pitch preview')).toBeNull();
});

it('locks evidence removal during save and clears stale drafts on conflict', async () => {
  vi.spyOn(workspaces, 'savedSearches').mockResolvedValue({ searches: [run] });
  vi.spyOn(workspaces, 'website').mockResolvedValue({
    status: 'known',
    reason: 'none',
    capturedAt: createdAt,
    evidence: [
      {
        availability: 'in-person',
        quote: 'In-person booking only.',
        observedAt: createdAt,
        page: 'https://example.example.test/book',
      },
    ],
  });
  const late = Promise.withResolvers<Awaited<ReturnType<typeof workspaces.saveRecommendation>>>();
  vi.spyOn(workspaces, 'saveRecommendation').mockReturnValue(late.promise);
  view();
  await click('Delhi · Retail · 2 units');
  await click('Analyze website');
  expect((await screen.findByLabelText('Pitch preview')).textContent).toContain('in-person');
  await click('Save recommendation');
  const locked = (
    screen.getByRole('button', { name: 'Remove website evidence' }) as HTMLButtonElement
  ).disabled;
  late.reject({ status: 409 });
  await screen.findByText(/changed or was removed/);
  expect(locked).toBe(true);
  await click('Analyze website');
  await screen.findByRole('button', { name: 'Remove website evidence' });
  expect(screen.queryByRole('button', { name: 'Confirm removal' })).toBeNull();
});
