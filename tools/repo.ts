import { existsSync, readFileSync, readdirSync } from 'node:fs';
import { dirname, join, resolve, sep } from 'node:path';
import { deepStrictEqual } from 'node:assert';

const omitted = new Set([
  '.git',
  '.local-tools',
  'node_modules',
  '.next',
  '.turbo',
  'dist',
  'coverage',
  'test-results',
  'playwright-report',
]);
function* files(root: string, dir = ''): Generator<string> {
  for (const entry of readdirSync(join(root, dir), { withFileTypes: true })) {
    const name = entry.name;
    if (
      omitted.has(name) ||
      name.endsWith('.log') ||
      name.endsWith('.tsbuildinfo') ||
      (name.startsWith('.env') && name !== '.env.example')
    )
      continue;
    const path = dir ? dir + '/' + name : name;
    if (entry.isDirectory()) yield* files(root, path);
    else if (entry.isFile()) yield path;
  }
}

const exact = /^\d+\.\d+\.\d+$/;
const secret =
  /(?:-----BEGIN (?:RSA |EC |OPENSSH )?PRIVATE KEY-----|\b(?:AKIA[A-Z0-9]{16}|gh[pousr]_[a-zA-Z0-9]{36}|sk-(?:proj-)?[a-zA-Z0-9_-]{32,})\b|(?:api[_-]?key|password|secret|token)["']?\s*[:=]\s*["']?[a-zA-Z0-9_+/-]{16,}(?=["'\s]|$))/im;

function links(root: string, path: string, source: string) {
  for (const [, link] of source.matchAll(/\]\(([^)]+)\)/g)) {
    if (!link || /^(?:https?:|mailto:)/i.test(link)) continue;
    const [file, anchor] = decodeURIComponent(link).split('#');
    const target = resolve(root, dirname(path), file || path.split('/').at(-1)!);
    if (!target.startsWith(resolve(root) + sep) || !existsSync(target))
      throw Error('Invalid Markdown link in ' + path);
    if (anchor) {
      const headings = [...readFileSync(target, 'utf8').matchAll(/^#{1,6}\s+(.+)$/gm)];
      if (
        !headings.some(
          (m) =>
            m[1]!
              .trim()
              .toLowerCase()
              .replace(/[^\p{L}\p{N}_ -]/gu, '')
              .replaceAll(' ', '-') === anchor,
        )
      )
        throw Error('Invalid Markdown link anchor in ' + path);
    }
  }
}

// Parse only pnpm v9 importer records. Frozen install separately checks transitive resolution and integrity.
function lockEntries(source: string) {
  if (!source.startsWith("lockfileVersion: '9.0'")) throw Error('Unsupported lockfile');
  const records: string[] = [];
  const part = source.split('\nimporters:\n')[1]!.split('\npackages:\n')[0]!;
  for (const group of part.split(/^ {2}(?=\S)/m).slice(1)) {
    const importer = group.split(':')[0];
    records.push(String(importer));
    for (const section of group.split(/^ {4}(?=\S)/m).slice(1)) {
      const kind = section.split(':')[0];
      for (const match of section.matchAll(
        /^ {6}'?([^'\n]+?)'?:\n {8}specifier: (\S+)\n {8}version: ([^(\s]+)/gm,
      ))
        records.push([importer, kind, match[1], match[2], match[3]].join(' '));
    }
  }
  return records.sort();
}

export function checkRepo(root: string) {
  const read = (file: string) => readFileSync(join(root, file), 'utf8').replaceAll('\r\n', '\n');
  const pkg = JSON.parse(read('package.json'));
  const node = read('.node-version').trim();
  if (
    !exact.test(node) ||
    pkg.engines.node !== node ||
    !exact.test(pkg.engines.pnpm) ||
    pkg.packageManager !== 'pnpm@' + pkg.engines.pnpm ||
    JSON.parse(read('tsconfig.base.json')).compilerOptions.strict !== true ||
    !/^engineStrict: true$/m.test(read('pnpm-workspace.yaml'))
  )
    throw Error('Invalid toolchain config');
  if (read('README.md') !== read('orbyte-echo-README.md.md')) throw Error('README mirror drift');
  const expected: string[] = [];
  for (const path of files(root)) {
    const source = read(path);
    if (secret.test(source)) throw Error('Possible secret in ' + path);
    if (path.endsWith('.md')) links(root, path, source);
    if (/(?:^|\/)package\.json$/.test(path)) {
      const importer = dirname(path).replaceAll('\\', '/');
      expected.push(importer);
      const manifest = JSON.parse(source);
      for (const kind of ['dependencies', 'devDependencies', 'optionalDependencies']) {
        for (const [name, pin] of Object.entries<string>(manifest[kind] ?? {})) {
          let version = pin;
          if (pin === 'workspace:*') {
            const target = name.slice('@orbyte-echo/'.length);
            const location = existsSync(join(root, 'packages', target, 'package.json'))
              ? 'packages/' + target
              : 'apps/' + target;
            if (JSON.parse(read(location + '/package.json')).name !== name)
              throw Error('Invalid workspace link');
            version =
              'link:' +
              (importer === '.' ? '' : importer.startsWith('packages/') ? '../' : '../../') +
              (importer.startsWith('packages/') ? target : location);
          } else if (!exact.test(pin)) throw Error('Expected an exact pin for ' + name);
          expected.push([importer, kind, name, pin, version].join(' '));
        }
      }
    }
  }
  deepStrictEqual(
    lockEntries(read('pnpm-lock.yaml')),
    expected.sort(),
    'Lockfile importer drift. Run pnpm install.',
  );
}
if (import.meta.main) {
  checkRepo(process.cwd());
  console.log('Repository checks passed.');
}
