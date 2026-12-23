import { cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react';
import { afterEach, expect, it, vi } from 'vitest';
import { workspaces } from '@orbyte-echo/contracts';
vi.mock('@orbyte-echo/contracts', () => ({
  workspaces: {
    list: vi.fn(),
    dashboard: vi.fn(),
    saveProfile: vi.fn(),
    updateNotifications: vi.fn(),
  },
}));
import { beforeEach } from 'vitest';
const blank = { profile: null, notifications: [] };
const westProfile = {
  name: 'Private note',
  industry: 'Retail',
  description: 'Synthetic',
  language: 'Hindi',
  version: 'v1',
};
const message = { id: 4, message: 'Business profile updated', read: false };
beforeEach(() => {
  vi.mocked(workspaces.dashboard).mockReset().mockResolvedValue(blank);
});
import Dashboard from '../app/dashboard';
vi.mock('../app/profile-editor', () => ({
  default: ({ save, value }: { save: (v: object) => void; value?: { name: string } }) => (
    <button onClick={() => save({ name: 'Private note' })}>{value?.name ?? 'Store profile'}</button>
  ),
}));
vi.mock('../app/setup', () => ({
  default: ({ complete, cancel }: { complete: (v: unknown) => void; cancel?: () => void }) => (
    <>
      <button onClick={() => complete(second)}>Create</button>
      <button onClick={() => complete(null)}>Join</button>
      <button onClick={cancel}>Cancel</button>
    </>
  ),
}));
vi.mock('../app/team', () => ({
  default: ({ space, notify }: { space: { id: string }; notify: (v: string) => void }) => (
    <button onClick={() => notify(space.id)}>Roster</button>
  ),
}));
const first = { id: 'a', name: 'West', role: 'owner' } as const;
const second = { id: 'b', name: 'East', role: 'sales' } as const;
const expire = vi.fn();
const view = (spaces: (typeof first | typeof second)[] = [first, second]) =>
  render(<Dashboard initial={spaces} bearer="synthetic" expire={expire} logout={vi.fn()} />);
const click = (name: string) => fireEvent.click(screen.getByRole('button', { name }));
const change = (value: string) =>
  fireEvent.change(screen.getByLabelText('Workspace'), { target: { value } });
afterEach(() => {
  cleanup();
  vi.restoreAllMocks();
  vi.clearAllMocks();
  history.replaceState(null, '', location.pathname);
  expire.mockReset();
});
it('isolates drafts, unread activity and selection across verified workspace changes', async () => {
  vi.spyOn(workspaces, 'list').mockResolvedValue({ workspaces: [first, second] });
  const get = vi.mocked(workspaces.dashboard);
  get
    .mockResolvedValueOnce(blank)
    .mockResolvedValueOnce({ profile: westProfile, notifications: [message] })
    .mockResolvedValueOnce({ profile: westProfile, notifications: [{ ...message, read: true }] })
    .mockResolvedValueOnce(blank)
    .mockResolvedValueOnce({ profile: null, notifications: [{ ...message, message: 'b' }] })
    .mockResolvedValueOnce(blank)
    .mockResolvedValueOnce({ profile: westProfile, notifications: [] });
  view();
  click('Business profile');
  await screen.findByText('Store profile');
  click('Store profile');
  await screen.findByText('Private note');
  expect(workspaces.saveProfile).toHaveBeenCalledWith(
    'synthetic',
    'a',
    { name: 'Private note', version: '' },
    expect.anything(),
  );
  click('Notifications');
  expect(screen.getByText('Business profile updated')).toBeTruthy();
  click('Mark all read');
  await waitFor(() => expect(screen.queryByText('Mark all read')).toBeNull());
  expect(workspaces.updateNotifications).toHaveBeenCalledWith(
    'synthetic',
    'a',
    { action: 'read', through: '4' },
    expect.anything(),
  );
  click('Business profile');
  change('b');
  expect(screen.queryByText('Private note')).toBeNull();
  await screen.findByText('Overview', { selector: 'h1' });
  click('Notifications');
  expect(screen.queryByText('Business profile updated')).toBeNull();
  click('Team settings');
  await screen.findByText('Roster');
  click('Roster');
  click('Notifications');
  expect(await screen.findByText('b')).toBeTruthy();
  click('Clear notifications');
  await screen.findByText('No notifications yet');
  change('a');
  await screen.findByText('Overview', { selector: 'h1' });
  click('Business profile');
  expect(await screen.findByText('Private note')).toBeTruthy();
});
it('retries failed switches without exposing stale content and rejects revoked access', async () => {
  vi.spyOn(workspaces, 'list')
    .mockRejectedValueOnce(Error())
    .mockResolvedValueOnce({ workspaces: [first] })
    .mockRejectedValueOnce({ status: 401 });
  view();
  change('b');
  await screen.findByRole('alert');
  click('Retry');
  await screen.findByText(/no longer available/i);
  change('a');
  await waitFor(() => expect(expire).toHaveBeenCalled());
});
it('opens setup and collapses navigation', async () => {
  view([]);
  click('Create');
  click('Collapse sidebar');
  click('Expand sidebar');
  click('Add workspace');
  click('Cancel');
  click('Add workspace');
  vi.spyOn(workspaces, 'list').mockResolvedValue({ workspaces: [first, second] });
  click('Join');
  await screen.findByText('West');
});
it('provides keyboard commands and deep links', async () => {
  history.replaceState(null, '', '#team');
  view();
  expect(await screen.findByText('Roster')).toBeTruthy();
  const dialog = document.querySelector('dialog')!;
  dialog.showModal = () => {
    dialog.open = true;
  };
  dialog.close = () => {
    dialog.open = false;
  };
  fireEvent.keyDown(document, { ctrlKey: true, key: 'k' });
  fireEvent.change(screen.getByLabelText('Search commands'), { target: { value: 'over' } });
  click('Go to Overview');
  expect(screen.getByRole('heading', { name: 'Overview' })).toBeTruthy();
});

it('asks which workspace to open after ambiguous invitation refresh', async () => {
  view([]);
  expect(screen.queryByText('Menu')).toBeNull();
  vi.spyOn(workspaces, 'list').mockResolvedValue({ workspaces: [first, second] });
  click('Join');
  await screen.findByText(/Select a workspace to continue/);
  expect(screen.queryByText('No calls yet')).toBeNull();
});

it('restores a verified secondary workspace from its deep link after signing back in', async () => {
  history.replaceState(null, '', '#profile/b');
  view();
  expect((screen.getByLabelText('Workspace') as HTMLSelectElement).value).toBe('b');
  expect(await screen.findByText('Store profile')).toBeTruthy();
});
it('never falls through to a different workspace when the link is stale', () => {
  history.replaceState(null, '', '#team/missing');
  view();
  expect(screen.getByRole('alert').textContent).toContain('no longer available');
  expect(screen.queryByText('Roster')).toBeNull();
});

it('cancels a delayed workspace response when another workspace is requested', async () => {
  let firstRequest: AbortSignal | undefined;
  vi.spyOn(workspaces, 'list')
    .mockImplementationOnce((_, signal) => {
      firstRequest = signal;
      return new Promise(() => {});
    })
    .mockResolvedValueOnce({ workspaces: [first, second] });
  view();
  change('b');
  history.replaceState(null, '', '#team/a');
  fireEvent(window, new Event('hashchange'));
  await screen.findByText('Roster');
  expect(firstRequest?.aborted).toBe(true);
  expect((screen.getByLabelText('Workspace') as HTMLSelectElement).value).toBe('a');
});

it('recovers failed reads and reconnects without replaying a write', async () => {
  history.replaceState(null, '', '#profile/a');
  vi.mocked(workspaces.dashboard).mockRejectedValueOnce(Error('private'));
  view();
  await screen.findByRole('alert');
  expect(document.body.textContent).not.toContain('private');
  click('Retry');
  await screen.findByText('Store profile');
  fireEvent(window, new Event('offline'));
  await screen.findByText(/offline/i);
  fireEvent(window, new Event('online'));
  await waitFor(() => expect(workspaces.dashboard).toHaveBeenCalledTimes(3));
  expect(workspaces.saveProfile).not.toHaveBeenCalled();
});
it('rejects stale reads and drops revoked membership', async () => {
  vi.mocked(workspaces.dashboard).mockRejectedValueOnce({ status: 403 });
  view();
  await waitFor(() => expect(expire).toHaveBeenCalled());
});
it('keeps the active draft on conflict and reloads the server version on request', async () => {
  history.replaceState(null, '', '#profile/a');
  vi.mocked(workspaces.saveProfile).mockRejectedValueOnce({ status: 409 });
  view();
  await screen.findByText('Store profile');
  click('Store profile');
  await screen.findByText(/changed elsewhere/i);
  expect(screen.getByText('Store profile')).toBeTruthy();
  vi.mocked(workspaces.dashboard).mockResolvedValue({ profile: westProfile, notifications: [] });
  click('Reload profile');
  await screen.findByText('Private note');
});

vi.mock('../app/checkout', () => ({
  default: ({ timezone }: { timezone?: string }) => <p>Checkout zone {timezone}</p>,
}));
it('waits for workspace data before showing billing after a failed read', async () => {
  history.replaceState(null, '', '#billing/a');
  vi.mocked(workspaces.dashboard)
    .mockRejectedValueOnce(Error())
    .mockResolvedValue({ ...blank, timezone: 'America/New_York' });
  view();
  await screen.findByRole('button', { name: 'Retry' });
  expect(screen.queryByText(/Checkout zone/)).toBeNull();
  click('Retry');
  await screen.findByText('Checkout zone America/New_York');
});
