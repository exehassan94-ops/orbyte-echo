import { test } from 'node:test';
import assert from 'node:assert/strict';
import { fakeSales } from '../src/index.ts';

test('sample output is deterministic and labeled', async () => {
  for (let i = 0; i < 2; i++)
    assert.equal(await fakeSales.draftFollowUp(), 'Simulated sales follow-up');
});

test('sandbox requires test keys, checks exact payment link identity and never follows redirects', async () => {
  const { razorpay } = await import('../src/index.ts');
  const key = (await import('node:crypto')).randomBytes(24).toString('hex');
  const env = {
    ORBYTE_ECHO_RAZORPAY_SANDBOX: 'true',
    ORBYTE_ECHO_RAZORPAY_KEY_ID: 'rzp_test_' + key,
    ORBYTE_ECHO_RAZORPAY_KEY_SECRET: key,
    ORBYTE_ECHO_APP_ENV: 'development',
    ORBYTE_ECHO_LIVE_PAYMENTS_ENABLED: 'false',
    ORBYTE_ECHO_WEB_ORIGIN: 'http://localhost:3000',
  };
  assert.equal(razorpay({}), undefined);
  for (const patch of [
    { ORBYTE_ECHO_RAZORPAY_KEY_ID: 'invalid' },
    { ORBYTE_ECHO_RAZORPAY_KEY_SECRET: '' },
    { ORBYTE_ECHO_WEB_ORIGIN: 'https://untrusted.invalid' },
    { ORBYTE_ECHO_APP_ENV: 'test' },
    { ORBYTE_ECHO_LIVE_PAYMENTS_ENABLED: 'true' },
    { CI: 'true' },
  ])
    assert.throws(() => razorpay({ ...env, ...patch }), /configuration/);
  const reference = '12345678-1234-4321-8111-123456789012';
  const link = {
    id: 'plink_Test123',
    reference_id: reference,
    amount: 39900,
    currency: 'INR',
    amount_paid: 0,
    status: 'created',
    short_url: 'https://rzp.io/i/Synthetic',
  };
  let response = link;
  const calls = [];
  const provider = razorpay(env, async (url, init) => {
    calls.push([url, init]);
    return globalThis.Response.json(response, { status: response ? 200 : 502 });
  });
  const order = { reference, amount: 39900 };
  assert.deepEqual(await provider.create(order), {
    status: 'pending',
    url: link.short_url,
    linkId: link.id,
  });
  const [url, init] = calls[0];
  assert.equal(url, 'https://api.razorpay.com/v1/payment_links');
  assert.equal(init.redirect, 'error');
  assert.equal(init.method, 'POST');
  assert.deepEqual(JSON.parse(init.body), {
    amount: 39900,
    currency: 'INR',
    accept_partial: false,
    reference_id: reference,
    notify: { sms: false, email: false },
    reminder_enable: false,
    callback_url: 'http://localhost:3000/checkout/return',
    callback_method: 'get',
  });

  const declined = razorpay(env, async () => globalThis.Response.json({}, { status: 400 }));
  assert.deepEqual(await declined.create(order), { status: 'failed' });
  const verify = () => provider.lookup(order);
  response = { payment_links: [] };
  assert.deepEqual(await verify(), { status: 'pending' });
  assert.equal(calls.at(-1)[0], url + '?reference_id=' + reference);
  response = { payment_links: [link] };
  assert.equal((await verify()).url, link.short_url);
  const paid = { ...link, status: 'paid', amount_paid: 39900 };
  response = { payment_links: [paid] };
  assert.deepEqual(await verify(), { status: 'verified', linkId: link.id });
  for (const status of ['cancelled', 'expired']) {
    response = { payment_links: [{ ...link, status }] };
    assert.deepEqual(await verify(), { status: 'failed', linkId: link.id });
  }
  for (const patch of [
    { id: 'x' },
    { reference_id: 'other' },
    { currency: 'USD' },
    { amount: 1 },
    { amount_paid: 1 },
    { status: 'other' },
  ]) {
    response = { payment_links: [{ ...paid, ...patch }] };
    await assert.rejects(verify);
  }
  for (response of [
    null,
    {},
    { payment_links: [link, link] },
    { payment_links: [{ ...link, short_url: 'https://rzp.io.evil.invalid/i/x' }] },
  ])
    await assert.rejects(verify);
});
