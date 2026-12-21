import { test } from 'node:test';
import assert from 'node:assert/strict';
import { mkdirSync, mkdtempSync, writeFileSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { checkRepo } from '../repo.ts';
import { checkServices } from '../services.ts';

test('the current repository and empty service inventory pass', () => {
  checkRepo(process.cwd());
  checkServices(process.cwd());
});

test('standalone checkout rejects broken links, drift, secrets and unregistered services', (t) => {
  const root = mkdtempSync(join(tmpdir(), 'echo-gate-'));
  t.after(() => rmSync(root, { recursive: true, force: true }));
  function write(path: string, content: string) {
    writeFileSync(join(root, path), content);
  }
  write('.node-version', '24.24.0');
  write('tsconfig.base.json', '{"compilerOptions":{"strict":true}}');
  write('pnpm-workspace.yaml', 'packages:\n  - apps/*\n  - packages/*\nengineStrict: true');
  const pkg = {
    packageManager: 'pnpm@11.25.0',
    engines: { node: '24.24.0', pnpm: '11.25.0' },
    dependencies: { sample: '1.2.3' },
  };
  write('package.json', JSON.stringify(pkg));
  const lock =
    "lockfileVersion: '9.0'\n\nimporters:\n\n  .:\n    dependencies:\n      sample:\n        specifier: 1.2.3\n        version: 1.2.3\n\npackages:\n";
  write('pnpm-lock.yaml', lock);
  write('.env', 'SECRET=ignored');
  const doc = '# Title\n[link](#title)\n[web](https://example.org)';
  write('README.md', doc);
  write('orbyte-echo-README.md.md', doc);
  checkRepo(root);
  for (const link of ['missing.md', '#bad', '../escape', 'README.md#bad']) {
    write('broken.md', '[broken](' + link + ')');
    assert.throws(() => checkRepo(root), /link/i);
  }
  write('broken.md', '[ok](README.md#title)');
  const fake = 'example' + '-long-random-value';
  write('test.ts', 'const api_key = "' + fake + '"');
  assert.throws(
    () => checkRepo(root),
    (e) => e instanceof Error && /secret/i.test(e.message) && !e.message.includes(fake),
  );
  write('test.ts', '');
  write('pnpm-lock.yaml', lock.replace('version: 1.2.3', 'version: 1.2.4'));
  assert.throws(() => checkRepo(root), /lock/i);
  write('pnpm-lock.yaml', lock);
  write('package.json', JSON.stringify({ ...pkg, dependencies: { sample: '^1.2.3' } }));
  assert.throws(() => checkRepo(root), /pin/i);
  write('package.json', JSON.stringify(pkg));
  write('.node-version', '26.0.0');
  assert.throws(() => checkRepo(root), /config/i);
  write('.node-version', '24.24.0');
  write('README.md', 'different');
  assert.throws(() => checkRepo(root), /mirror/i);
  checkServices(root);
  mkdirSync(join(root, 'services'));
  write('services/.gitkeep', '');
  checkServices(root);
  mkdirSync(join(root, 'services', 'speech'));
  assert.throws(() => checkServices(root), /unregistered/i);
});

import { execFileSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';
test('command entry points check the current checkout', () => {
  for (const name of ['repo', 'services']) {
    const output = execFileSync(
      process.execPath,
      [fileURLToPath(new URL('../' + name + '.ts', import.meta.url))],
      { encoding: 'utf8' },
    );
    assert.match(output, /passed|Verified/);
  }
});
