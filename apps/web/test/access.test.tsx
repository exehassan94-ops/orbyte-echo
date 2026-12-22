import { cleanup, fireEvent, render, screen } from '@testing-library/react';
import { afterEach, expect, it, vi } from 'vitest';
import Start from '../app/start/page';
import Login from '../app/login/page';
import { auth, workspaces } from '@orbyte-echo/contracts';
vi.mock('@orbyte-echo/contracts', () => ({
  auth: {
    sessions: vi.fn(),
    register: vi.fn(),
    verify: vi.fn(),
    forgot: vi.fn(),
    reset: vi.fn(),
    logout: vi.fn(),
  },
  workspaces: { list: vi.fn(), dashboard: async () => ({ profile: null, notifications: [] }) },
}));
afterEach(() => {
  cleanup();
  vi.resetAllMocks();
});
const click = (name: string) => fireEvent.click(screen.getByRole('button', { name }));
const fill = (label: string, value: string) =>
  fireEvent.change(screen.getByLabelText(label), { target: { value } });
const email = 'member@example.test';
const password = 'demo sample only';
const token = 'X'.repeat(43);
function credentials() {
  fill('Email', email);
  fill('Password', password);
}
it('registers, verifies and resets with local messages', async () => {
  render(<Start />);
  credentials();
  click('Create account');
  await screen.findByRole('heading', { name: 'Verify email' });
  expect(auth.register).toHaveBeenCalledWith({ email, password }, expect.anything());
  fill('Verification token', token);
  fill('Password', password);
  click('Verify email');
  await screen.findByText('Email verified. Sign in to continue.');
  expect(auth.verify).toHaveBeenCalledWith({ token, password }, expect.anything());
  click('Forgot password?');
  fill('Email', email);
  click('Request reset');
  await screen.findByLabelText('Reset token');
  fill('Reset token', token);
  fill('New password', password);
  click('Save password');
  await screen.findByText('Password updated. Sign in again.');
  expect(auth.forgot).toHaveBeenCalled();
  expect(auth.reset).toHaveBeenCalledWith({ token, password }, expect.anything());
});
it('supports OTP, workspace discovery and logout', async () => {
  vi.mocked(auth.sessions).mockResolvedValue({ accessToken: token });
  vi.mocked(workspaces.list).mockResolvedValue({
    workspaces: [{ name: 'Demo team', id: '1', role: 'owner' }],
  });
  render(<Login />);
  credentials();
  fill('Authenticator code (optional)', '012345');
  click('Sign in');
  await screen.findByText('Demo team');
  expect(auth.sessions).toHaveBeenCalledWith({ email, password, otp: '012345' }, expect.anything());
  expect(workspaces.list).toHaveBeenCalledWith(token, expect.anything());
  expect(document.body.textContent).not.toContain(token);
  click('Sign out');
  await screen.findByText('Signed out.');
  expect(auth.logout).toHaveBeenCalledWith(token, expect.anything());
});
it('keeps errors private and permits retry after failed lookup', async () => {
  vi.mocked(auth.sessions)
    .mockRejectedValueOnce(Error('private'))
    .mockResolvedValue({ accessToken: token });
  vi.mocked(workspaces.list).mockRejectedValueOnce(Error()).mockResolvedValue({ workspaces: [] });
  render(<Login />);
  credentials();
  click('Sign in');
  await screen.findByRole('alert');
  expect(document.body.textContent).not.toContain('private');
  click('Sign in');
  await screen.findByText('Retry');
  click('Retry');
  await screen.findByText('No workspaces yet.');
});
it('cancels on unmount and provides direct token entry points', () => {
  vi.mocked(auth.verify).mockReturnValue(new Promise(() => {}));
  const page = render(<Login />);
  click('I have a reset token');
  click('Back to sign in');
  click('I have a verification token');
  fill('Verification token', token);
  fill('Password', password);
  click('Verify email');
  page.unmount();
  expect(vi.mocked(auth.verify).mock.calls[0]![1].aborted).toBe(true);
});
import { renderToStaticMarkup } from 'react-dom/server';
it('prevents credential submission before hydration', () => {
  for (const page of [<Login key="login" />, <Start key="start" />]) {
    const root = document.createElement('div');
    root.innerHTML = renderToStaticMarkup(page);
    expect(root.querySelector('form')?.method).toBe('post');
    expect(root.querySelector('fieldset')?.disabled).toBe(true);
  }
});
it('drops local workspace data even if logout fails', async () => {
  vi.mocked(auth.sessions).mockResolvedValue({ accessToken: token });
  vi.mocked(workspaces.list).mockResolvedValue({
    workspaces: [{ name: 'Private demo', id: '1', role: 'sales' }],
  });
  vi.mocked(auth.logout).mockRejectedValue(Error('offline'));
  render(<Login />);
  credentials();
  click('Sign in');
  await screen.findByText('Private demo');
  click('Sign out');
  expect((await screen.findByRole('alert')).textContent).toContain(
    'server session may still be active',
  );
  expect(screen.queryByText('Private demo')).toBeNull();
  expect(screen.getByLabelText('Email')).toBeTruthy();
});
it('returns to login after a workspace 401', async () => {
  vi.mocked(auth.sessions).mockResolvedValue({ accessToken: token });
  vi.mocked(workspaces.list).mockRejectedValue({ status: 401 });
  render(<Login />);
  credentials();
  click('Sign in');
  await screen.findByText('Session expired. Sign in again.');
  expect(screen.queryByText('Retry')).toBeNull();
  expect(screen.getByLabelText('Email')).toBeTruthy();
});
