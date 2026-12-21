import { test } from 'node:test';
import assert from 'node:assert/strict';
import { fakeSales } from '../src/index.ts';

test('sample output is deterministic and labeled', async () => {
  for (let i = 0; i < 2; i++)
    assert.equal(await fakeSales.draftFollowUp(), 'Simulated sales follow-up');
});
