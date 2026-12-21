import { test } from 'node:test';
import assert from 'node:assert/strict';
import process from 'node:process';
import { runBrowserStack } from './browser-stack.mjs';

function fixture(failure = '', code = 7) {
  const calls = [];
  const spawn = (file, args, { env }) => {
    const op = file === 'docker' ? (args[0] === 'context' ? 'context' : args[5]) : args[1];
    calls.push({ op, args, env, file });
    return { status: op === failure ? code : 0, stdout: 'unix:///var/run/docker.sock' };
  };
  return { spawn, calls };
}
test('uses fresh isolated Compose credentials and real Playwright entry point', () => {
  const { spawn, calls } = fixture();
  assert.equal(runBrowserStack(spawn, {}), 0);
  assert.deepEqual(
    calls.map((c) => c.op),
    ['context', 'config', 'up', 'migrate', 'seed', 'test', 'down'],
  );
  const up = calls[2];
  assert.match(up.args[4], /^echo-browser-[a-f0-9-]{36}$/);
  assert.deepEqual(calls.at(-1).args.slice(4), [up.args[4], 'down', '--volumes']);
  assert.equal(calls[5].env.ORBYTE_ECHO_BROWSER_STACK, 'compose');
  assert.equal(calls[5].env.ORBYTE_ECHO_DB_PASSWORD, up.env.ORBYTE_ECHO_DB_PASSWORD);
  assert.match(up.env.ORBYTE_ECHO_DB_PASSWORD, /^[a-f0-9]{48}$/);
  assert.match(calls[5].args[0], /cli\.js$/);
  assert.equal(calls[5].file, process.execPath);
});
test('failures propagate and only the owned project gets cleaned', () => {
  for (const failure of ['context', 'config', 'up', 'migrate', 'seed', 'test', 'down']) {
    const interrupted = fixture(failure, null);
    assert.equal(runBrowserStack(interrupted.spawn, {}), 1);
    const { spawn, calls } = fixture(failure);
    assert.equal(runBrowserStack(spawn, {}), 7);
    assert.equal(calls.at(-1).op, ['context', 'config'].includes(failure) ? failure : 'down');
  }
});
test('refuses remote daemons and missing commands', () => {
  const { spawn } = fixture();
  assert.throws(() => runBrowserStack(spawn, { DOCKER_HOST: 'tcp://example.org' }), /local/);
  assert.throws(() => runBrowserStack(() => ({ error: new Error('missing') }), {}), /missing/);
});
