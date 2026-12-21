import { existsSync, readFileSync, readdirSync } from 'node:fs';
import { join } from 'node:path';
import ts from 'typescript';

const roots = ['apps', 'packages', 'tests', 'tools'];
const excluded = new Set([
  'node_modules',
  'dist',
  'build',
  'generated',
  '__generated__',
  'coverage',
  'test-results',
  'playwright-report',
]);
const pattern = /\.(test|spec)\.[cm]?[jt]sx?$/i;

function inspect(file: string, code: string) {
  const tree = ts.createSourceFile(file, code, ts.ScriptTarget.Latest);
  const cases = new Set(['test', 'it']);
  let declared = false;

  function visit(node: ts.Node) {
    if (ts.isImportSpecifier(node) && node.propertyName && cases.has(node.propertyName.text)) {
      cases.add(node.name.text);
    }
    if (ts.isCallExpression(node)) {
      const target = node.expression
        .getText(tree)
        .replace(/\s/g, '')
        .replace(/\[['"]([\w$]+)['"]\]/g, '.$1');
      const parts = target.split('.');
      const name = parts[0]!;
      const isCase = cases.has(name);
      const disabled =
        /^(?:x|f)(?:it|test|describe|suite)$/.test(name) ||
        (parts.some((part) => /^(?:only|skip|todo|fixme|skipIf|runIf|fails|fail)$/.test(part)) &&
          (isCase ||
            ['describe', 'suite'].includes(name) ||
            (parts.length === 2 && ['skip', 'todo', 'fixme', 'only'].includes(parts[1]!))));
      const options = node.arguments[1];
      if (
        disabled ||
        (isCase &&
          options &&
          ts.isObjectLiteralExpression(options) &&
          options.properties.some(
            (p) =>
              ts.isPropertyAssignment(p) &&
              ['skip', 'todo', 'only'].includes(p.name.getText(tree).replace(/['"]/g, '')) &&
              p.initializer.kind !== ts.SyntaxKind.FalseKeyword,
          ))
      ) {
        throw new Error(
          file +
            ': focused or disabled test at line ' +
            (tree.getLineAndCharacterOfPosition(node.getStart(tree)).line + 1),
        );
      }
      if (
        isCase &&
        !parts.includes('describe') &&
        node.arguments.length >= 2 &&
        (!options || !ts.isObjectLiteralExpression(options) || node.arguments.length >= 3)
      )
        declared = true;
    }
    ts.forEachChild(node, visit);
  }
  visit(tree);
  if (!declared) throw new Error(file + ': no test declarations');
}

/** Check the complete source inventory before any runner executes. */
export function validateSuites(root: string, files: string[]): void {
  if (!files.length) throw new Error('Empty suite manifest');
  const required = new Set(files);
  if (required.size !== files.length) throw new Error('Duplicate suite path');
  for (const file of files) {
    const parts = file.split('/');
    if (!roots.includes(parts[0]!) || parts.includes('..') || !pattern.test(file))
      throw new Error('Invalid suite path: ' + file);
  }
  function walk(dir: string) {
    for (const item of readdirSync(join(root, dir), { withFileTypes: true })) {
      const path = dir + '/' + item.name;
      if (item.isDirectory()) {
        if (!item.name.startsWith('.') && !excluded.has(item.name)) walk(path);
      } else if (item.isFile() && pattern.test(item.name)) {
        if (!required.delete(path)) throw new Error('Unregistered suite: ' + path);
        inspect(path, readFileSync(join(root, path), 'utf8'));
      }
    }
  }
  for (const dir of roots) if (existsSync(join(root, dir))) walk(dir);
  if (required.size) throw new Error('Missing required suites: ' + [...required].join(', '));
}
