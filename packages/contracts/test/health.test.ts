import { test } from 'node:test';
import assert from 'node:assert/strict';
import { checkHealth } from '../src/index.ts';

test('same-origin independent probes validate status and JSON', async (t) => {
  const signal = new AbortController().signal;
  const calls: string[] = [];
  let ready = () => Response.json({ status: 'ready' });
  t.mock.method(globalThis, 'fetch', async (url: string, init: RequestInit) => {
    calls.push(url);
    assert.equal(init.cache, 'no-store');
    assert.equal(init.signal, signal);
    return url === '/health/live' ? Response.json({ status: 'live' }) : ready();
  });
  assert.deepEqual(await checkHealth(signal), { live: true, ready: true });
  assert.deepEqual(calls, ['/health/live', '/health/ready']);
  for (const failure of [
    () => Response.json({ status: 'unavailable' }, { status: 503 }),
    () => Response.json({ status: 'ready' }, { status: 503 }),
    () => Response.json({ status: 'ready', details: true }),
    () => Response.json(null),
    () => Response.json('ready'),
    () => Response.json({ status: 'live' }),
    () => new Response('invalid'),
    () => {
      throw new Error('offline');
    },
  ]) {
    ready = failure;
    assert.deepEqual(await checkHealth(signal), { live: true, ready: false });
  }
});

import { spawnSync } from 'node:child_process';
import { mkdtempSync, mkdirSync, copyFileSync, appendFileSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { resolve, join } from 'node:path';
test('generated client is reproducible and rejects drift', (t) => {
  const cwd = mkdtempSync(join(tmpdir(), 'echo-contract-'));
  t.after(() => rmSync(cwd, { recursive: true, force: true }));
  mkdirSync(join(cwd, 'src'));
  copyFileSync('openapi.json', join(cwd, 'openapi.json'));
  const run = (...args: string[]) =>
    spawnSync(process.execPath, [resolve('generate.mjs'), ...args], { cwd, encoding: 'utf8' });
  assert.equal(run('--write').status, 0);
  assert.equal(run().status, 0);
  appendFileSync(join(cwd, 'src/index.ts'), '// intentional drift');
  const failure = run();
  assert.equal(failure.status, 1);
  assert.match(failure.stderr, /Client drift/);
});
