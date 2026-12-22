import assert from 'node:assert/strict';
import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { test, type TestContext } from 'node:test';
import { validateSuites } from '../suites.ts';

const suite = 'tests/feature.spec.ts';
function fixture(t: TestContext) {
  const root = mkdtempSync(join(tmpdir(), 'echo-suites-'));
  t.after(() => rmSync(root, { recursive: true, force: true }));
  mkdirSync(join(root, 'tests'));
  return root;
}

test('require nonempty, unique and present manifest paths', (t) => {
  const root = fixture(t);
  assert.throws(() => validateSuites(root, []), /empty/i);
  assert.throws(() => validateSuites(root, [suite]), /missing/i);
  assert.throws(() => validateSuites(root, ['../bad.test.js']), /invalid/i);
  assert.throws(() => validateSuites(root, [suite, suite]), /duplicate/i);
});

test('reject placeholders, disabled cases, focused chains and test options', (t) => {
  const root = fixture(t);
  for (const code of [
    '',
    '// test("fake", fn)',
    'const s = "it(abc)";',
    'describe("empty", fn)',
    'test("missing body")',
    'it.only("one", fn)',
    'test.describe.only("section", fn)',
    'test["skip"]("case", fn)',
    'test.fixme()',
    'test.todo("pending")',
    'xit("off", fn)',
    'fdescribe("one", fn)',
    'it.skipIf(true)("off", fn)',
    'test("case", {only: true}, fn)',
    'test("case", {"skip":"later"}, fn)',
    'test("case", ctx => ctx.skip())',
    'test("case", {todo:true}, fn)',
    'import { test as check } from "node:test"; check.only("case", fn)',
  ]) {
    writeFileSync(join(root, suite), code);
    assert.throws(() => validateSuites(root, [suite]), /feature\.spec\.ts/, code);
  }
});

test('inventory detects unregistered files but ignores generated trees and comments', (t) => {
  const root = fixture(t);
  for (const name of ['apps', 'tools', 'packages']) {
    mkdirSync(join(root, name, 'node_modules'), { recursive: true });
    writeFileSync(join(root, name, 'node_modules', 'ignore.test.ts'), '');
  }
  writeFileSync(
    join(root, suite),
    'import {test as check} from "node:test"; check("skip", {skip:false}, () => { obj.value(); });',
  );
  writeFileSync(join(root, 'tests', 'helper.ts'), '');
  const second = 'packages/example.test.tsx';
  writeFileSync(join(root, second), 'it("only",()=> <div/>); // test.skip()');
  assert.throws(() => validateSuites(root, [suite]), /unregistered.*example/i);
  validateSuites(root, [suite, second]);
});
