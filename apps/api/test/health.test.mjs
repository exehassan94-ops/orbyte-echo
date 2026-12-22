import assert from 'node:assert/strict';
import { test } from 'node:test';
import { listen, apiPort } from '../dist/main.js';

async function probe(app, route, code, status) {
  const response = await globalThis.fetch((await app.getUrl()) + '/health/' + route);
  assert.equal(response.status, code);
  assert.equal(response.headers.get('cache-control'), 'no-store');
  assert.match(response.headers.get('content-type'), /^application\/json/);
  assert.deepEqual(await response.json(), { status });
}

test('initialized API serves independent live and ready probes', async (t) => {
  const app = await listen(0);
  t.after(() => app.close());
  await probe(app, 'live', 200, 'live');
  await probe(app, 'ready', 200, 'ready');
});

test('dependency failure, exception and recovery never alter liveness', async (t) => {
  let state = 'down';
  let calls = 0;
  const app = await listen(0, async () => {
    calls++;
    if (state === 'error') throw new Error('private dependency details');
    return state === 'ok';
  });
  t.after(() => app.close());
  await probe(app, 'ready', 503, 'unavailable');
  state = 'error';
  await probe(app, 'ready', 503, 'unavailable');
  await probe(app, 'live', 200, 'live');
  assert.equal(calls, 2);
  state = 'ok';
  await probe(app, 'ready', 200, 'ready');
});

test('a stalled check times out while liveness remains healthy', async (t) => {
  const app = await listen(0, () => new Promise(() => {}));
  t.after(() => app.close());
  const pending = probe(app, 'ready', 503, 'unavailable');
  await probe(app, 'live', 200, 'live');
  await pending;
});

test('synchronous dependency errors are sanitized', async (t) => {
  const app = await listen(0, () => {
    throw new Error('private dependency details');
  });
  t.after(() => app.close());
  await probe(app, 'ready', 503, 'unavailable');
});

test('only explicit local HTTP origins are accepted', () => {
  assert.equal(apiPort(), 4000);
  assert.equal(apiPort('http://localhost:4100'), 4100);
  for (const origin of [
    'https://localhost:4000',
    'http://remote:4000',
    'http://localhost:4000/api',
    'http://localhost:99999',
    'http://localhost:0',
    '',
  ]) {
    assert.throws(() => apiPort(origin), /ORBYTE_ECHO_API_ORIGIN/);
  }
});
