import { test, expect } from '@playwright/test';
import AxeBuilder from '@axe-core/playwright';
const west = { id: '10000000-1111-4111-8111-111111111111', role: 'owner', name: 'Cedar Studio' };
const east = { id: '20000000-1111-4111-8111-111111111111', role: 'sales', name: 'Maple Studio' };
test('workspace proxy enforces authentication', async ({ request }) => {
  const response = await request.get('/api/v1/workspaces/' + west.id + '/members');
  expect(response.status()).toBe(401);
});
test('workspace onboarding, keyboard commands, isolation and sign out', async ({ page }, info) => {
  test.setTimeout(100000);
  const errors: string[] = [];
  page.on('pageerror', (e) => errors.push(e.message));
  page.on('console', (m) => {
    if (m.type() === 'error') errors.push(m.text());
  });
  const token = 'q'.repeat(43);
  let savedDiscovery: object[] = [];
  let held = false;
  let reviewVersion = '';
  let granted = false;
  let suppressed = false;
  let imported = false;
  let stage = 'New';
  let onboarded = false;
  let simulated = false;
  let profile: object | null = null;
  let read = false;
  let writes = 0;
  let reads = 0;
  let failNext = false;
  await page.route('**/api/v1/**', async (route) => {
    const r = route.request();
    const path = new URL(r.url()).pathname;
    const send = (json: object) => route.fulfill({ json });
    if (path.endsWith('/sessions')) return send({ accessToken: token });
    expect(r.headers().authorization).toBe('Bearer ' + token);
    if (path.endsWith('/logout')) return send({ status: 'ok' });
    if (path.endsWith('/workspaces')) {
      if (r.method() === 'POST') {
        expect(r.postDataJSON()).toEqual({ name: west.name });
        onboarded = true;
        return send(west);
      }
      return send({ workspaces: onboarded ? [west, east] : [] });
    }

    if (path.endsWith('/assistants')) return send({ limit: 1, assistants: [] });
    if (path.endsWith('/retrieve')) {
      const { query, version } = r.postDataJSON();
      expect(version).toBe(west.id);
      expect(['guide', 'What are your opening hours']).toContain(query);
      return send({
        outcome: 'matches',
        passages: [
          { kind: 'document', title: 'guide.txt', text: 'Approved guide', sourceId: east.id },
        ],
      });
    }
    if (path.endsWith('/publish')) {
      const { profile, version } = r.postDataJSON();
      expect(version).toBe('');
      expect(profile.documents).toEqual([{ title: 'guide.txt', text: 'Approved guide' }]);
      return send({
        assistantId: path.split('/').at(-2),
        profile,
        revision: 1,
        version: west.id,
        publishedAt: new Date().toISOString(),
      });
    }
    if (path.endsWith('/discovery/recommendation')) {
      const body = r.postDataJSON();
      expect(body.version).toBe('');
      expect(body.note).toBe('Ask about opening hours');
      return send({ note: body.note, focus: body.focus, version: west.id });
    }
    if (path.endsWith('/discovery/website')) {
      const body = r.postDataJSON();
      expect(body.position).toBe('0');
      const capturedAt = '2026-01-14T05:00:00.000Z';
      if (body.operation === 'remove')
        return send({ capturedAt, status: 'removed', reason: 'removed', evidence: [] });
      expect(body.operation).toBe('analyze');
      return send({
        capturedAt,
        status: 'conflict',
        reason: 'none',
        evidence: [
          {
            page: 'https://cedar.example.test/book',
            observedAt: capturedAt,
            quote: 'Online booking available.',
            availability: 'online',
          },
          {
            page: 'https://cedar.example.test/faq',
            observedAt: capturedAt,
            quote: 'In-person booking only.',
            availability: 'in-person',
          },
        ],
      });
    }
    if (path.endsWith('/discovery')) {
      if (r.method() === 'GET') return send({ searches: savedDiscovery });
      const body = r.postDataJSON();
      expect(body).toMatchObject({ city: 'Delhi', sector: 'Retail', budget: '2' });
      const createdAt = '2026-01-12T05:00:00.000Z';
      const snapshot = {
        ...body,
        used: 2,
        createdAt,
        results: [
          {
            name: 'Cedar Demo Market',
            city: 'Delhi',
            sector: 'Retail',
            sources: ['Directory', 'Registry'].map((source) => ({ source, observedAt: createdAt })),
          },
        ],
      };
      savedDiscovery = [snapshot];
      return send(snapshot);
    }
    const contact = { name: 'Sam', email: 'sam@example.test', company: 'Cedar', phone: '' };

    if (path.endsWith('/consents') || path.endsWith('/consents/withdrawals')) {
      granted = path.endsWith('/consents');
      if (granted)
        expect(r.postDataJSON()).toMatchObject({
          source: 'signed-form',
          channel: 'email',
          scope: 'demo',
          purpose: 'sales',
          reference: 'receipt-1',
          leadId: east.id,
        });
      else expect(r.postDataJSON()).toEqual({ leadId: east.id, consentId: west.id });
      return send({ status: 'ok' });
    }

    if (path.endsWith('/eligibility/reviews')) {
      held = r.postDataJSON().review === 'verify-source';
      reviewVersion = held ? west.id : east.id;
      return send({ status: 'ok' });
    }
    if (path.endsWith('/policy-history'))
      return send({
        events: [
          {
            cursor: west.id,
            kind: 'verify-source',
            at: '2030-01-01T00:00:00.000Z',
            actorId: west.id,
            channel: '',
            purpose: '',
            scope: '',
            reasons: [],
            source: null,
            reference: null,
            grantedAt: null,
            expiresAt: null,
            timezone: 'Asia/Kolkata',
            start: '10:00',
            end: '18:00',
          },
        ],
        hasMore: false,
      });
    if (path.endsWith('/eligibility/preview'))
      return send({
        start: '10:00',
        end: '18:00',
        review: held ? 'verify-source' : '',
        reviewVersion,
        reasons: [
          ...(held ? ['manual-review'] : []),
          ...(suppressed ? ['suppressed'] : granted ? [] : ['missing-evidence']),
          'delivery-disabled',
        ],
        permissionActive: granted,
        contactAllowed: false,
        suppressed,
        consentId: granted ? west.id : null,
        expiresAt: granted ? '2031-01-01T00:00:00.000Z' : null,
        timezone: 'Asia/Kolkata',
      });
    if (path.endsWith('/suppressions')) {
      suppressed = true;
      return send({ status: 'ok' });
    }
    if (path.endsWith('/leads'))
      return send({
        leads: imported
          ? [
              {
                ...contact,
                id: east.id,
                version: west.id,
                ownerId: west.id,
                contactAllowed: false,
                stage,
              },
            ]
          : [],
        owners: [{ userId: west.id, role: 'owner' }],
        used: imported ? 1 : 0,
        limit: 10000,
        hasMore: false,
      });
    if (path.endsWith('/leads/imports')) {
      imported = r.postDataJSON().mode === 'commit';
      return send({
        rows: [{ ...contact, row: 2, status: 'ready', error: '' }],
        imported: imported ? 1 : 0,
      });
    }
    if (path.endsWith('/timeline'))
      return send({
        events: [
          {
            kind: 'Imported',
            stage: 'New',
            actorId: west.id,
            ownerId: west.id,
            version: east.id,
            createdAt: '2030-01-01T00:00:00.000Z',
            timezone: 'Asia/Kolkata',
          },
        ],
      });
    if (path.endsWith('/leads/' + east.id)) {
      stage = r.postDataJSON().stage;
      return send({ status: 'ok' });
    }
    const receipt = {
      plan: 'Premium',
      version: 1,
      amountPaise: 59900,
      memberLimit: 3,
      interval: 'month',
      simulated: true,
      endsAt: '2030-03-01T00:00:00.000Z',
    };

    if (path.endsWith('/invoices'))
      return send({
        invoices: [
          {
            plan: 'Premium',
            invoiceId: west.id,
            version: 1,
            minutes: 25,
            amountPaise: 59900,
            startsAt: '2030-02-01T00:00:00.000Z',
            endsAt: receipt.endsAt,
            state: 'paid',
          },
        ],
      });

    if (path.endsWith('/wallet/entries'))
      return send({
        entries: [
          {
            kind: 'settle' as const,
            cursor: west.id,
            eventId: west.id,
            holdId: west.id,
            createdAt: '2030-01-01T00:00:00.000Z',
            timezone: 'Asia/Kolkata',
            units: 2,
            released: 1,
            version: 1,
            ratePaise: 100,
            balance: 2,
          },
        ],
        hasMore: false,
      });
    if (path.endsWith('/wallet'))
      return send({
        available: 2,
        held: 0,
        reservedPaise: 0,
        spentPaise: 0,
        limitPaise: 10000,
        threshold: 2,
        reviewCount: 0,
        canBuy: true,
        version: '',
        invoices: [],
      });
    if (path.endsWith('/subscription')) {
      expect(path).toContain(west.id);
      return send({ members: 1, subscription: simulated ? receipt : null });
    }
    if (path.endsWith('/checkout')) {
      expect(simulated).toBe(false);
      expect(r.postDataJSON()).toEqual({
        plan: 'Premium',
        interval: 'month',
        requestId: expect.any(String),
      });
      simulated = true;
      return send(receipt);
    }
    if (path.endsWith('/dashboard')) {
      reads++;
      if (failNext) {
        failNext = false;
        return send({ malformed: true });
      }
      const saved = path.includes(west.id) ? profile : null;
      return send({
        timezone: 'America/New_York',
        profile: saved,
        notifications: saved ? [{ id: 1, message: 'Business profile updated', read }] : [],
      });
    }
    if (path.endsWith('/profile')) {
      expect(path).toContain(west.id);
      expect(r.method()).toBe('PATCH');
      expect(r.postDataJSON().version).toBe('');
      profile = { ...r.postDataJSON(), version: west.id };
      writes++;
      return send({ status: 'ok' });
    }
    if (path.endsWith('/notifications')) {
      expect(path).toContain(west.id);
      expect(r.postDataJSON()).toEqual({ through: '1', action: 'read' });
      read = true;
      return send({ status: 'ok' });
    }
    if (path.endsWith('/accept')) return send({ status: 'ok' });
    if (path.endsWith('/members')) {
      const member = path.includes(west.id) ? west : east;
      return send({ members: [{ userId: member.id, role: member.role }] });
    }
    throw Error('Unexpected dashboard request');
  });
  const button = (name: string) => page.getByRole('button', { name, exact: true });
  const signIn = async () => {
    await page.getByLabel('Email', { exact: true }).fill('owner@example.test');
    await page.getByLabel('Password', { exact: true }).fill('synthetic preview sample');
    await button('Sign in').click();
  };
  await page.goto('/login');
  await signIn();
  await page.getByLabel('Workspace name').fill(west.name);
  await button('Create workspace').click();
  await expect(page.getByRole('heading', { name: 'Overview' })).toBeVisible();
  for (const width of [320, 375, 768, 1024, 1366, 1440, 1920, 2560]) {
    await page.setViewportSize({ width, height: 900 });
    await page.evaluate(() => document.fonts.ready);
    expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBe(width);
    if (width === 375 || width === 1440) {
      await page.screenshot({ path: info.outputPath('public-dashboard-' + width + '.png') });
      const violations = (await new AxeBuilder({ page }).analyze()).violations.filter((v) =>
        ['serious', 'critical'].includes(v.impact ?? ''),
      );
      expect(violations.map((v) => [v.id, v.nodes.map((n) => n.target)])).toEqual([]);
    }
    if (width === 375) {
      await page.emulateMedia({ reducedMotion: 'reduce' });
      await button('Menu').click();
      await page.keyboard.press('Escape');
      await expect(page.getByRole('navigation', { name: 'Dashboard' })).toBeHidden();
    }
  }
  await page.setViewportSize({ width: 1280, height: 850 });
  await button('Subscription').click();
  await button('Choose Premium').click();
  await button('Confirm simulation').click();
  await expect(page.getByText('Premium active')).toBeVisible();
  await expect(page.getByText(/28 Feb 2030.*America\/New_York/)).toBeVisible();

  await button('View invoices').click();
  await expect(page.getByText('Premium · paid')).toBeVisible();
  await button('Cancel renewal').click();

  await button('Keep plan').click();
  await button('Open wallet').click();
  await expect(page.getByText('2 minutes available')).toBeVisible();
  await page.setViewportSize({ width: 375, height: 810 });
  await button('Add 10 minutes').click();
  await expect(button('Confirm test top-up')).toBeVisible();
  expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(true);
  await button('Go back').click();
  await page.getByLabel(/Monthly limit/).focus();
  await page.screenshot({ path: info.outputPath('public-wallet.png') });
  await button('View usage statement').click();
  await page.locator('.wallet summary').press('Enter');
  await expect(page.getByText(/Tariff v1/)).toBeVisible();
  expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(true);
  await page.screenshot({ path: info.outputPath('public-statement.png') });
  const walletScan = await new AxeBuilder({ page }).include('.wallet').analyze();
  expect(
    walletScan.violations.filter((v) => ['critical', 'serious'].includes(v.impact ?? '')),
  ).toEqual([]);
  await button('Close wallet').click();
  await page.setViewportSize({ width: 1280, height: 850 });
  await page.screenshot({ path: info.outputPath('public-subscription.png') });
  await button('Assistants').press('Enter');
  await button('New assistant').click();
  await page.getByLabel('Assistant name').fill('Mira');
  await page.getByLabel('Service', { exact: true }).fill('Consultation');
  await page.getByLabel('Price (INR)').fill('150.25');
  await page.getByLabel('Minimum (INR)').fill('125');
  await page.getByLabel(/Import text/).setInputFiles({
    name: 'guide.txt',
    mimeType: 'text/plain',
    buffer: Buffer.from('Approved guide'),
  });
  await expect(page.getByLabel('Title 1')).toHaveValue('guide.txt');
  for (const width of [375, 1280]) {
    await page.setViewportSize({ width, height: 850 });
    expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(
      width,
    );
    await page
      .locator('.assistants')
      .screenshot({ path: info.outputPath('public-assistants-' + width + '.png') });
  }
  const audit = await new AxeBuilder({ page }).include('.assistants').analyze();
  expect(audit.violations.filter((v) => ['critical', 'serious'].includes(v.impact ?? ''))).toEqual(
    [],
  );
  await button('Publish version').press('Enter');
  await expect(page.getByText('Mira · v1')).toBeVisible();
  await button('Back to list').click();
  await page.getByLabel('Search published knowledge').fill('guide');
  await button('Find passages').press('Enter');
  await expect(page.getByText(east.id, { exact: false })).toBeVisible();
  for (const width of [375, 1280]) {
    await page.setViewportSize({ width, height: 850 });
    expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(
      width,
    );
    await page
      .locator('.assistants')
      .screenshot({ path: info.outputPath('public-passages-' + width + '.png') });
  }
  const passageScan = await new AxeBuilder({ page }).include('.assistants').analyze();
  expect(
    passageScan.violations.filter((v) => ['critical', 'serious'].includes(v.impact ?? '')),
  ).toEqual([]);
  // Voice playground: the fake capture device feeds the labelled demo transcript.
  const message = page.getByLabel('Your message');
  await expect(page.getByText('Microphone off.')).toBeVisible();
  const voice = page.locator('.voice-playground');
  await expect(voice.getByText('Conversation not started.')).toBeVisible();
  await button('Start conversation').press('Enter');
  await expect(voice.getByText(/an AI assistant for/)).toBeVisible();
  await button('Start microphone').press('Enter');
  await expect(page.getByText('Listening. Demo transcript only.')).toBeVisible();
  await expect(message).toHaveValue('What are your opening hours');
  await button('Stop microphone').press('Enter');
  await expect(page.getByText('Microphone off.')).toBeVisible();
  await button('Send').press('Enter');
  await expect(page.locator('.voice-playground .policy').getByText('Approved guide')).toBeVisible();
  await expect(page.getByText(/Speaking\.|Reply finished\.|Captions only/)).toBeVisible();
  await button('Interrupt').press('Enter');
  await expect(page.getByText('Speaking.')).toHaveCount(0);
  await expect(voice.getByText(/Call summary: Outcome: In progress\. Turns: 1\./)).toBeVisible();
  await expect(
    voice.getByText(/Reply time in this browser, speech excluded: last \d+ ms/),
  ).toBeVisible();
  await expect(
    voice.getByText(/Transcript confidence \(scripted demo\): last 0\.\d\d/),
  ).toBeVisible();
  await button('Run baseline scenarios').press('Enter');
  await expect(voice.getByText(/60 of 60 baseline scenarios passed/)).toBeVisible();
  await expect(
    voice.getByText('English 20 of 20, Hindi 20 of 20, Hinglish 20 of 20.'),
  ).toBeVisible();
  await page.evaluate(() => {
    navigator.mediaDevices.getUserMedia = () =>
      Promise.reject(new DOMException('denied', 'NotAllowedError'));
  });
  await button('Start microphone').press('Enter');
  await expect(page.getByText('Microphone blocked. Type your message instead.')).toBeVisible();
  await message.fill('What are your opening hours');
  await button('Send').press('Enter');
  await expect(page.locator('.voice-playground .policy').getByText('Approved guide')).toBeVisible();
  const speakLine = async (line: string) => {
    await message.fill(line);
    await button('Send').press('Enter');
  };
  await button('New conversation').press('Enter');
  await speakLine('I need a website');
  await expect(voice.getByText(/costs ₹150\.25/)).toBeVisible();
  await speakLine('yes');
  await speakLine('Kal chaar baje');
  await expect(voice.getByText('Do you mean 4 AM or 4 PM?')).toBeVisible();
  await expect(voice.getByText(/Demo booking confirmed/)).toHaveCount(0);
  await speakLine('Mujhe dobara call mat karna');
  await expect(
    voice.getByText('Opt-out recorded for this synthetic contact. No further outreach.'),
  ).toBeVisible();
  await expect(voice.getByText('Stage: Opt-out. Outcome: Opt-out.')).toBeVisible();
  await expect(message).toBeDisabled();
  for (const width of [375, 1280]) {
    await page.setViewportSize({ width, height: 850 });
    expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(
      width,
    );
    await page
      .locator('.assistants')
      .screenshot({ path: info.outputPath('public-voice-' + width + '.png') });
  }
  const voiceScan = await new AxeBuilder({ page }).include('.assistants').analyze();
  expect(
    voiceScan.violations.filter((v) => ['critical', 'serious'].includes(v.impact ?? '')),
  ).toEqual([]);
  await button('Discovery').press('Enter');
  await page.getByRole('combobox', { name: 'City', exact: true }).selectOption('Delhi');
  await page.getByRole('combobox', { name: 'Sector', exact: true }).selectOption('Retail');
  await page.getByRole('combobox', { name: 'Source budget', exact: true }).selectOption('2');
  await button('Search and save').press('Enter');
  await expect(page.getByText('Cedar Demo Market')).toBeVisible();
  await expect(page.getByText(/Registry · Observed/)).toBeVisible();
  await button('Overview').click();
  await button('Discovery').click();
  await button('Delhi · Retail · 2 units').click();
  await expect(page.getByText('Cedar Demo Market')).toBeVisible();
  await button('Analyze website').press('Enter');
  await expect(page.getByText(/Conflicting evidence/)).toBeVisible();
  await expect(page.getByText(/In-person booking only/)).toBeVisible();
  await expect(page.getByText('2 / 4', { exact: true })).toBeVisible();
  await page.getByLabel('Internal recommendation').fill('Ask about opening hours');
  await page.getByRole('combobox', { name: 'Pitch focus' }).selectOption('tour');
  const preview = page.getByRole('region', { name: 'Pitch preview' });
  await expect(preview).toContainText('demonstration');
  await expect(preview).not.toContainText(/opening hours|in-person|online booking/i);
  await button('Save recommendation').press('Enter');
  await expect(page.getByText('Saved to this workspace.')).toBeVisible();
  for (const width of [375, 1280]) {
    await page.setViewportSize({ width, height: 820 });
    expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(
      true,
    );
    await page
      .locator('.discovery')
      .screenshot({ path: info.outputPath('public-discovery-' + width + '.png') });
  }
  const scanDiscovery = await new AxeBuilder({ page }).include('.discovery').analyze();
  expect(
    scanDiscovery.violations.filter((v) => ['critical', 'serious'].includes(v.impact ?? '')),
  ).toEqual([]);
  await button('Remove website evidence').click();
  await button('Confirm removal').press('Enter');
  await expect(page.getByText(/Website evidence removed/)).toBeVisible();
  await expect(page.getByText(/In-person booking only/)).toHaveCount(0);
  await expect(preview).toHaveCount(0);
  await button('CRM').click();
  await page.getByLabel('CSV text').fill('name,email,phone,company\nSam,sam@example.test,,Cedar');
  await button('Preview CSV').click();
  await button('Import ready rows').click();
  await button('Sam').press('Enter');
  await expect(page.getByLabel('Lead owner')).toBeFocused();

  await button('Check permission').click();
  await expect(page.getByText('No active permission on file.')).toBeVisible();

  await button('Request manual review').click();
  await button('View audit history').click();
  await page.locator('.policy summary').press('Enter');
  await expect(page.getByText(/Actor ·/)).toBeVisible();
  for (const width of [375, 1280]) {
    await page.setViewportSize({ width, height: 850 });
    expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(
      true,
    );
    await page
      .locator('.permissions')
      .screenshot({ path: info.outputPath('public-permissions-' + width + '.png') });
    const scan = await new AxeBuilder({ page }).include('.permissions').analyze();
    expect(scan.violations.filter((v) => ['serious', 'critical'].includes(v.impact ?? ''))).toEqual(
      [],
    );
  }

  await button('Resolve manual review').click();
  await expect(button('Request manual review')).toBeVisible();
  await expect(page.getByLabel('Granted at')).toHaveCSS('color-scheme', 'dark');
  await page
    .getByRole('combobox', { name: 'Evidence source', exact: true })
    .selectOption('signed-form');
  await page.getByLabel('Evidence reference').fill('bad reference');
  await expect(page.getByLabel('Evidence reference')).toHaveJSProperty('willValidate', true);
  await expect(page.locator('.permissions input[name="reference"]:invalid')).toHaveCount(1);
  await page.getByLabel('Evidence reference').fill('receipt-1');
  await page.getByLabel('Granted at').fill('2025-01-01T10:00');
  await page.getByLabel('Expires at').fill('2031-01-01T10:00');
  await button('Record permission').click();
  await expect(page.getByText(/Permission on file until/)).toBeVisible();
  await button('Withdraw this permission').click();
  await expect(page.getByText('No active permission on file.')).toBeVisible();
  await button('Opt out all channels').click();
  await button('Confirm opt-out').press('Enter');
  await expect(page.getByText('All channels suppressed.')).toBeVisible();
  await page.getByLabel('Deal stage').selectOption('Qualified');
  await button('Save lead').click();
  await expect(page.getByText('Qualified', { exact: true })).toBeVisible();
  for (const width of [1280, 320]) {
    await page.setViewportSize({ width, height: 900 });
    expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(
      true,
    );
    await page
      .locator('.crm')
      .screenshot({ path: info.outputPath('public-crm-' + width + '.png') });
    const scan = await new AxeBuilder({ page }).include('.crm').analyze();
    expect(scan.violations.filter((v) => ['serious', 'critical'].includes(v.impact ?? ''))).toEqual(
      [],
    );
  }
  await page.setViewportSize({ width: 1280, height: 850 });

  await page.keyboard.press('Control+k');
  await page.getByLabel('Search commands').fill('business');
  await button('Go to Business profile').click();
  await page.getByLabel('Industry').fill('Hospitality');
  await page.getByLabel('Description').fill('Private west description');
  await button('Save profile').click();
  await expect(page.getByText('Profile saved.')).toBeVisible();
  await button('Notifications').click();
  await button('Mark all read').click();
  await expect(button('Mark all read')).toHaveCount(0);
  const count = reads;
  await page.evaluate(() => window.dispatchEvent(new Event('offline')));
  await expect(page.getByText(/Offline. Reconnecting/)).toBeVisible();
  failNext = true;
  await page.evaluate(() => window.dispatchEvent(new Event('online')));
  await expect(page.getByRole('alert').filter({ hasText: 'Could not refresh' })).toBeVisible();
  await button('Retry').click();
  await expect(button('Retry')).toHaveCount(0);
  expect(reads).toBeGreaterThan(count);
  expect(writes).toBe(1);
  expect(read).toBe(true);
  await button('Add workspace').click();
  await page.getByLabel('Invitation token').fill('t'.repeat(43));
  await button('Join workspace').click();
  await expect(page.getByLabel('Workspace', { exact: true })).toHaveValue(east.id);
  await button('Business profile').click();
  await expect(page.getByLabel('Description')).toHaveValue('');
  await expect(page.getByLabel('Industry')).toBeDisabled();
  await button('Subscription').click();
  await expect(page.getByText('Only the workspace owner can manage a subscription.')).toBeVisible();
  await button('Notifications').click();
  await expect(page.getByText('No notifications yet')).toBeVisible();
  await button('Team settings').click();
  await expect(page.getByText(east.id)).toBeVisible();
  await page.getByLabel('Workspace', { exact: true }).selectOption(west.id);
  await expect(page.getByText(east.id)).toHaveCount(0);
  await expect(page.getByRole('heading', { name: 'Overview' })).toBeVisible();
  await button('Business profile').click();
  await expect(page.getByLabel('Description')).toHaveValue('Private west description');
  await page.reload();
  await signIn();
  await expect(page.getByLabel('Description')).toHaveValue('Private west description');
  await page.getByLabel('Workspace', { exact: true }).selectOption(east.id);
  await expect(page.getByRole('heading', { name: 'Overview' })).toBeVisible();
  await button('Team settings').click();
  await expect(page.getByText(east.id)).toBeVisible();
  await page.reload();
  await signIn();
  await expect(page.getByText(east.id)).toBeVisible();
  await button('Sign out').click();
  await expect(page.getByText('Signed out.')).toBeVisible();
  expect(errors).toEqual([]);
});

test('a forged payment return stays pending until an owner verifies', async ({ page }) => {
  await page.setViewportSize({ width: 375, height: 800 });
  await page.goto('/checkout/return?razorpay_payment_link_status=paid&razorpay_signature=invalid');
  await expect(page.getByRole('heading', { name: 'Verification pending' })).toBeVisible();
  await expect(page.getByRole('link', { name: 'Sign in to verify' })).toHaveAttribute(
    'href',
    '/login#billing',
  );
  expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(true);
  await expect(page.getByText(/payment successful/i)).toHaveCount(0);
});
