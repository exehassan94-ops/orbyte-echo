import { cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react';
import { afterEach, expect, it, vi } from 'vitest';
import { workspaces } from '@orbyte-echo/contracts';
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
  window.location.hash = '';
  expire.mockReset();
});
it('isolates drafts, unread activity and selection across verified workspace changes', async () => {
  vi.spyOn(workspaces, 'list').mockResolvedValue({ workspaces: [first, second] });
  view();
  click('Business profile');
  click('Store profile');
  click('Notifications');
  expect(screen.getByText('Business profile updated')).toBeTruthy();
  click('Mark all read');
  click('Business profile');
  change('b');
  expect(screen.queryByText('Private note')).toBeNull();
  await screen.findByText('Overview', { selector: 'h1' });
  click('Notifications');
  expect(screen.queryByText('Business profile updated')).toBeNull();
  click('Team settings');
  click('Roster');
  click('Notifications');
  expect(screen.getByText('b')).toBeTruthy();
  click('Clear notifications');
  change('a');
  await screen.findByText('Overview', { selector: 'h1' });
  click('Business profile');
  expect(screen.getByText('Private note')).toBeTruthy();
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
it('provides keyboard commands and deep links', () => {
  history.replaceState(null, '', '#team');
  view();
  expect(screen.getByText('Roster')).toBeTruthy();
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
