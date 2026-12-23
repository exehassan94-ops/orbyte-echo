import type { Server as HttpServer } from 'node:http';
import { Server } from 'socket.io';

const origins = new Set(['http://localhost:3000', 'http://127.0.0.1:3000']);
const uuid = /^[a-f0-9]{8}-(?:[a-f0-9]{4}-){3}[a-f0-9]{12}$/i;
const recheckMs = 5000;

export function attachLive(
  server: HttpServer,
  authorize: (bearer: string, id: string) => Promise<boolean>,
) {
  let closed = false;
  let attempts = 0;
  let until = Date.now() + 60000;
  const io = new Server(server, {
    serveClient: false,
    transports: ['websocket'],
    connectTimeout: 10000,
    maxHttpBufferSize: 4096,
    allowRequest(req, callback) {
      if (Date.now() >= until) {
        attempts = 0;
        until = Date.now() + 60000;
      }
      const origin = req.headers.origin;
      callback(null, !closed && ++attempts <= 120 && (origin === undefined || origins.has(origin)));
    },
  });
  async function allowed(token: string, id: string) {
    try {
      return await authorize(token, id);
    } catch {
      return false;
    }
  }
  io.use(async (socket, next) => {
    const auth = socket.handshake.auth;
    const bearer: unknown = auth?.bearer;
    const workspaceId: unknown = auth?.workspaceId;
    if (
      typeof bearer !== 'string' ||
      !/^[\w-]{43}$/.test(bearer) ||
      typeof workspaceId !== 'string' ||
      !uuid.test(workspaceId) ||
      Object.keys(auth).length !== 2 ||
      !(await allowed(bearer, workspaceId.toLowerCase())) ||
      closed
    ) {
      return next(new Error('Unauthorized'));
    }
    next();
  });

  // Only server code creates subscriptions. Never use client-provided room names.
  type Subscription = { workspaceId: string; check: (emit: boolean) => Promise<void> };
  const subscriptions = new Set<Subscription>();
  io.on('connection', (socket) => {
    const { bearer, workspaceId: raw } = socket.handshake.auth;
    const workspaceId = raw.toLowerCase();
    const subscription: Subscription = {
      workspaceId,
      async check(emit) {
        const permitted = await allowed(bearer, workspaceId);
        if (!permitted) socket.disconnect(true);
        else if (emit && socket.connected) socket.emit('members.changed', { workspaceId });
      },
    };
    subscriptions.add(subscription);
    socket.once('disconnect', () => subscriptions.delete(subscription));
  });

  let polling = false;
  const timer = setInterval(async () => {
    if (polling) return;
    polling = true;
    try {
      await Promise.all(Array.from(subscriptions, (s) => s.check(false)));
    } finally {
      polling = false;
    }
  }, recheckMs);
  timer.unref();
  return {
    async publish(id: string) {
      await Promise.all(
        [...subscriptions]
          .filter((s) => s.workspaceId === id.toLowerCase())
          .map((s) => s.check(true)),
      );
    },
    async close() {
      if (closed) return;
      closed = true;
      clearInterval(timer);
      io.disconnectSockets(true);
      // Socket.IO's close() would also close the shared Nest HTTP listener.
      io.engine.close();
    },
  };
}
