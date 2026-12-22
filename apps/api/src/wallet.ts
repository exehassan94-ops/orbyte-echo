import { withinLimit } from './costs.js';
import type { PoolClient } from 'pg';
type Key = { requestId: string };
export type WalletAction =
  | { kind: 'balance' }
  | (Key &
      (
        | { kind: 'hold'; version: number; durationMs: number }
        | { kind: 'settle'; holdId: string; durationMs: number }
        | { kind: 'uncertain'; holdId: string }
        | { kind: 'release'; holdId: string }
        | { kind: 'adjust'; bucketId: string; units: number; reason: string }
      ));
const max = 2147483647;
const positive = (n: number) => Number.isInteger(n) && n > 0 && n <= max;
const uuid = (v: string) =>
  typeof v === 'string' && /^[a-f0-9]{8}-(?:[a-f0-9]{4}-){3}[a-f0-9]{12}$/.test(v);
export function price(ms: number, unitMs: number, rate: number) {
  if (!positive(unitMs) || !positive(rate) || (ms !== 0 && !positive(ms)))
    throw RangeError('Invalid metering input');
  const units = Math.ceil(ms / unitMs);
  if (units * rate > max) throw RangeError('Cost exceeds supported range');
  return { units, paise: units * rate };
}
type Fund = { id: string; available: number };
export function allocate(funds: Fund[], amount: number) {
  const parts = [];
  for (const item of funds) {
    if (!amount) break;
    const units = Math.min(amount, item.available);
    parts.push({ id: item.id, units });
    amount -= units;
  }
  return amount ? null : parts;
}
type Entry = { id: string; held: number; consumed: number; adjustment: number };

// Internal API only. The caller holds the workspace transaction lock and has checked owner credentials.
export async function wallet(db: PoolClient, w: string, actor: string, a: WalletAction) {
  if (a.kind === 'balance') {
    const totals = (
      await db.query<{ available: string; held: string; consumed: string }>(
        'SELECT coalesce(sum(available),0) AS available,coalesce(sum(held),0) AS held,coalesce(sum(consumed),0) AS consumed FROM wallet_balances WHERE workspace_id=$1',
        [w],
      )
    ).rows[0]!;
    const values = {
      available: Number(totals.available),
      held: Number(totals.held),
      consumed: Number(totals.consumed),
    };
    if (!Object.values(values).every(Number.isSafeInteger)) throw RangeError('Unsafe balance');
    return values;
  }
  const key = a.requestId;
  if (!uuid(key)) return 409;
  const prior = (
    await db.query(
      'SELECT result,payload=$3::jsonb AS same FROM wallet_operations WHERE workspace_id=$1 AND request_id=$2',
      [w, key, a],
    )
  ).rows[0];
  if (prior) return prior.same ? prior.result : 409;
  async function record(
    kind: string,
    result: object,
    entries: Entry[],
    version?: number,
    hold?: string,
  ) {
    await db.query(
      'INSERT INTO wallet_operations(workspace_id,request_id,actor_id,kind,payload,result,version,hold_id) VALUES($1,$2,$3,$4,$5,$6,$7,$8)',
      [w, key, actor, kind, a, result, version, hold],
    );
    for (const [index, e] of entries.entries())
      await db.query(
        'INSERT INTO ledger_entries(workspace_id,request_id,bucket_id,ordinal,held,consumed,adjustment) VALUES($1,$2,$3,$4,$5,$6,$7)',
        [w, key, e.id, index, e.held, e.consumed, e.adjustment],
      );
    if (entries.length) await db.query('SELECT public.owner_wallet_alert()');
    return result;
  }
  if (a.kind === 'adjust') {
    if (
      !uuid(a.bucketId) ||
      typeof a.units !== 'number' ||
      !positive(Math.abs(a.units)) ||
      typeof a.reason !== 'string' ||
      !a.reason.trim() ||
      a.reason.length > 160
    )
      return 409;
    const bucket = (
      await db.query(
        'SELECT available::int,held::int FROM wallet_balances WHERE workspace_id=$1 AND id=$2 AND eligible',
        [w, a.bucketId],
      )
    ).rows[0];
    if (!bucket || bucket.available + a.units < 0 || bucket.available + bucket.held + a.units > max)
      return 409;
    return record(a.kind, { units: a.units }, [
      { id: a.bucketId, adjustment: a.units, held: 0, consumed: 0 },
    ]);
  }
  if (a.kind === 'hold') {
    if (!positive(a.durationMs) || !positive(a.version)) return 409;
    if (!(await db.query('SELECT FROM current_terms WHERE workspace_id=$1', [w])).rowCount)
      return 403;
    const rate = (await db.query('SELECT * FROM rate_versions ORDER BY version DESC LIMIT 1'))
      .rows[0];
    if (rate?.version !== a.version) return 409;
    const cost = price(a.durationMs, rate.unit_ms, rate.paise);
    if (!(await withinLimit(db, w, cost.paise))) return 409;
    const funds = await db.query<Fund>(
      `SELECT id,available::int FROM wallet_balances WHERE workspace_id=$1 AND available>0
 ORDER BY expires_at NULLS LAST,created_at,id`,
      [w],
    );
    const parts = allocate(funds.rows, cost.units);
    if (!parts) return 409;
    return record(
      a.kind,
      cost,
      parts.map((p) => ({ id: p.id, held: p.units, consumed: 0, adjustment: 0 })),
      rate.version,
    );
  }
  if ((a.kind !== 'uncertain' && a.kind !== 'release' && a.kind !== 'settle') || !uuid(a.holdId))
    return 409;
  const terminal = (
    await db.query(
      `SELECT result,(payload-'requestId')=($3::jsonb-'requestId') AS same
 FROM wallet_operations WHERE workspace_id=$1 AND hold_id=$2`,
      [w, a.holdId, a],
    )
  ).rows[0];
  if (terminal) return terminal.same ? record('replay', terminal.result, []) : 409;
  const hold = (
    await db.query(
      `SELECT version,unit_ms,paise,payload FROM wallet_operations JOIN rate_versions USING(version)
 WHERE workspace_id=$1 AND request_id=$2 AND kind='hold'`,
      [w, a.holdId],
    )
  ).rows[0];
  if (a.kind === 'uncertain') return hold ? record(a.kind, { pending: true }, []) : 409;
  const ms = a.kind === 'release' ? 0 : a.durationMs;
  if (!hold || (ms !== 0 && !positive(ms)) || ms > hold.payload.durationMs) return 409;
  const cost = price(ms, hold.unit_ms, hold.paise);
  const parts = await db.query<{ id: string; held: number }>(
    'SELECT bucket_id AS id,held FROM ledger_entries WHERE workspace_id=$1 AND request_id=$2 ORDER BY ordinal',
    [w, a.holdId],
  );
  let left = cost.units,
    released = 0;
  const entries = parts.rows.map(({ id, held }) => {
    const consumed = Math.min(held, left);
    left -= consumed;
    released += held - consumed;
    return { id, held: -held, consumed, adjustment: 0 };
  });
  if (left) throw Error('Incomplete hold');
  return record(a.kind, { ...cost, released }, entries, hold.version, a.holdId);
}
