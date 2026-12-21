import { randomBytes, randomUUID } from 'node:crypto';
import { spawnSync } from 'node:child_process';
import { readFileSync } from 'node:fs';
import { createRequire } from 'node:module';
import process from 'node:process';
import { parseEnv } from 'node:util';

const playwright = createRequire(import.meta.url).resolve('@playwright/test/cli');
const secret = () => randomBytes(24).toString('hex');

export function runBrowserStack(spawn = spawnSync, parent = process.env) {
  const env = {
    ...parent,
    ...parseEnv(readFileSync('.env.example', 'utf8')),
    ORBYTE_ECHO_APP_ENV: 'test',
    ORBYTE_ECHO_BROWSER_STACK: 'compose',
    ORBYTE_ECHO_DB_PASSWORD: secret(),
    ORBYTE_ECHO_SESSION_SECRET: secret(),
    ORBYTE_ECHO_IDENTITY_PASSWORD: secret(),
    ORBYTE_ECHO_WORKER_PASSWORD: secret(),
    ORBYTE_ECHO_REDIS_PASSWORD: secret(),
    ORBYTE_ECHO_STORAGE_SECRET: secret(),
  };
  const project = 'echo-browser-' + randomUUID();
  function run(file, args, capture = false) {
    const result = spawn(file, args, {
      env,
      encoding: 'utf8',
      stdio: capture ? ['ignore', 'pipe', 'inherit'] : 'inherit',
      timeout: 420000,
    });
    if (result.error) throw result.error;
    return result;
  }
  const context = run(
    'docker',
    ['context', 'inspect', '--format', '{{.Endpoints.docker.Host}}'],
    true,
  );
  if (context.status !== 0) return context.status ?? 1;
  const local = /^(unix:\/\/\/|npipe:\/\/)/;
  if (!local.test(context.stdout.trim()) || (parent.DOCKER_HOST && !local.test(parent.DOCKER_HOST)))
    throw new Error('Only local Docker contexts are allowed');
  const compose = (...args) =>
    run('docker', ['compose', '-f', 'compose.yaml', '-p', project, ...args]).status ?? 1;
  const node = (...args) => run(process.execPath, args).status ?? 1;
  const config = compose('config', '--quiet');
  if (config) return config;
  let status;
  let cleanup;
  try {
    status =
      compose('up', '-d', '--wait', '--wait-timeout', '120') ||
      node('packages/database/src/cli.ts', 'migrate') ||
      node('packages/database/src/cli.ts', 'seed') ||
      node(playwright, 'test');
  } finally {
    cleanup = compose('down', '--volumes');
  }
  return status || cleanup;
}

if (import.meta.main)
  process.exitCode =
    process.env.ORBYTE_ECHO_VERIFY === '1'
      ? runBrowserStack()
      : (spawnSync(process.execPath, [playwright, 'test'], { stdio: 'inherit' }).status ?? 1);
