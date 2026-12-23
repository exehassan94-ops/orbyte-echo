import { test } from 'node:test';
import { Buffer } from 'node:buffer';
import assert from 'node:assert/strict';
import { hashPassword, matchesPassword, totpStep } from '../dist/credentials.js';

test('salted scrypt records preserve complete input and reject mismatches', async () => {
  const input = '🔏'.repeat(24) + ' end';
  const record = await hashPassword(input);
  assert.match(record, /^scrypt-v1\$[a-f0-9]{32}\$[a-f0-9]{64}$/);
  assert.notEqual(record, await hashPassword(input));
  assert.equal(await matchesPassword(input, record), true);
  for (const candidate of [null, record.slice(1), record + 'a'])
    assert.equal(await matchesPassword(input, candidate), false);
  assert.equal(await matchesPassword(input + '!', record), false);
});

// RFC 6238 Appendix B SHA-1 vectors reduced to six digits.
const seed = Buffer.from('12345678901234567890');
test('validates RFC 6238 codes and reports the counter for atomic replay prevention', () => {
  for (const [seconds, code] of [
    [59, '287082'],
    [1111111109, '081804'],
    [1111111111, '050471'],
    [1234567890, '005924'],
    [2000000000, '279037'],
    [20000000000, '353130'],
  ]) {
    for (const skew of [-30, 0, 30])
      assert.equal(totpStep(seed, code, (seconds + skew) * 1000), Math.floor(seconds / 30));
    assert.equal(totpStep(seed, code, (seconds + 60) * 1000), null);
  }
});
test('rejects malformed factors, short keys, invalid clock and wrong codes', () => {
  for (const code of ['28708', 'x87082', '2870820', '287082\n', '000000'])
    assert.equal(totpStep(seed, code, 59000), null);
  assert.equal(totpStep(seed.subarray(0, 15), '287082', 59000), null);
  for (const now of [-1, NaN]) assert.equal(totpStep(seed, '287082', now), null);
});
