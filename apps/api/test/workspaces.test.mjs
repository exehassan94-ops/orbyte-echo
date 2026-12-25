import assert from 'node:assert/strict';
import { test } from 'node:test';
import { fakeWebhook } from '../dist/webhook.js';
import { Buffer } from 'node:buffer';
import { createHmac, randomBytes, randomUUID } from 'node:crypto';
import { listen } from '../dist/main.js';
test('workspace HTTP contract rejects untrusted fields, missing credentials and invalid roles', async (t) => {
  const seen = [];
  const app = await listen(0, undefined, undefined, async (command) => {
    seen.push(command);
    if (command.op === 'members') throw Error('private');
    if (command.op === 'accept') return 409;
    return { status: 'ok' };
  });
  t.after(() => app.close());
  const id = randomUUID(),
    member = '/' + id + '/members/' + randomUUID(),
    inv = '/' + id + '/invitations';
  const token = 'a'.repeat(43);
  async function send(method, path, body, status, bearer = token) {
    const res = await globalThis.fetch((await app.getUrl()) + '/api/v1/workspaces' + path, {
      method,
      headers: {
        authorization: 'Bearer ' + bearer,
        ...(body ? { 'content-type': 'application/json' } : {}),
      },
      body: JSON.stringify(body),
    });
    assert.equal(res.status, status, path);
    assert.equal(res.headers.get('cache-control'), 'no-store');
    assert.deepEqual(await res.json(), { status: status === 200 ? 'ok' : 'error' });
  }
  const root = '/' + id;
  const checkout = { plan: 'Basic', interval: 'month', requestId: randomUUID() };
  for (const invalid of [
    { plan: 'Other' },
    { plan: 'Premium ' },
    { interval: 'year' },
    { amount: 1 },
    { requestId: 'bad' },
    { interval: 1 },
    { plan: null },
  ])
    await send('POST', root + '/checkout', { ...checkout, ...invalid }, 400);
  assert.equal(seen.length, 0);
  await send('POST', root + '/checkout', checkout, 200);
  assert.equal(seen.at(-1).op, 'checkout');
  await send('GET', root + '/subscription', undefined, 200);
  await send('POST', root + '/entitlements', { feature: 'unknown' }, 400);
  await send('POST', root + '/entitlements', { feature: 'workflows' }, 200);
  await send('GET', root + '/dashboard', undefined, 200);
  assert.equal(seen.at(-1).op, 'dashboard');
  await send('GET', root + '/dashboard?other=1', undefined, 400);
  const profile = {
    name: 'Acme',
    industry: ' Music ',
    language: 'Hinglish',
    description: ' a\nb ',
    version: '',
  };
  for (const invalid of [
    { extra: 'extra' },
    { name: ' ' },
    { industry: '\n' },
    { industry: 'a'.repeat(101) },
    { description: ' ' },
    { description: 'x'.repeat(501) },
    { description: '\u0000' },
    { language: 'English ' },
    { version: 'bad' },
  ]) {
    await send('PATCH', root + '/profile', { ...profile, ...invalid }, 400);
  }
  await send('PATCH', root + '/profile', profile, 200);
  assert.equal(seen.at(-1).industry, 'Music');
  assert.equal(seen.at(-1).description, 'a\nb');
  await send(
    'PATCH',
    root + '/profile',
    { ...profile, version: id, description: '🌿'.repeat(500) },
    200,
  );
  for (const through of [1, '', '-1', '0', '01', '1e2', '2147483648'])
    await send('POST', root + '/notifications', { action: 'read', through }, 400);
  await send('POST', root + '/notifications', { action: 'reset', through: '1' }, 400);
  for (const action of ['read', 'clear'])
    await send('POST', root + '/notifications', { action, through: '2147483647' }, 200);
  assert.equal(seen.at(-1).op, 'updateNotifications');
  await send('GET', '', undefined, 401, 'bad');

  await send(
    'POST',
    '/' + id + '/sandbox',
    { plan: 'Basic', interval: 'year', requestId: id },
    400,
  );
  await send(
    'POST',
    '/' + id + '/sandbox',
    { plan: 'Premium', interval: 'month', requestId: id },
    200,
  );
  await send('POST', '/' + id + '/sandbox/verify', { status: 'paid' }, 400);
  await send('POST', '/' + id + '/sandbox/verify', {}, 200);

  const path = '/' + id + '/discovery';
  const searchBody = { city: 'Delhi', sector: 'All', budget: '2', requestId: id };
  await send('GET', path, undefined, 200);
  const draft = {
    requestId: id,
    position: '0',
    version: '',
    focus: 'booking',
    note: 'Check sources',
  };
  await send('POST', path + '/recommendation', draft, 200);
  for (const patch of [
    { focus: 'send' },
    { note: ' ' },
    { note: 'x'.repeat(301) },
    { note: 'x\ny' },
    { version: 'bad' },
    { position: '9' },
    { contactAllowed: true },
  ])
    await send('POST', path + '/recommendation', { ...draft, ...patch }, 400);
  const websiteBody = { requestId: id, position: '0', operation: 'analyze' };
  await send('POST', path + '/website', websiteBody, 200);
  await send('POST', path + '/website', { ...websiteBody, operation: 'remove' }, 200);
  for (const patch of [
    { url: 'https://example.test' },
    { position: '-1' },
    { position: '6' },
    { position: 0 },
    { operation: 'live' },
    { requestId: 'bad' },
  ])
    await send('POST', path + '/website', { ...websiteBody, ...patch }, 400);
  await send('POST', path, searchBody, 200);
  for (const change of [
    { city: 'unknown' },
    { sector: 'other' },
    { budget: 1 },
    { budget: '0' },
    { budget: '7' },
    { budget: '01' },
    { requestId: 'bad' },
    { provider: 'live' },
  ])
    await send('POST', path, { ...searchBody, ...change }, 400);
  const postPolicy = (route, body, status = 200) =>
    send('POST', '/' + id + '/' + route, body, status);
  const context = { leadId: id, channel: 'voice', purpose: 'sales', scope: 'demo' };
  const evidence = {
    ...context,
    source: 'signed-form',
    reference: 'receipt-1',
    grantedAt: '2030-01-01T00:00:00.000Z',
    expiresAt: '2030-02-01T00:00:00.000Z',
  };
  await postPolicy('eligibility/preview', context);
  await postPolicy('eligibility/reviews', { leadId: id, review: 'verify-source', version: '' });
  await postPolicy('eligibility/reviews', { leadId: id, review: 'allow', version: '' }, 400);
  await postPolicy('eligibility/reviews', { leadId: id, review: 'resolved', version: 'bad' }, 400);
  await send('GET', '/' + id + '/leads/' + id + '/policy-history', undefined, 200);
  await postPolicy('consents', evidence);
  for (const patch of [
    { channel: 'sms' },
    { leadId: '' },
    { purpose: 'all' },
    { scope: '*' },
    { source: 'public' },
    { reference: ' ' },
    { grantedAt: 'yesterday' },
    { grantedAt: '0000-01-01T00:00:00.000Z' },
    { expiresAt: '2030-02-30T00:00:00.000Z' },
    { recipient: 'other' },
  ])
    await postPolicy('consents', { ...evidence, ...patch }, 400);
  await postPolicy('consents/withdrawals', { leadId: id, consentId: id });
  await postPolicy('suppressions', { leadId: id });
  const leads = '/' + id + '/leads';
  await send('GET', leads, undefined, 200);
  await send('GET', leads + '?before=' + id, undefined, 200);
  await send('POST', leads + '/imports', { csv: 'test', mode: 'preview' }, 200);
  for (const body of [
    { csv: 'test', mode: 'send' },
    { csv: 'x'.repeat(32769), mode: 'commit' },
    { csv: 'test', mode: 'commit', consent: 'true' },
  ])
    await send('POST', leads + '/imports', body, 400);
  await send('PATCH', leads + '/' + id, { ownerId: id, stage: 'Won', version: id }, 200);
  await send('PATCH', leads + '/' + id, { ownerId: 'bad', stage: 'Won', version: id }, 400);
  await send('PATCH', leads + '/' + id, { ownerId: id, stage: 'Spam', version: id }, 400);
  await send('GET', leads + '/' + id + '/timeline', undefined, 200);
  await send('GET', leads + '/bad/timeline', undefined, 400);
  const wallet = '/' + id + '/wallet';
  await send('GET', wallet + '/entries', undefined, 200);
  await send('GET', wallet + '/entries?before=' + id, undefined, 200);
  assert.equal(seen.at(-1).before, id);
  for (const q of ['before=', 'before=x', 'before=' + id + '&before=' + id, 'workspace=' + id])
    await send('GET', wallet + '/entries?' + q, undefined, 400);
  await send('GET', wallet, undefined, 200);
  await send('POST', wallet + '/top-ups', { requestId: id, units: 200 }, 400);
  await send('POST', wallet + '/top-ups', { requestId: id }, 200);
  for (const limitPaise of ['-1', '0.1', '9999999999', '1e3', ' 10'])
    await send('PATCH', wallet + '/limits', { limitPaise, threshold: '2', version: '' }, 400);
  await send('PATCH', wallet + '/limits', { limitPaise: '0', threshold: '2', version: '' }, 200);
  await send('GET', '/' + id + '/invoices', undefined, 200);
  await send('POST', '/' + id + '/cancel', { invoiceId: 'wrong' }, 400);
  await send('POST', '/' + id + '/cancel', { invoiceId: id }, 200);
  assert.equal(seen.at(-1).requestId, id);
  await send('GET', '', undefined, 200);
  const route = '/' + id + '/members/';
  for (const query of ['', '?role=unknown', '?role=sales&role=owner', '?role=sales&workspace=bad'])
    await send('GET', route + 'search' + query, undefined, 400);
  await send('GET', route + 'search?role=owner', undefined, 200);
  assert.equal(seen.at(-1).role, 'owner');
  await send('GET', route + 'export', undefined, 200);
  await send('GET', '/bad/members', undefined, 400);
  await send('GET', '/' + id + '/members', undefined, 503);
  for (const body of [
    undefined,
    [],
    { name: ' ' },
    { name: 'x'.repeat(101) },
    { name: 'ok', role: 'owner' },
    { name: 3 },
  ])
    await send('POST', '', body, 400);
  await send('POST', '', { name: ' Demo ' }, 200);
  assert.equal(seen.at(-1).name, 'Demo');
  await send('POST', inv, { email: 'bad', role: 'sales' }, 400);
  await send('POST', inv, { email: 'A@example.org', role: 'manager' }, 200);
  assert.equal(seen.at(-1).email, 'a@example.org');
  await send('POST', '/accept', { token: 'x' }, 400);
  await send('POST', '/accept', { token }, 409);
  await send('DELETE', inv, { email: 'a@example.org' }, 200);
  await send('DELETE', member, undefined, 200);
  await send('DELETE', '/' + id + '/members/bad', undefined, 400);
  for (const role of ['owner', 'none', 3]) await send('PATCH', member, { role }, 400);
  await send('PATCH', member, { role: 'administrator' }, 200);
});

test('fake webhook fails closed without a key', async (t) => {
  const app = await listen(0);
  t.after(() => app.close());
  const response = await globalThis.fetch((await app.getUrl()) + '/api/v1/webhooks/fake', {
    method: 'POST',
    headers: { 'content-type': 'application/json' },
    body: '{}',
  });
  assert.equal(response.status, 401);
});

test('signed callbacks bind the exact wire bytes and never dispatch invalid or live requests', async (t) => {
  const key = randomBytes(32).toString('hex');
  const env = {
    ORBYTE_ECHO_FAKE_WEBHOOK_SECRET: key,
    ORBYTE_ECHO_PROVIDER_MODE: 'fake',
    ORBYTE_ECHO_APP_ENV: 'test',
    ORBYTE_ECHO_LIVE_PAYMENTS_ENABLED: 'false',
  };
  const payload = {
    workspaceId: randomUUID(),
    invoiceId: randomUUID(),
    eventId: randomUUID(),
    kind: 'renewed',
    amountPaise: 39900,
  };
  const raw = JSON.stringify(payload, null, 2);
  const sign = (body) => createHmac('sha256', key).update(body).digest('hex');
  const calls = [];
  const pool = {
    query: async (_, params) => {
      calls.push(params);
      if (calls.length > 2) throw Error('private');
      return { rows: [{ ok: calls.length === 1 }] };
    },
  };
  for (const invalid of [
    { ORBYTE_ECHO_FAKE_WEBHOOK_SECRET: '' },
    { ORBYTE_ECHO_FAKE_WEBHOOK_SECRET: 'short' },
    { ORBYTE_ECHO_PROVIDER_MODE: 'other' },
    { ORBYTE_ECHO_APP_ENV: 'production' },
    { ORBYTE_ECHO_LIVE_PAYMENTS_ENABLED: 'true' },
  ])
    assert.equal(await fakeWebhook(pool, { ...env, ...invalid })(Buffer.from(raw), sign(raw)), 401);
  const handler = async () => 401;
  handler.webhook = fakeWebhook(pool, env);
  const app = await listen(0, undefined, undefined, handler);
  t.after(() => app.close());
  const url = (await app.getUrl()) + '/api/v1/webhooks/fake';
  const post = async (body, expected, signature = sign(body)) => {
    const res = await globalThis.fetch(url, {
      method: 'POST',
      body,
      headers: { 'content-type': 'application/json', 'x-echo-signature': signature },
    });
    assert.equal(res.status, expected);
    assert.deepEqual(await res.json(), { status: expected === 200 ? 'ok' : 'error' });
  };
  await post(raw, 401, 'bad');
  await post(raw + ' ', 401, sign(raw));
  await post('{}', 400);
  await post(JSON.stringify({ pad: 'x'.repeat(2049) }), 400);
  for (const bad of [
    { invoiceId: 'x' },
    { kind: 1 },
    { kind: 'unknown' },
    { amountPaise: 'x' },
    { amountPaise: -1 },
    { amountPaise: 0.1 },
    { amountPaise: 2147483648 },
  ]) {
    await post(JSON.stringify({ ...payload, ...bad }), 400);
  }
  assert.equal(calls.length, 0);
  await post(raw, 200);
  assert.deepEqual(calls, [Object.values(payload)]);
  await post(raw, 409);
  await post(raw, 503);
});
