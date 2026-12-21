import { readFileSync, writeFileSync } from 'node:fs';
import { deepStrictEqual } from 'node:assert';
import { argv } from 'node:process';

const spec = JSON.parse(readFileSync('openapi.json', 'utf8'));
const calls = Object.entries(spec.paths).map(([path, { get }]) => {
  const id = get.operationId;
  const responses = get.responses;
  deepStrictEqual(path, '/health/' + id);
  const codes = id === 'live' ? ['200'] : ['200', '503'];
  deepStrictEqual(Object.keys(responses), codes);
  for (const code of codes) {
    const status = code === '200' ? id : 'unavailable';
    deepStrictEqual(responses[code].content['application/json'].schema, {
      type: 'object',
      additionalProperties: false,
      required: ['status'],
      properties: { status: { type: 'string', const: status } },
    });
  }
  return { id, path };
});
deepStrictEqual(
  calls.map((call) => call.id),
  ['live', 'ready'],
);
const names = calls.map((call) => call.id).join(', ');
const requests = calls.map(({ id, path }) => `    probe(signal, '${path}', '${id}'),`).join('\n');
const client = `// Generated from openapi.json by pnpm generate.
import { probe } from './probe.ts';

export async function checkHealth(signal: AbortSignal) {
  const [${names}] = await Promise.all([
${requests}
  ]);
  return { ${names} };
}
`;
if (argv.includes('--write')) writeFileSync('src/index.ts', client);
else
  deepStrictEqual(
    readFileSync('src/index.ts', 'utf8'),
    client,
    'Client drift. Run pnpm generate in packages/contracts.',
  );
