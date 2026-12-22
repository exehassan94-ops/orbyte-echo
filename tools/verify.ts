import { spawnSync } from 'node:child_process';
import { mkdirSync, writeFileSync } from 'node:fs';
import { stripVTControlCharacters } from 'node:util';
import { validateSuites } from './suites.ts';
import files from './manifest.json' with { type: 'json' };
import pkg from '../package.json' with { type: 'json' };

export const stages = [
  'check:repo',
  'lint',
  'typecheck',
  'test:unit',
  'test:integration',
  'test:contract',
  'test:services',
  'build',
  'test:e2e',
  'test:critical',
];
const workspaces: Record<string, string[]> = {
  'test:unit': ['config', 'database', 'providers', 'web', 'workers'],
  'test:contract': ['contracts', 'api'],
};
function count(log: string) {
  return Array.from(log.matchAll(/(?:^|\s)(?:(?:pass\s+(\d+))|(?:(\d+)\s+passed))\b/gm)).reduce(
    (n, m) => n + Number(m[1] ?? m[2]),
    0,
  );
}
export function checkOutput(name: string, raw: string) {
  if (!name.startsWith('test:') || name === 'test:services') return 0;
  const log = stripVTControlCharacters(raw).replace(/^.*Test Files.*$/gm, '');
  for (const m of log.matchAll(/(\d+) passed \((\d+)\)/g))
    if (m[1] !== m[2]) throw Error('Partial pass');
  if (
    /\b(?:skipped|todo|fail|cancelled)\s+[1-9]|\b[1-9]\d*\s+(?:skipped|todo|failed|flaky|interrupted|did not run)|error, but continuing/i.test(
      log,
    )
  )
    throw Error('Incomplete results for ' + name);
  const total = count(log);
  const required = workspaces[name] ?? [];
  if (
    !total ||
    (name === 'test:unit' &&
      !count(
        log
          .split('\n')
          .filter((l) => !l.includes('@orbyte-echo/'))
          .join('\n'),
      ))
  )
    throw Error('Empty results for ' + name);
  for (const key of required) {
    const lines = log
      .split('\n')
      .filter((l) => l.includes('@orbyte-echo/' + key + ':' + name + ':'));
    if (!count(lines.join('\n'))) throw Error('No results for ' + key);
  }
  return total;
}
export function verify(
  scripts: Record<string, string>,
  run: (stage: string) => string,
  record: (stage: string, passed: number, coverage: string[]) => void = () => {},
) {
  for (const stage of stages) {
    const command = scripts[stage];
    if (!command?.trim()) throw Error('Missing script ' + stage);
    if (/\|\||--continue|--passWithNoTests|--test-only|--if-present/.test(command))
      throw Error('Unsafe command ' + stage);
  }
  for (const stage of stages) {
    const output = run(stage);
    record(
      stage,
      checkOutput(stage, output),
      stripVTControlCharacters(output)
        .split('\n')
        .filter((line) => /all files\s*\|/i.test(line)),
    );
  }
}
export function execute(file: string, args: string[]) {
  const result = spawnSync(process.execPath, [file, ...args], {
    encoding: 'utf8',
    maxBuffer: 16 * 1024 * 1024,
    env: {
      ...process.env,
      NODE_TEST_CONTEXT: undefined,
      ORBYTE_ECHO_VERIFY: '1',
      ORBYTE_ECHO_PROVIDER_MODE: 'fake',
      ORBYTE_ECHO_LIVE_CALLS_ENABLED: 'false',
      ORBYTE_ECHO_LIVE_PAYMENTS_ENABLED: 'false',
    },
  });
  if (!process.env.NODE_TEST_CONTEXT) process.stdout.write(result.stdout ?? '');
  process.stderr.write(result.stderr ?? '');
  if (result.status !== 0) throw result.error ?? Error('Failed ' + args.join(' '));
  return result.stdout + '\n' + result.stderr;
}
if (import.meta.main) {
  const results: Record<string, unknown> = {};
  mkdirSync('coverage', { recursive: true });
  const save = () => writeFileSync('coverage/verification.json', JSON.stringify(results, null, 2));
  save();
  validateSuites('.', files);
  verify(
    pkg.scripts,
    (stage) => execute(process.env.npm_execpath!, ['run', stage]),
    (stage, passed, coverage) => {
      results[stage] = { passed, coverage };
      save();
    },
  );
}
