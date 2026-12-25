import { readFileSync, writeFileSync } from 'node:fs';
import { deepStrictEqual } from 'node:assert';
import { argv } from 'node:process';

const spec = JSON.parse(readFileSync('openapi.json', 'utf8'));
const calls = Object.entries(spec.paths)
  .filter(([path]) => path.startsWith('/health/'))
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
  .filter(([path]) => path.startsWith('/api/v1/auth/'))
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

const roles = spec.components.schemas.Role.enum;
deepStrictEqual(roles, ['owner', 'administrator', 'manager', 'sales', 'analyst', 'billing']);
deepStrictEqual(spec.components.schemas.AssignedRole.enum, roles.slice(1));
const workspaceMethods = [];
for (const [path, operations] of Object.entries(spec.paths)) {
  if (!path.startsWith('/api/v1/workspaces')) continue;
  for (const [method, op] of Object.entries(operations)) {
    deepStrictEqual(op.security, [{ bearer: [] }]);
    deepStrictEqual(Object.keys(op.responses), ['200', '400', '401', '403', '409', '429', '503']);
    const params = ['bearer: string'];
    let route = JSON.stringify(path);
    for (const parameter of op.parameters) {
      const { name } = parameter;
      if (parameter.in === 'query') {
        if (name === 'before') {
          deepStrictEqual(parameter, {
            in: 'query',
            name: 'before',
            required: false,
            schema: { $ref: '#/components/schemas/Uuid' },
          });
          params.push('before: string | null');
          route += ' + (before === null ? "" : "?before=" + uuid(before))';
          continue;
        }
        deepStrictEqual(parameter, {
          in: 'query',
          name: 'role',
          required: true,
          schema: { $ref: '#/components/schemas/Role' },
        });
        route += ' + roleQuery(role)';
        params.push('role: (typeof roles)[number]');
        continue;
      }
      deepStrictEqual(parameter.in, 'path');
      deepStrictEqual(route.includes('{' + name + '}'), true);
      route = route.replace('{' + name + '}', '" + uuid(' + name + ') + "');
      params.push(name + ': string');
    }
    if (op.requestBody) {
      const input = op.requestBody.content['application/json'].schema;
      deepStrictEqual(input.additionalProperties, false);
      deepStrictEqual(input.required, Object.keys(input.properties));
      params.push(
        'body: { ' +
          Object.entries(input.properties)
            .map(
              ([name, value]) =>
                name +
                ': ' +
                (value.$ref.endsWith('/AssistantProfile')
                  ? 'AssistantProfile'
                  : value.$ref.endsWith('/AssignedRole')
                    ? 'AssignedRole'
                    : [
                          'ReviewAction',
                          'ContactChannel',
                          'ContactPurpose',
                          'ContactScope',
                          'ConsentSource',
                          'Stage',
                          'ImportMode',
                          'NotificationAction',
                          'MonthlyPlan',
                          'MonthlyInterval',
                          'PlanFeature',
                          'PlanTool',
                          'PlanTool',
                        ].includes(value.$ref.split('/').at(-1))
                      ? spec.components.schemas[value.$ref.split('/').at(-1)].enum
                          .map((v) => JSON.stringify(v))
                          .join(' | ')
                      : 'string'),
            )
            .join('; ') +
          ' }',
      );
    }
    params.push('signal: AbortSignal');
    const result = op.responses[200].content['application/json'].schema.$ref.split('/').at(-1);
    workspaceMethods.push(
      '  ' +
        op.operationId +
        '(' +
        params.join(', ') +
        ') {\n    return requestWorkspace("' +
        method.toUpperCase() +
        '", ' +
        route.replace(/ \+ ""$/, '') +
        ', bearer, signal, "' +
        result +
        '"' +
        (op.requestBody ? ', body' : '') +
        ');\n  },',
    );
  }
}
deepStrictEqual(workspaceMethods.length, 44);

const client = `// Generated from openapi.json by pnpm generate.
import type { AssistantProfile } from './assistant.ts';
export type { AssistantProfile, AssistantVersion } from './assistant.ts';
export { validProfile } from './assistant.ts';
import { requestIdentity } from './identity.ts';
import { requestWorkspace, roleQuery, uuid, type AssignedRole } from './workspaces.ts';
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

export const roles = ${JSON.stringify(roles)} as const;
export const workspaces = {
${workspaceMethods.join('\n')}
};
`;
if (argv.includes('--write')) writeFileSync('src/index.ts', client);
else
  deepStrictEqual(
    readFileSync('src/index.ts', 'utf8'),
    client,
    'Client drift. Run pnpm generate in packages/contracts.',
  );
