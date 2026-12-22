import { reconcile } from '../apps/workers/src/reconcile.ts';
import { spawnSync } from 'node:child_process';
import { execPath } from 'node:process';
import assert from 'node:assert/strict';
import { randomUUID } from 'node:crypto';
import { workspaces } from '../apps/api/dist/workspaces.js';

export async function exerciseWallet(
  db,
  env,
  service,
  owner,
  admin,
  create,
  checkout,
  hook,
  event,
  send,
) {
  const a = await create(owner, 'Ledger'),
    b = await create(admin, 'Second ledger');
  const run = (action, user = owner, space = a) => service.wallet(user.bearer, space.id, action);
  const reserve = (seconds = 60, version = 1) => ({
    kind: 'hold',
    requestId: randomUUID(),
    durationMs: seconds * 1000,
    version,
  });
  const settle = (hold, ms) => ({
    kind: 'settle',
    holdId: hold.requestId,
    requestId: randomUUID(),
    durationMs: ms,
  });
  const release = (hold) => ({ kind: 'release', holdId: hold.requestId, requestId: randomUUID() });
  const balance = () => run({ kind: 'balance' });
  const plan = { plan: 'Basic', interval: 'month', requestId: randomUUID() };
  assert.equal(await run(reserve()), 403);
  await checkout(owner, a, plan);
  await checkout(admin, b, plan);
  assert.equal(await run(reserve(), admin), 403);
  assert.equal(await run(reserve(1, 999)), 409);
  assert.equal(await run(reserve(0)), 409);
  assert.equal(await run(reserve(1.5 / 1000)), 409);
  assert.equal(await service.wallet('bad', a.id, reserve()), 401);
  const gift = async (kind, units, expires = null) =>
    (
      await db.query(
        'INSERT INTO credit_buckets(workspace_id,kind,units,expires_at) VALUES($1,$2,$3,$4) RETURNING id',
        [a.id, kind, units, expires],
      )
    ).rows[0].id;
  const purchased = await gift('purchased', 10);
  const promo = await gift('promotional', 2, new Date(Date.now() + 3600000));
  const expired = await gift('promotional', 20, new Date(Date.now() - 3600000));

  assert.equal(await run({ ...reserve(), requestId: 'bad' }), 409);
  assert.equal(await run(reserve(23 * 60)), 409);

  // Restore an unresolved hold from before the promotion expired.
  const stale = reserve();
  await db.query(
    "INSERT INTO wallet_operations(workspace_id,request_id,actor_id,kind,version,payload,result,created_at) VALUES($1,$2,$3,'hold',1,$4,$5,now()-interval '2 days')",
    [a.id, stale.requestId, owner.id, stale, { units: 1, paise: 100 }],
  );
  await db.query('INSERT INTO ledger_entries VALUES($1,$2,$3,0,1,0,0)', [
    a.id,
    stale.requestId,
    expired,
  ]);
  assert.deepEqual(await balance(), { available: 22, held: 1, consumed: 0 });
  await run(release(stale));
  assert.deepEqual(await balance(), { available: 22, held: 0, consumed: 0 });
  const first = reserve(12 * 60);
  assert.equal((await run(first)).units, 12);
  assert.deepEqual(await balance(), { available: 10, held: 12, consumed: 0 });
  await run(release(first));
  const adjustment = (id, delta) => ({
    kind: 'adjust',
    bucketId: id,
    units: delta,
    requestId: randomUUID(),
    reason: 'fixture correction',
  });
  const included = (
    await db.query("SELECT id FROM credit_buckets WHERE workspace_id=$1 AND kind='included'", [
      a.id,
    ])
  ).rows[0].id;

  assert.deepEqual(
    (
      await db.query(
        'SELECT bucket_id,held FROM ledger_entries WHERE workspace_id=$1 AND request_id=$2 ORDER BY ordinal',
        [a.id, first.requestId],
      )
    ).rows,
    [
      { bucket_id: promo, held: 2 },
      { bucket_id: included, held: 10 },
    ],
  );
  assert.equal(await run(adjustment(expired, 1)), 409);

  assert.equal(await run({ ...adjustment(purchased, 1), reason: '  ' }), 409);
  assert.equal(await run(adjustment(purchased, 0)), 409);
  const correction = adjustment(included, -10);
  assert.equal(await run(adjustment(purchased, -11)), 409);
  assert.equal(await run(adjustment(purchased, 1), admin, b), 409);
  await run(correction);
  await run(correction);
  assert.equal(await run({ ...correction, units: -1 }), 409);
  await run(adjustment(promo, -2));
  assert.deepEqual(await balance(), { available: 10, held: 0, consumed: 0 });
  const hold = reserve(180);

  await db.query(`CREATE FUNCTION public.fail_wallet() RETURNS trigger LANGUAGE plpgsql AS $$ BEGIN RAISE EXCEPTION 'synthetic write failure'; END $$;
 CREATE TRIGGER fail_wallet BEFORE INSERT ON ledger_entries FOR EACH ROW EXECUTE FUNCTION public.fail_wallet()`);
  try {
    await assert.rejects(run(hold), /synthetic write failure/);
  } finally {
    await db.query(
      'DROP TRIGGER fail_wallet ON ledger_entries; DROP FUNCTION public.fail_wallet()',
    );
  }
  assert.equal(
    (await db.query('SELECT FROM wallet_operations WHERE request_id=$1', [hold.requestId]))
      .rowCount,
    0,
  );
  const [one, two] = await Promise.all([run(hold), run(hold)]);
  assert.deepEqual(one, two);
  assert.equal(one.units, 3);
  assert.equal(await run({ ...hold, durationMs: 5000 }), 409);
  assert.deepEqual(await balance(), { available: 7, held: 3, consumed: 0 });
  assert.equal(await run(settle(hold, 180001)), 409);
  assert.equal(await run(release(hold), admin, b), 409);
  assert.equal(await run(adjustment(purchased, -8)), 409);
  await db.query('INSERT INTO rate_versions(version,unit_ms,paise) VALUES(2,60000,250)');
  assert.equal(await run(reserve()), 409);
  const final = settle(hold, 61000);

  // The child exits after COMMIT without returning a receipt or closing the pool.
  const crash = spawnSync(
    execPath,
    [
      '--input-type=module',
      '-e',
      `
import {workspaces} from './apps/api/dist/workspaces.js';
import process from 'node:process';
import {readFileSync} from 'node:fs';
const args=JSON.parse(readFileSync(0,'utf8'));
const answer=await workspaces(process.env).wallet(...args);
process.exit(answer.units===2?71:72);
`,
    ],
    {
      env,
      input: JSON.stringify([owner.bearer, a.id, final]),
      timeout: 30000,
      stdio: ['pipe', 'ignore', 'ignore'],
    },
  );
  assert.equal(crash.status, 71);
  assert.deepEqual(await balance(), { available: 8, held: 0, consumed: 2 });
  const before = { units: 2, released: 1, paise: 200 };
  const restarted = workspaces(env);
  try {
    for (const replay of [final, { ...final, requestId: randomUUID() }])
      assert.deepEqual(await restarted.wallet(owner.bearer, a.id, replay), before);
  } finally {
    await restarted.close();
  }
  assert.equal(await run(release(hold)), 409);
  assert.deepEqual(await balance(), { available: 8, held: 0, consumed: 2 });

  const path = '/' + a.id + '/wallet/entries';
  await send(admin, 'GET', path, undefined, 403);
  const { entries } = await send(owner, 'GET', path);
  const [charge, reservation] = entries;
  assert.deepEqual(
    [
      charge.kind,
      charge.eventId,
      charge.holdId,
      charge.units,
      charge.released,
      charge.ratePaise,
      charge.version,
      charge.balance,
    ],
    ['settle', final.requestId, hold.requestId, 2, 1, 100, 1, 8],
  );
  assert.equal(reservation.balance, 7);
  assert.equal(
    (await send(owner, 'GET', path + '?before=' + charge.cursor)).entries[0].cursor,
    reservation.cursor,
  );
  assert.equal(JSON.stringify(entries).includes('fixture correction'), false);
  await run(adjustment(purchased, 2));
  const attempts = Array.from({ length: 20 }, () => reserve(60, 2));
  const outcomes = await Promise.all(attempts.map((h) => run(h)));
  assert.equal(outcomes.filter((r) => r === 409).length, 10);
  assert.equal(outcomes.filter((r) => r.units === 1).length, 10);
  assert.deepEqual(await balance(), { available: 0, held: 10, consumed: 2 });
  const open = attempts.filter((_, i) => outcomes[i] !== 409);

  assert.equal(await run(adjustment(purchased, 2147483640)), 409);
  const uncertain = { kind: 'uncertain', holdId: open[0].requestId, requestId: randomUUID() };
  assert.deepEqual(await run(uncertain), { pending: true });
  assert.deepEqual(await run(uncertain), { pending: true });
  assert.deepEqual(await balance(), { available: 0, held: 10, consumed: 2 });
  const close = release(open[0]);
  assert.deepEqual(await run(close), await run(close));

  assert.equal(await run(settle(open[0], 1)), 409);
  assert.equal(await run({ ...uncertain, requestId: randomUUID() }), 409);
  await run(settle(open[1], 0));
  const invoice = (await db.query('SELECT invoice_id FROM invoices WHERE workspace_id=$1', [a.id]))
    .rows[0].invoice_id;
  await hook(event(a, invoice, 'refunded', 39900));
  assert.equal(await run(reserve(60, 2)), 403);
  await run(settle(open[2], 1000));
  assert.deepEqual(await balance(), { available: 2, held: 7, consumed: 3 });

  const latest = await send(owner, 'GET', path);
  assert.equal(latest.entries[0].balance, 2);
  assert.equal(latest.hasMore, true);
  const older = await send(owner, 'GET', path + '?before=' + latest.entries.at(-1).cursor);
  const all = [...latest.entries, ...older.entries];
  assert.equal(new Set(all.map((e) => e.cursor)).size, all.length);
  assert.equal(all.filter((e) => e.eventId === first.requestId).length, 1);
  for (const table of ['ledger_entries', 'wallet_operations', 'credit_buckets', 'rate_versions'])
    await assert.rejects(db.query('DELETE FROM ' + table), /immutable/);
  await db.query('BEGIN; SET LOCAL ROLE echo_identity');
  await db.query(
    "SELECT set_config('echo.user_id',$1,true),set_config('echo.workspace_id',$2,true)",
    [admin.id, a.id],
  );
  for (const table of ['ledger_entries', 'wallet_operations', 'credit_buckets', 'wallet_balances'])
    assert.equal((await db.query('SELECT FROM ' + table)).rowCount, 0);
  await db.query('ROLLBACK');
}

export async function exerciseControls(
  db,
  env,
  service,
  owner,
  admin,
  create,
  checkout,
  send,
  hook,
  event,
) {
  const w = await create(owner, 'Costs'),
    path = '/' + w.id + '/wallet';
  const get = (user = owner, status = 200) => send(user, 'GET', path, undefined, status);
  const buy = (requestId, status = 200) =>
    send(owner, 'POST', path + '/top-ups', { requestId }, status);
  const limits = (version, limitPaise, threshold = '9', status = 200) =>
    send(owner, 'PATCH', path + '/limits', { limitPaise, threshold, version }, status);
  const run = (a) => service.wallet(owner.bearer, w.id, a);
  const reserve = () =>
    run({ kind: 'hold', version: 2, durationMs: 60000, requestId: randomUUID() });
  const notifications = async () =>
    (
      await db.query(
        "SELECT FROM workspace_notifications WHERE workspace_id=$1 AND message LIKE 'Low balance%'",
        [w.id],
      )
    ).rowCount;
  await get(admin, 403);
  await buy(randomUUID(), 409);
  await checkout(owner, w, { plan: 'Basic', interval: 'month', requestId: randomUUID() });
  assert.equal((await get()).available, 10);
  await send(admin, 'POST', path + '/top-ups', { requestId: randomUUID() }, 403);
  await send(
    admin,
    'PATCH',
    path + '/limits',
    { version: '', limitPaise: '0', threshold: '2' },
    403,
  );

  const paused = await limits('', '0');
  assert.equal(await reserve(), 409);
  const settings = await limits(paused.version, '250');
  await limits('', '1000', '9', 409);
  const holds = [randomUUID(), randomUUID()];
  const race = await Promise.all(
    holds.map((requestId) => run({ kind: 'hold', requestId, version: 2, durationMs: 60000 })),
  );
  assert.equal(race.filter((v) => v === 409).length, 1);
  const holdId = holds[race.findIndex((v) => v.units === 1)];
  assert.equal((await get()).reservedPaise, 250);
  assert.equal(await notifications(), 1);
  await run({ kind: 'uncertain', requestId: randomUUID(), holdId });
  await reconcile(env);
  await reconcile(env);
  assert.equal((await get()).reviewCount, 1);
  assert.equal((await get()).held, 1);
  await run({ kind: 'settle', holdId, requestId: randomUUID(), durationMs: 1000 });
  await reconcile(env);
  assert.equal((await get()).reviewCount, 0);
  assert.equal((await get()).spentPaise, 250);
  assert.equal(await reserve(), 409);
  assert.equal(await notifications(), 1);
  const requestId = randomUUID();
  await db.query(`CREATE FUNCTION public.stop_pack() RETURNS trigger LANGUAGE plpgsql AS $$ BEGIN RAISE EXCEPTION 'pack failure'; END $$;
 CREATE TRIGGER stop_pack BEFORE INSERT ON credit_buckets FOR EACH ROW EXECUTE FUNCTION public.stop_pack()`);
  try {
    await buy(requestId, 503);
  } finally {
    await db.query('DROP TRIGGER stop_pack ON credit_buckets; DROP FUNCTION public.stop_pack()');
  }
  assert.equal((await get()).invoices.length, 0);
  await Promise.all([buy(requestId), buy(requestId)]);
  const paid = await get();
  assert.equal(paid.available, 19);
  assert.equal(paid.invoices.length, 1);
  assert.equal(paid.invoices[0].requestId, requestId);
  assert.equal(paid.invoices[0].amountPaise, 1000);
  assert.equal(await reserve(), 409);
  const raised = await limits(settings.version, '500', '18');
  assert.equal(raised.limitPaise, 500);
  assert.equal((await reserve()).units, 1);
  assert.equal(await notifications(), 2);
  await assert.rejects(db.query('DELETE FROM pack_invoices'), /immutable/);
  const sub = (await db.query('SELECT invoice_id FROM invoices WHERE workspace_id=$1', [w.id]))
    .rows;
  assert.equal(sub.length, 1);
  await hook(event(w, sub[0].invoice_id, 'refunded', 39900));
  const statement = await send(owner, 'GET', path + '/entries');
  const [refund, , pack] = statement.entries;
  assert.deepEqual([refund.kind, refund.units, refund.balance], ['refunded', 8, 10]);
  assert.deepEqual([pack.kind, pack.ratePaise, pack.eventId], ['purchased', 100, requestId]);
  assert.equal((await get()).available, 10);
  assert.equal((await get()).canBuy, false);

  await buy(requestId);
  await buy(randomUUID(), 409);

  assert.equal(await reserve(), 403);
  await checkout(owner, w, { plan: 'Basic', interval: 'month', requestId: randomUUID() });
  const updated = await limits(raised.version, '1000', '19');
  assert.equal(updated.available, 20);
  assert.equal((await reserve()).units, 1);
  assert.equal(await notifications(), 3);
  for (let i = 0; i < 8; i++) await buy(randomUUID());
  const outcomes = await Promise.all([buy(randomUUID(), 0), buy(randomUUID(), 0)]);
  assert.deepEqual(outcomes.sort(), [200, 409]);
  assert.equal((await get()).invoices.length, 10);
  await buy(requestId);
  assert.equal((await get()).canBuy, false);
  await db.query('BEGIN;SET LOCAL ROLE echo_identity');
  await db.query(
    "SELECT set_config('echo.user_id',$1,true),set_config('echo.workspace_id',$2,true)",
    [admin.id, w.id],
  );
  for (const table of ['pack_invoices', 'wallet_controls', 'wallet_reviews'])
    assert.equal((await db.query('SELECT FROM ' + table)).rowCount, 0);
  await db.query('ROLLBACK');
}
