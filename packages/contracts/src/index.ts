// Generated from openapi.json by pnpm generate.
import { probe } from './probe.ts';

export async function checkHealth(signal: AbortSignal) {
  const [live, ready] = await Promise.all([
    probe(signal, '/health/live', 'live'),
    probe(signal, '/health/ready', 'ready'),
  ]);
  return { live, ready };
}
