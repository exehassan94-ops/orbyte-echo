import { cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react';
import { afterEach, expect, it, vi } from 'vitest';
import { workspaces } from '@orbyte-echo/contracts';
vi.mock('@orbyte-echo/contracts', () => ({
  workspaces: {
    policyHistory: vi.fn(),
    reviewLead: vi.fn(),
    eligibility: vi.fn(),
    grantConsent: vi.fn(),
    withdrawConsent: vi.fn(),
    suppress: vi.fn(),
    leads: vi.fn(),
    importLeads: vi.fn(),
    updateLead: vi.fn(),
    timeline: vi.fn(),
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

it('opens a workspace CRM without enabling outreach', async () => {
  vi.mocked(workspaces.leads).mockResolvedValue({
    leads: [],
    owners: [],
    used: 0,
    limit: 1000,
    hasMore: false,
  });
  view();
  click('CRM');
  await screen.findByText('No leads yet.');
});
const sam = {
  id: 'lead',
  version: 'version',
  ownerId: 'user',
  name: 'Sam',
  email: 'sam@example.test',
  phone: '',
  company: 'Cedar',
  stage: 'New',
  contactAllowed: false,
} as const;
const crmData = {
  leads: [sam],
  owners: [{ userId: 'user', role: 'owner' as const }],
  used: 1,
  limit: 1000,
  hasMore: false,
};
const report = {
  rows: [
    {
      row: 2,
      status: 'ready' as const,
      name: 'Sam',
      email: sam.email,
      phone: '',
      company: 'Cedar',
      error: '',
    },
  ],
  imported: 0,
};
it('previews a file, invalidates edits, imports, opens history and saves a deal', async () => {
  vi.mocked(workspaces.leads)
    .mockResolvedValue(crmData)
    .mockResolvedValueOnce({ ...crmData, leads: [], hasMore: true });
  vi.mocked(workspaces.importLeads)
    .mockResolvedValueOnce(report)
    .mockResolvedValueOnce(report)
    .mockResolvedValue({ ...report, imported: 1 });
  vi.mocked(workspaces.timeline).mockResolvedValue({
    events: [
      {
        kind: 'Imported',
        stage: 'New',
        version: 'v',
        actorId: 'user',
        ownerId: null,
        createdAt: '2030-01-01T00:00:00.000Z',
        timezone: 'Asia/Kolkata',
      },
    ],
  });
  vi.mocked(workspaces.updateLead).mockResolvedValue({ status: 'ok' });
  view();
  click('CRM');
  await screen.findByText('No leads yet.');
  const input = screen.getByLabelText('Choose CSV');
  fireEvent.change(input, { target: { files: [{ size: 40000 }] } });
  await screen.findByText(/Choose a file/);
  await waitFor(() =>
    expect((input.closest('fieldset') as HTMLFieldSetElement).disabled).toBe(false),
  );
  fireEvent.change(input, { target: { files: [{ size: 20, text: async () => 'CSV' }] } });
  await screen.findByDisplayValue('CSV');
  click('Preview CSV');
  await screen.findByText(/Row 2/);
  fireEvent.change(screen.getByLabelText('CSV text'), { target: { value: 'changed' } });
  expect(screen.queryByText('Import ready rows')).toBeNull();
  click('Preview CSV');
  await screen.findByText(/Row 2/);
  click('Import ready rows');
  await screen.findByText('Imported 1 leads.');
  await screen.findByText('Sam');
  click('Sam');
  await screen.findByText('Timeline');
  // Timeline markup can commit before the lead-detail focus effect runs.
  await waitFor(() => expect(document.activeElement).toBe(screen.getByLabelText('Lead owner')));
  await screen.findByText('Contact permissions');
  click('Close details');
  click('Sam');
  await screen.findByText('Timeline');
  fireEvent.change(screen.getByLabelText('Deal stage'), { target: { value: 'Won' } });
  click('Save lead');
  await screen.findByText('Lead updated.');
  expect(workspaces.updateLead).toHaveBeenCalledWith(
    'synthetic',
    'a',
    'lead',
    { version: 'version', stage: 'Won', ownerId: 'user' },
    expect.anything(),
  );
});
it('loads more leads, displays limits and handles restricted access', async () => {
  vi.mocked(workspaces.leads)
    .mockResolvedValueOnce({ ...crmData, hasMore: true })
    .mockResolvedValueOnce({
      ...crmData,
      limit: 2,
      used: 2,
      leads: [{ ...sam, id: 'next', name: 'Ben', ownerId: null, company: '' }],
    })
    .mockRejectedValueOnce({ status: 409 })
    .mockRejectedValueOnce(Error())
    .mockRejectedValueOnce({ status: 403 })
    .mockRejectedValueOnce({ status: 401 });
  vi.mocked(workspaces.importLeads).mockResolvedValue(report);
  view();
  click('CRM');
  await screen.findByText('Sam');
  click('Load more leads');
  await screen.findByText('Ben');
  fireEvent.change(screen.getByLabelText('CSV text'), { target: { value: 'csv' } });
  click('Preview CSV');
  await screen.findByText('Lead limit exceeded.');
  for (const text of [/Check the CSV/, /Could not confirm/, /An active plan/]) {
    click('Refresh leads');
    await screen.findByText(text);
  }
  expect(screen.queryByText('Sam')).toBeNull();
  click('Refresh leads');
  await waitFor(() => expect(expire).toHaveBeenCalled());
});

it('checks precise evidence, records, withdraws, cancels and confirms suppression', async () => {
  const blocked = {
    start: '10:00',
    end: '18:00',
    review: '',
    reviewVersion: '',
    reasons: ['delivery-disabled' as const],
    permissionActive: false,
    contactAllowed: false as const,
    suppressed: false,
    timezone: 'Asia/Kolkata',
    consentId: null,
    expiresAt: null,
  };
  const active = {
    ...blocked,
    permissionActive: true,
    consentId: 'receipt',
    expiresAt: '2031-01-01T00:00:00.000Z',
  };
  vi.mocked(workspaces.leads).mockResolvedValue({
    ...crmData,
    leads: [{ ...sam, phone: '+919876543210' }],
  });
  vi.mocked(workspaces.timeline).mockResolvedValue({ events: [] });
  vi.mocked(workspaces.eligibility)
    .mockResolvedValueOnce(blocked)
    .mockResolvedValueOnce(active)
    .mockResolvedValueOnce(blocked)
    .mockResolvedValueOnce({ ...blocked, suppressed: true });
  view();
  click('CRM');
  await screen.findByText('Sam');
  click('Sam');
  await screen.findByText('Contact permissions');
  const choose = (label: string, value: string) =>
    fireEvent.change(screen.getByLabelText(label), { target: { value } });
  choose('Channel', 'email');
  choose('Scope', 'quote');
  choose('Purpose', 'follow-up');
  click('Check permission');
  await screen.findByText('No active permission on file.');
  await screen.findByText('Request manual review');
  choose('Evidence source', 'signed-form');
  choose('Evidence reference', 'receipt-1');
  choose('Granted at', '2025-01-01T10:00');
  choose('Expires at', '2031-01-01T10:00');
  click('Record permission');
  await screen.findByText(/Permission on file until/);
  expect(workspaces.grantConsent).toHaveBeenCalledWith(
    'synthetic',
    'a',
    expect.objectContaining({
      leadId: 'lead',
      scope: 'quote',
      purpose: 'follow-up',
      channel: 'email',
      reference: 'receipt-1',
    }),
    expect.anything(),
  );
  click('Withdraw this permission');
  await screen.findByText('No active permission on file.');
  expect(workspaces.withdrawConsent).toHaveBeenCalledWith(
    'synthetic',
    'a',
    { leadId: 'lead', consentId: 'receipt' },
    expect.anything(),
  );
  click('Opt out all channels');
  click('Cancel opt-out');
  expect(workspaces.suppress).not.toHaveBeenCalled();
  click('Opt out all channels');
  click('Confirm opt-out');
  await screen.findByText('All channels suppressed.');
  expect(screen.queryByText('Record permission')).toBeNull();
});

it('holds a lead for review, shows evidence and resolves without enabling delivery', async () => {
  const state = {
    start: '10:00',
    end: '18:00',
    timezone: 'Asia/Kolkata',
    review: '',
    reviewVersion: '',
    permissionActive: false,
    contactAllowed: false as const,
    suppressed: false,
    consentId: null,
    expiresAt: null,
    reasons: ['missing-evidence' as const, 'delivery-disabled' as const],
  };
  vi.mocked(workspaces.eligibility)
    .mockReset()
    .mockResolvedValueOnce(state)
    .mockResolvedValueOnce({ ...state, review: 'verify-recipient', reviewVersion: 'open' })
    .mockResolvedValueOnce({ ...state, reviewVersion: 'closed' });
  vi.mocked(workspaces.leads).mockResolvedValue({
    ...crmData,
    leads: [{ ...sam, phone: '+919876543210' }],
  });
  vi.mocked(workspaces.timeline).mockResolvedValue({ events: [] });
  const at = '2030-01-01T00:00:00.000Z';
  const event = {
    cursor: 'item',
    at,
    kind: 'preview' as const,
    actorId: 'user',
    channel: 'voice',
    purpose: 'sales',
    scope: 'demo',
    timezone: state.timezone,
    source: 'signed-form',
    reference: 'fixture',
    start: state.start,
    end: state.end,
    grantedAt: at,
    expiresAt: at,
    reasons: state.reasons,
  };
  vi.mocked(workspaces.policyHistory)
    .mockResolvedValueOnce({ events: [event], hasMore: true })
    .mockResolvedValueOnce({
      events: [
        {
          ...event,
          cursor: 'earlier',
          kind: 'resolved',
          channel: '',
          source: null,
          grantedAt: null,
          expiresAt: null,
        },
      ],
      hasMore: false,
    });
  view();
  click('CRM');
  await screen.findByText('Sam');
  click('Sam');
  await screen.findByText('Contact permissions');
  click('Check permission');
  await screen.findByText(/Daily calling window/);
  fireEvent.change(screen.getByLabelText('Review reason'), {
    target: { value: 'verify-recipient' },
  });
  click('Request manual review');
  await screen.findByText(/Review pending/);
  click('View audit history');
  await screen.findByText(/Permission checked/);
  click('Older decisions');
  await screen.findByText(/Review resolved/);
  click('Hide audit history');
  click('Resolve manual review');
  await screen.findByText('Request manual review');
  expect(workspaces.reviewLead).toHaveBeenLastCalledWith(
    'synthetic',
    'a',
    { leadId: 'lead', version: 'open', review: 'resolved' },
    expect.anything(),
  );
  expect(screen.getByText('Live delivery is disabled.')).toBeTruthy();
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
