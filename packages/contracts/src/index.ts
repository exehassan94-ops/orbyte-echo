// Generated from openapi.json by pnpm generate.
import { requestIdentity } from './identity.ts';
import { probe } from './probe.ts';

export async function checkHealth(signal: AbortSignal) {
  const [live, ready] = await Promise.all([
    probe(signal, '/health/live', 'live'),
    probe(signal, '/health/ready', 'ready'),
  ]);
  return { live, ready };
}

export const auth = {
  register(body: { email: string; password: string }, signal: AbortSignal) {
    return requestIdentity('/api/v1/auth/register', body, 'Accepted', signal);
  },
  verify(body: { token: string; password: string }, signal: AbortSignal) {
    return requestIdentity('/api/v1/auth/verify', body, 'Accepted', signal);
  },
  sessions(body: { email: string; password: string; otp?: string }, signal: AbortSignal) {
    return requestIdentity('/api/v1/auth/sessions', body, 'Session', signal);
  },
  rotate(bearer: string, signal: AbortSignal) {
    return requestIdentity('/api/v1/auth/rotate', {}, 'Session', signal, bearer);
  },
  logout(bearer: string, signal: AbortSignal) {
    return requestIdentity('/api/v1/auth/logout', {}, 'Accepted', signal, bearer);
  },
  forgot(body: { email: string }, signal: AbortSignal) {
    return requestIdentity('/api/v1/auth/forgot', body, 'Accepted', signal);
  },
  reset(body: { token: string; password: string }, signal: AbortSignal) {
    return requestIdentity('/api/v1/auth/reset', body, 'Accepted', signal);
  },
};
