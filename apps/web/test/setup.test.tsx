import { cleanup, fireEvent, render, screen } from '@testing-library/react';
import { afterEach, expect, it, vi } from 'vitest';
import { workspaces } from '@orbyte-echo/contracts';
import Setup from '../app/setup';

vi.mock('@orbyte-echo/contracts', () => ({ workspaces: { create: vi.fn(), accept: vi.fn() } }));
afterEach(() => {
  cleanup();
  vi.resetAllMocks();
});
const complete = vi.fn(),
  expire = vi.fn(),
  cancel = vi.fn();
const bearer = 'session';
const space = { name: 'Acorn', id: 'demo', role: 'owner' } as const;
const token = 'a'.repeat(43);
const props = { bearer, complete, expire, cancel };
function submit(join = false, text = join ? token : '  Acorn  ') {
  const input = screen.getByLabelText(join ? 'Invitation token' : 'Workspace name');
  fireEvent.change(input, { target: { value: text } });
  fireEvent.submit(input.closest('form')!);
}
it('creates a workspace and opens it only after confirmation', async () => {
  vi.mocked(workspaces.create).mockResolvedValue(space);
  render(<Setup {...props} cancel={undefined} />);
  expect(screen.getByText('No workspaces yet.')).toBeTruthy();
  expect(screen.queryByText('Cancel')).toBeNull();
  submit();
  expect(workspaces.create).toHaveBeenCalledWith(bearer, { name: 'Acorn' }, expect.anything());
  expect(complete).not.toHaveBeenCalled();
  await vi.waitFor(() => expect(complete).toHaveBeenCalledWith(space));
});
it('masks an invitation and refreshes memberships on acceptance', async () => {
  vi.mocked(workspaces.accept).mockResolvedValue({ status: 'ok' });
  render(<Setup {...props} />);
  expect(screen.getByLabelText('Invitation token').getAttribute('type')).toBe('password');
  submit(true);
  await vi.waitFor(() => expect(complete).toHaveBeenCalledWith(null));
  expect(workspaces.accept).toHaveBeenCalledWith(bearer, { token }, expect.anything());
});
it('rejects invalid names and tokens before sending', () => {
  render(<Setup {...props} />);
  submit(false, '  ');
  expect(screen.getByRole('alert').textContent).toMatch(/name/i);
  submit(true, 'bad');
  expect(screen.getByRole('alert').textContent).toMatch(/token/i);
  expect(workspaces.create).not.toHaveBeenCalled();
  expect(workspaces.accept).not.toHaveBeenCalled();
  fireEvent.click(screen.getByText('Cancel'));
  expect(cancel).toHaveBeenCalledOnce();
});
it.each([
  [false, 403, /authenticator/i],
  [true, 403, /invitation/i],
  [true, 409, /seat/i],
  [false, 503, /connection/i],
] as const)(
  'handles join=%s and status %s without exposing details',
  async (join, status, pattern) => {
    const failure = { status, message: token };
    vi.mocked(workspaces.create).mockRejectedValue(failure);
    vi.mocked(workspaces.accept).mockRejectedValue(failure);
    render(<Setup {...props} />);
    submit(join);
    expect((await screen.findByRole('alert')).textContent).toMatch(pattern);
    expect(document.body.textContent).not.toContain(token);
    expect(complete).not.toHaveBeenCalled();
    expect(expire).not.toHaveBeenCalled();
  },
);
it('returns to login on session expiry', async () => {
  vi.mocked(workspaces.create).mockRejectedValue({ status: 401 });
  render(<Setup {...props} />);
  submit();
  await vi.waitFor(() => expect(expire).toHaveBeenCalledOnce());
});
it('prevents concurrent submissions and cancels on unmount', async () => {
  let finish!: () => void;
  vi.mocked(workspaces.create).mockReturnValue(
    new Promise((resolve) => {
      finish = () => resolve(space);
    }),
  );
  const view = render(<Setup {...props} />);
  submit();
  submit(true);
  expect(workspaces.accept).not.toHaveBeenCalled();
  const signal = vi.mocked(workspaces.create).mock.calls[0]![2];
  view.unmount();
  expect(signal.aborted).toBe(true);
  finish();
  await Promise.resolve();
  expect(complete).not.toHaveBeenCalled();
});
