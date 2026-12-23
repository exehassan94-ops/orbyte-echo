import { test } from 'node:test';
import assert from 'node:assert/strict';
import { discover } from '../src/index.ts';
test('licensed fixtures debit raw observations before merging independent provenance', () => {
  const all = discover('All', 'All', 6);
  assert.equal(all.used, 6);
  assert.equal(all.results.length, 5);
  assert.equal(all.results[0].sources.length, 2);
  assert.equal(all.results[0].sources[0].source, 'Directory');
  assert.equal(all.results[0].sources[1].source, 'Registry');
  assert.equal(discover('All', 'All', 1).used, 1);
  assert.equal(discover('Pune', 'Retail', 6).used, 0);
  assert.equal(discover('Delhi', 'Retail', 6).used, 2);
  for (const n of [0, -1, 1.2, NaN, 7]) assert.throws(() => discover('All', 'All', n));
});
