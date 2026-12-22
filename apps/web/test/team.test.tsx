import { cleanup, render, screen, fireEvent, waitFor } from '@testing-library/react';
import { afterEach, it, expect, vi } from 'vitest';
import { workspaces } from '@orbyte-echo/contracts';
import Team from '../app/team';
vi.mock('@orbyte-echo/contracts', () => ({
  workspaces: {
    members: vi.fn(),
    invite: vi.fn(),
    revoke: vi.fn(),
    remove: vi.fn(),
    changeRole: vi.fn(),
  },
}));
const notify = vi.fn(),
  expire = vi.fn();
const roster = {
  members: [
    { userId: 'one', role: 'owner' as const },
    { userId: 'two', role: 'administrator' as const },
    { userId: 'three', role: 'sales' as const },
  ],
};
const show = (role = 'owner') =>
  render(
    <Team
      space={{ id: 'space', name: 'Example', role }}
      bearer="session"
      notify={notify}
      expire={expire}
    />,
  );
const click = (name: string) => fireEvent.click(screen.getByRole('button', { name }));
const change = (label: string, value: string) =>
  fireEvent.change(screen.getByLabelText(label), { target: { value } });
afterEach(() => {
  cleanup();
  vi.resetAllMocks();
});
it('scopes invitation creation, revocation and role updates to the selected team', async () => {
  vi.mocked(workspaces.members).mockResolvedValue(roster);
  show();
  await screen.findByText('one');
  expect(workspaces.members).toHaveBeenCalledWith('session', 'space', expect.anything());
  change('Invitation email', 'example@example.test');
  change('Invitation role', 'administrator');
  click('Invite member');
  await screen.findByText('Invitation created.');
  expect(workspaces.invite).toHaveBeenCalledWith(
    'session',
    'space',
    { email: 'example@example.test', role: 'administrator' },
    expect.anything(),
  );
  change('Invitation email', 'example@example.test');
  click('Revoke invitation');
  await screen.findByText('Invitation revoked.');
  expect(workspaces.revoke).toHaveBeenCalledWith(
    'session',
    'space',
    { email: 'example@example.test' },
    expect.anything(),
  );
  change('Role for three', 'manager');
  click('Save role for three');
  await screen.findByText('Role updated.');
  expect(workspaces.changeRole).toHaveBeenCalledWith(
    'session',
    'space',
    'three',
    { role: 'manager' },
    expect.anything(),
  );
  click('Remove three');
  click('Cancel');
  expect(workspaces.remove).not.toHaveBeenCalled();
  click('Remove three');
  click('Confirm removal');
  await screen.findByText('Member removed.');
  expect(workspaces.remove).toHaveBeenCalledWith('session', 'space', 'three', expect.anything());
  expect(notify).toHaveBeenCalledTimes(4);
});
it('protects peers and owners when signed in as administrator', async () => {
  vi.mocked(workspaces.members).mockResolvedValue(roster);
  show('administrator');
  await screen.findByText('one');
  expect(screen.queryByLabelText('Role for one')).toBeNull();
  expect(screen.queryByLabelText('Role for two')).toBeNull();
  expect(screen.queryByRole('option', { name: 'administrator' })).toBeNull();
  expect(screen.getByLabelText('Role for three')).toBeTruthy();
});
it('keeps regular members read-only and lets them retry a failed lookup', async () => {
  vi.mocked(workspaces.members)
    .mockRejectedValueOnce(Error('private'))
    .mockResolvedValueOnce(roster)
    .mockResolvedValueOnce({ members: [] });
  show('sales');
  await screen.findByRole('alert');
  expect(document.body.textContent).not.toContain('private');
  click('Refresh members');
  await screen.findByText('three');
  expect(screen.queryByLabelText('Invitation email')).toBeNull();
  click('Refresh members');
  await screen.findByText('No members found.');
});
it('explains limits, permission refusal and session expiry', async () => {
  vi.mocked(workspaces.members).mockResolvedValue(roster);
  vi.mocked(workspaces.invite)
    .mockRejectedValueOnce({ status: 409 })
    .mockRejectedValueOnce({ status: 403 })
    .mockRejectedValueOnce({ status: 401 });
  show();
  await screen.findByText('one');
  change('Invitation email', 'example@example.test');
  click('Invite member');
  await screen.findByText(/seat limit/);
  click('Invite member');
  await waitFor(() => expect(expire).toHaveBeenCalledWith(expect.stringMatching(/permission/i)));
  expect(screen.queryByText('one')).toBeNull();
  expect(screen.queryByLabelText('Invitation email')).toBeNull();
  expect(screen.queryByRole('button')).toBeNull();
  expect(notify).not.toHaveBeenCalled();
  cleanup();
  expire.mockClear();
  show();
  await screen.findByText('one');
  change('Invitation email', 'example@example.test');
  click('Invite member');
  await waitFor(() => expect(expire).toHaveBeenCalledOnce());
  expect(notify).not.toHaveBeenCalled();
});
it('expires on membership loss and cancels outstanding requests on unmount', async () => {
  vi.mocked(workspaces.members)
    .mockRejectedValueOnce({ status: 403 })
    .mockReturnValueOnce(new Promise(() => {}));
  const first = show();
  await waitFor(() => expect(expire).toHaveBeenCalledOnce());
  first.unmount();
  const second = show();
  second.unmount();
  expect(vi.mocked(workspaces.members).mock.calls[1]![2].aborted).toBe(true);
});
