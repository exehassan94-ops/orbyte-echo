import { readFileSync, writeFileSync } from 'node:fs';
import { deepStrictEqual } from 'node:assert';
import { argv } from 'node:process';

const spec = JSON.parse(readFileSync('openapi.json', 'utf8'));
const calls = Object.entries(spec.paths)
  .filter(([, op]) => op.get)
  .map(([path, { get }]) => {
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
const methods = Object.entries(spec.paths)
  .filter(([, op]) => op.post)
  .map(([path, { post }]) => {
    const id = post.operationId;
    deepStrictEqual(path, '/api/v1/auth/' + id);
    const schema = post.requestBody.content['application/json'].schema;
    deepStrictEqual(schema.additionalProperties, false);
    deepStrictEqual(Object.keys(post.responses), ['200', '400', '401', '429', '503']);
    const result = post.responses[200].content['application/json'].schema.$ref.split('/').at(-1);
    const fields = Object.entries(schema.properties).map(([field, property]) => {
      deepStrictEqual(property, { $ref: '#/components/schemas/' + field });
      deepStrictEqual(spec.components.schemas[field].type, 'string');
      return field + (schema.required.includes(field) ? '' : '?') + ': string';
    });
    const secured = post.security.length > 0;
    deepStrictEqual(secured, fields.length === 0);
    const input = secured ? 'bearer: string' : 'body: { ' + fields.join('; ') + ' }';
    return (
      '  ' +
      id +
      '(' +
      input +
      ", signal: AbortSignal) {\n    return requestIdentity('" +
      path +
      "', " +
      (secured ? '{}' : 'body') +
      ", '" +
      result +
      "', signal" +
      (secured ? ', bearer' : '') +
      ');\n  },'
    );
  });
deepStrictEqual(methods.length, 7);

const client = `// Generated from openapi.json by pnpm generate.
import { requestIdentity } from './identity.ts';
import { probe } from './probe.ts';

export async function checkHealth(signal: AbortSignal) {
  const [${names}] = await Promise.all([
${requests}
  ]);
  return { ${names} };
}

export const auth = {
${methods.join('\n')}
};
`;
if (argv.includes('--write')) writeFileSync('src/index.ts', client);
else
  deepStrictEqual(
    readFileSync('src/index.ts', 'utf8'),
    client,
    'Client drift. Run pnpm generate in packages/contracts.',
  );
