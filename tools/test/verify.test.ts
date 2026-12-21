import { test } from 'node:test';
import assert from 'node:assert/strict';
import { verify, stages, checkOutput } from '../verify.ts';
test('stops on a failed gate and rejects absent scripts', () => {
  const calls: string[] = [];
  const scripts = Object.fromEntries(stages.map((name) => [name, 'run']));
  assert.throws(() => verify({}, () => ''), /Missing/);
  assert.throws(
    () =>
      verify(scripts, (name) => {
        calls.push(name);
        throw Error('failed');
      }),
    /failed/,
  );
  assert.deepEqual(calls, ['check:repo']);
});
test('rejects skipped, failed or empty runs', () => {
  for (const log of [
    '',
    'ℹ pass 0',
    'ℹ pass 1\nℹ skipped 1',
    'ℹ pass 2\nℹ fail 1',
    '1 passed (1s) 1 flaky',
    '1 passed (2)',
  ])
    assert.throws(() => checkOutput('test:critical', log));
  assert.equal(checkOutput('test:critical', 'ℹ pass 2'), 2);
  assert.equal(checkOutput('test:e2e', ' 9 passed (1m)'), 9);
});

import { execute } from '../verify.ts';
test('propagates a real failing Node test', () => {
  assert.throws(
    () =>
      execute('-e', [
        "require('node:test').test('negative control',()=>{throw Error('expected')})",
      ]),
    /Failed/,
  );
  assert.match(execute('-e', ["console.log('ok')"]), /ok/);
});
test('requires every workspace and records in order', () => {
  const scripts = Object.fromEntries(stages.map((name) => [name, 'run']));
  const seen: string[] = [];
  assert.throws(() => verify({ ...scripts, build: 'bad || true' }, () => ''), /Unsafe/);
  assert.throws(() => checkOutput('test:unit', 'ℹ pass 1'), /No results/);
  const log = (stage: string) =>
    ['config', 'database', 'providers', 'web', 'workers', 'contracts', 'api']
      .map((k) => '@orbyte-echo/' + k + ':' + stage + ': ℹ pass 1')
      .join('\n');
  assert.throws(() => checkOutput('test:unit', log('test:unit')), /Empty/);
  verify(
    scripts,
    (stage) => 'ℹ pass 1\n' + log(stage),
    (stage) => seen.push(stage),
  );
  assert.deepEqual(seen, stages);
});

test('M00 hosted negative control', () => {
  assert.fail('Intentional CI rejection demonstration');
});
