import assert from 'node:assert/strict';
import { once } from 'node:events';
import { createServer } from 'node:http';
import { randomUUID, randomBytes } from 'node:crypto';
import { test } from 'node:test';
import { attachLive } from '../dist/live.js';
import { io } from 'socket.io-client';

const a = randomUUID(),
  b = randomUUID(),
  bearer = randomBytes(32).toString('base64url');
async function setup(t, authorize) {
  const server = createServer((_, res) => res.end('ready'));
  const live = attachLive(server, authorize);
  server.listen(0, '127.0.0.1');
  await once(server, 'listening');
  const url = 'http://127.0.0.1:' + server.address().port;
  const clients = [];
  t.after(async () => {
    for (const client of clients) client.disconnect();
    await live.close();
    server.close();
  });
  function connect(auth, origin) {
    const client = io(url, {
      forceNew: true,
      reconnection: false,
      transports: ['websocket'],
      auth,
      extraHeaders: origin ? { Origin: origin } : {},
    });
    clients.push(client);
    return client;
  }
  return { live, connect, url };
}

test(
  'handshake rejects foreign origins, invalid subscriptions and unavailable membership',
  { timeout: 30000 },
  async (t) => {
    let calls = 0;
    const { connect } = await setup(t, async () => {
      calls++;
      if (calls === 1) return false;
      throw Error('private');
    });
    for (const auth of [
      {},
      { workspaceId: b, bearer: [] },
      { workspaceId: '*', bearer },
      { workspaceId: a, bearer, room: b },
    ]) {
      const [error] = await once(connect(auth), 'connect_error');
      assert.equal(error.message, 'Unauthorized');
    }
    const auth = { workspaceId: a, bearer };
    await once(connect(auth, 'https://other.invalid'), 'connect_error');
    assert.equal(calls, 0);
    for (let i = 0; i < 2; i++) {
      const [error] = await once(connect(auth), 'connect_error');
      assert.equal(error.message, 'Unauthorized');
    }
    assert.equal(calls, 2);
  },
);

test(
  'no client routing, delivery requires current membership and shutdown preserves HTTP',
  { timeout: 30000 },
  async (t) => {
    let revoked = false;
    const { connect, live, url } = await setup(
      t,
      async (token, id) => token === bearer && (id === a || !revoked),
    );
    const left = connect({ workspaceId: a, bearer }, 'http://127.0.0.1:3000');
    const right = connect({ workspaceId: b, bearer });
    const seen = [];
    right.on('members.changed', (data) => seen.push(data));
    await Promise.all([once(left, 'connect'), once(right, 'connect')]);
    right.emit('join', a);
    const received = once(left, 'members.changed');
    await live.publish(a);
    assert.deepEqual(await received, [{ workspaceId: a }]);
    revoked = true;
    const removed = once(right, 'disconnect');
    await live.publish(b);
    await removed;
    assert.deepEqual(seen, []);
    const ended = once(left, 'disconnect');
    await live.close();
    await ended;
    assert.equal(await (await globalThis.fetch(url)).text(), 'ready');
    await once(connect({ workspaceId: a, bearer }), 'connect_error');
  },
);

test(
  'idle subscriptions close when authorization becomes unavailable',
  { timeout: 20000 },
  async (t) => {
    let down = false;
    const { connect } = await setup(t, async () => {
      if (down) throw Error('offline');
      return true;
    });
    const client = connect({ workspaceId: a, bearer }, 'http://localhost:3000');
    await once(client, 'connect');
    down = true;
    await once(client, 'disconnect');
  },
);
