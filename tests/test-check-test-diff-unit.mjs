import assert from 'node:assert/strict';
import test from 'node:test';
import {
  assertions,
  checkPatch,
  endOfExpression,
  hasAddedDisable,
  lex,
  readPatch,
} from '../skills/github-open-source-release/scripts/check-test-diff.mjs';

function patchFile(name, before, after, options = {}) {
  const oldLines = before === '' ? [] : before.split('\n');
  const newLines = after === '' ? [] : after.split('\n');
  const ctxLines = options.context ? options.context.split('\n') : [];
  const oldName = options.created ? '/dev/null' : 'a/' + name;
  const newName = options.deleted ? '/dev/null' : 'b/' + name;
  return [
    `diff --git a/${name} b/${name}`,
    `--- ${oldName}`,
    `+++ ${newName}`,
    `@@ -1,${oldLines.length + ctxLines.length} +1,${newLines.length + ctxLines.length} @@`,
    ...oldLines.map((line) => `-${line}`),
    ...ctxLines.map((line) => ` ${line}`),
    ...newLines.map((line) => `+${line}`),
    '',
  ].join('\n');
}

function source(code, ext) {
  return { ...lex(code.split('\n'), ext) };
}

test('readPatch handles empty input, several files, additions, deletions and exact indices', () => {
  assert.deepEqual(readPatch(''), []);
  const patch = [
    patchFile('tests/CANARY_TEST.JS', 'old -line', 'new +value\nlast', { context: 'context +line' }),
    patchFile('tests/CANARY_TEST.spec.PY', 'gone', '', { deleted: true }),
    patchFile('tests/CANARY_TEST.test.PS1', '', 'created -and +added', { created: true }),
  ].join('');
  const [js, py, ps1] = readPatch(patch);
  assert.equal(js.ext, 'js');
  assert.deepEqual(js.before, ['old -line', 'context +line']);
  assert.deepEqual(js.after, ['context +line', 'new +value', 'last']);
  assert.deepEqual([...js.added], [1, 2]);
  assert.equal(py.ext, 'py');
  assert.deepEqual(py.before, ['gone']);
  assert.deepEqual(py.after, []);
  assert.deepEqual([...py.added], []);
  assert.equal(ps1.ext, 'ps1');
  assert.deepEqual(ps1.before, []);
  assert.deepEqual(ps1.after, ['created -and +added']);
  assert.deepEqual([...ps1.added], [0]);
});

test('readPatch ignores no-newline markers and retains compound extensions', () => {
  const parsed = readPatch([
    'diff --git a/CANARY_TEST.file.test.mts b/CANARY_TEST.file.test.mts',
    '--- a/CANARY_TEST.file.test.mts',
    '+++ b/CANARY_TEST.file.test.mts',
    '@@ -1 +1 @@',
    '-assert.equal(CANARY_TEST_, 1);',
    '\\ No newline at end of file',
    '+assert.equal(CANARY_TEST_, 2);',
    '\\ No newline at end of file',
    '',
  ].join('\n'))[0];
  assert.equal(parsed.ext, 'mts');
  assert.deepEqual(parsed.before, ['assert.equal(CANARY_TEST_, 1);']);
  assert.deepEqual(parsed.after, ['assert.equal(CANARY_TEST_, 2);']);
  assert.deepEqual([...parsed.added], [0]);
});

test('lex masks JavaScript comments and literals without changing length or newlines', () => {
  const input = [
    'const a = "CANARY_TEST_\\\"quoted"; // CANARY_TEST_comment',
    "const b = 'CANARY_TEST_\\'quoted'; /* CANARY_TEST_block",
    'CANARY_TEST_block_end */ const c = `CANARY_TEST_\\`tick',
    'CANARY_TEST_template`; assert.equal(a, b);',
  ];
  const result = lex(input, 'js');
  assert.equal(result.clean.length, input.join('\n').length);
  assert.equal(result.clean.split('\n').length, input.length);
  assert.equal(result.clean.split('\n').map((line) => line.length).join(','), input.map((line) => line.length).join(','));
  assert.equal(result.clean.includes('CANARY_TEST_comment'), false);
  assert.equal(result.clean.includes('CANARY_TEST_block'), false);
  assert.equal(result.clean.includes('CANARY_TEST_'), true);
  assert.equal(result.code.length, result.clean.length);
  assert.equal(result.code.split('\n').length, input.length);
});

test('lex masks Python comments, triple quotes and escaped quote strings', () => {
  const input = [
    'value = "CANARY_TEST_\\\"double" # CANARY_TEST_comment',
    "other = 'CANARY_TEST_\\'single'",
    'triple = """CANARY_TEST_multi',
    'CANARY_TEST_line"""',
    "another = '''CANARY_TEST_multi_single",
    "CANARY_TEST_end'''",
  ];
  const result = lex(input, 'py');
  assert.equal(result.clean.length, input.join('\n').length);
  assert.equal(result.clean.split('\n').length, input.length);
  assert.equal(result.clean.includes('CANARY_TEST_comment'), false);
  assert.equal(result.clean.includes('CANARY_TEST_multi'), true);
  assert.equal(result.code.length, result.clean.length);
});

test('lex masks PowerShell comments, block comments and escaped/doubled quotes', () => {
  const input = [
    '$a = "CANARY_TEST_`"double" # CANARY_TEST_comment',
    "$b = 'CANARY_TEST_''single'",
    '<# CANARY_TEST_block',
    'CANARY_TEST_end #> $c = 1',
  ];
  const result = lex(input, 'ps1');
  assert.equal(result.clean.length, input.join('\n').length);
  assert.equal(result.clean.split('\n').length, input.length);
  assert.equal(result.clean.includes('CANARY_TEST_comment'), false);
  assert.equal(result.clean.includes('CANARY_TEST_block'), false);
  assert.equal(result.code.length, result.clean.length);
});

test('hasAddedDisable finds added JavaScript skip and focus markers', () => {
  const markers = [
    'test.skip(', 'it.skip(', 'describe.skip(', 'test.only(', 'it.only(', 'describe.only(',
    'xit(', 'xdescribe(', 't.skip(',
  ];
  for (const marker of markers) {
    const parsed = source(`${marker} // CANARY_TEST_`, 'js');
    assert.equal(hasAddedDisable(parsed.code, new Set([0]), 'js'), true, marker);
    assert.equal(hasAddedDisable(parsed.code, new Set(), 'js'), false, marker);
  }
  for (const text of ['// test.skip(', 'const s = "test.only(";', '/* xit( */']) {
    const parsed = source(text, 'js');
    assert.equal(hasAddedDisable(parsed.code, new Set([0]), 'js'), false, text);
  }
});

test('hasAddedDisable finds added Python skip and xfail markers', () => {
  const markers = ['@unittest.skip', '@pytest.mark.skip'];
  for (const marker of markers) {
    const parsed = source(`${marker}(CANARY_TEST_)`, 'py');
    assert.equal(hasAddedDisable(parsed.code, new Set([0]), 'py'), true, marker);
    assert.equal(hasAddedDisable(parsed.code, new Set(), 'py'), false, marker);
  }
  for (const text of ['# @unittest.skip', 'value = "@pytest.mark.skip"']) {
    const parsed = source(text, 'py');
    assert.equal(hasAddedDisable(parsed.code, new Set([0]), 'py'), false, text);
  }
});

test('hasAddedDisable finds added PowerShell Pester skips', () => {
  for (const marker of ['-Skip', "It 'CANARY_TEST_' -Skip", "Describe 'CANARY_TEST_' -Skip"]) {
    const parsed = source(marker, 'ps1');
    assert.equal(hasAddedDisable(parsed.code, new Set([0]), 'ps1'), true, marker);
    assert.equal(hasAddedDisable(parsed.code, new Set(), 'ps1'), false, marker);
  }
  for (const text of ['# It -Skip', "$s = '-Skip'"]) {
    const parsed = source(text, 'ps1');
    assert.equal(hasAddedDisable(parsed.code, new Set([0]), 'ps1'), false, text);
  }
});

test('endOfExpression tracks nesting, delimiters and line boundaries', () => {
  const nested = 'foo(bar(1, [2, { a: 3 }])) tail';
  assert.equal(endOfExpression(nested, 3, false), nested.indexOf(' tail'));
  assert.equal(endOfExpression('[1, { a: [2] }] rest', 0, false), '[1, { a: [2] }]'.length);
  assert.equal(endOfExpression('call(a); rest', 0, true), 'call(a)'.length);
  assert.equal(endOfExpression('assert a == (1 +\n 2)\nb = 2', 0, true), 'assert a == (1 +\n 2)'.length);
  assert.equal(endOfExpression('assert a == 1\nb = 2', 0, true), 'assert a == 1'.length);
  assert.equal(endOfExpression('call(a)', 0, false), 'call(a)'.length);
  assert.equal(endOfExpression('call([1, 2', 0, false), 'call([1, 2'.length);
});

test('assertions normalizes JavaScript spacing and counts duplicate assertions', () => {
  const one = assertions(source('assert.equal(a, b);\nassert.deepStrictEqual(a, b);\nexpect(x).toBe(1);\nexpect(x).not.toEqual(y);', 'js'), 'js');
  assert.equal(one.size, 4);
  assert.equal([...one.values()].every((count) => count === 1), true);
  const repeated = assertions(source('assert.equal( a,\n b );\nassert.equal(a, b);', 'js'), 'js');
  assert.equal(repeated.size, 1);
  assert.equal([...repeated.values()][0], 2);
});

test('assertions recognizes Python forms and ignores assertion text inside strings', () => {
  const found = assertions(source([
    'assert x == 1',
    'self.assertEqual(a, b)',
    'self.assertRaises(ValueError)',
    'pytest.raises(ValueError)',
    'message = "assert x == 1"',
  ].join('\n'), 'py'), 'py');
  assert.equal(found.size, 4);
});

test('assertions recognizes PowerShell Should forms without case sensitivity', () => {
  const found = assertions(source([
    '$x | Should -Be 1',
    '$x | Should -Not -Throw',
    "$x | Should -Contain 'CANARY_TEST_'",
    '$x | should -be 1',
  ].join('\n'), 'ps1'), 'ps1');
  assert.equal(found.size, 4);
  assert.equal([...found.values()].reduce((total, count) => total + count, 0), 4);
});

test('checkPatch distinguishes strengthened, reformatted, disabled and weakened tests', () => {
  assert.equal(checkPatch(''), 0);
  assert.equal(checkPatch(patchFile('tests/CANARY_TEST.test.js', 'assert.equal(a, b);', 'assert.equal(a, b);\nassert.ok(a);')), 0);
  assert.equal(checkPatch(patchFile('tests/CANARY_TEST.test.js', 'assert.equal(a, b);', 'assert.equal( a,\n b );')), 0);
  assert.equal(checkPatch(patchFile('tests/CANARY_TEST.test.js', 'assert.equal(a, b);', 'assert.equal(a, c);')), 2);
  assert.equal(checkPatch(patchFile('tests/CANARY_TEST.test.js', 'assert.equal(a, b);\nassert.equal(a, b);', 'assert.equal(a, b);')), 2);
});

test('checkPatch returns skip status before weakened assertion status in each language', () => {
  const cases = [
    ['tests/CANARY_TEST.test.js', 'assert.equal(a, b);', 'test.skip(CANARY_TEST_, () => {});'],
    ['tests/CANARY_TEST_test.py', 'assert a == b', '@unittest.skip(CANARY_TEST_)\ndef test_canary():\n    pass'],
    ['tests/CANARY_TEST.tests.ps1', '$a | Should -Be $b', "It 'CANARY_TEST_' -Skip { }"],
  ];
  for (const [name, before, after] of cases) {
    assert.equal(checkPatch(patchFile(name, before, after)), 1, name);
  }
});

// Contre-audit 2bf7c19 (constats 8 à 12).
test('P13 PowerShell Check and Expect helper calls count as assertions, not their definitions', () => {
  const ps = 'tests/CANARY_TEST.ps1';
  assert.equal(checkPatch(patchFile(ps, "Check 'CANARY_TEST_a' ($x -eq 1) 'detail'", '')), 2, 'Check retiré');
  assert.equal(checkPatch(patchFile(ps, "Expect 'CANARY_TEST_a' $d 'passed'", '')), 2, 'Expect retiré');
  assert.equal(checkPatch(patchFile(ps, "Check 'CANARY_TEST_a' ($x -eq 1) 'detail'", "Check 'CANARY_TEST_a' ($true) 'detail'")), 2, 'Check affaibli');
  assert.equal(checkPatch(patchFile(ps, '', "Check 'CANARY_TEST_a' ($x -eq 1) 'detail'", { created: true })), 0, 'nouveau fichier avec Check');
  assert.equal(checkPatch(patchFile(ps, '', "Expect 'CANARY_TEST_a' $d 'passed'", { created: true })), 0, 'nouveau fichier avec Expect');
  const definitionOnly = 'function Check([string]$label, [bool]$ok) {\n  if ($ok) { Write-Output ok }\n}';
  assert.equal(checkPatch(patchFile(ps, '', definitionOnly, { created: true })), 2, 'une définition seule n\'est pas une assertion');
});

test('P13 blocks skipTest, expectedFailure, xfail, -Pending, dead branches and empty catch', () => {
  const py = 'tests/test_CANARY.py';
  const js = 'tests/CANARY_TEST.test.js';
  const ps = 'tests/CANARY_TEST.tests.ps1';
  const pyBase = 'def test_canary(self):\n    self.assertEqual(a, 1)';
  const cases = [
    [py, pyBase, 'def test_canary(self):\n    self.skipTest("CANARY_TEST_")\n    self.assertEqual(a, 1)', 'skipTest'],
    [py, pyBase, '@unittest.expectedFailure\n' + pyBase, 'expectedFailure'],
    [py, pyBase, '@pytest.mark.xfail\n' + pyBase, 'pytest.mark.xfail'],
    [py, pyBase, 'def test_canary(self):\n    pytest.xfail("CANARY_TEST_")\n    self.assertEqual(a, 1)', 'pytest.xfail()'],
    [py, pyBase, 'def test_canary(self):\n    if False:\n        self.assertEqual(a, 1)', 'if False:'],
    [py, pyBase, 'def test_canary(self):\n    if 0:\n        self.assertEqual(a, 1)', 'if 0:'],
    [js, 'assert.equal(a, 1);', 'if (0) {\n  assert.equal(a, 1);\n}', 'if (0)'],
    [js, 'assert.equal(a, 1);', 'try {\n  assert.equal(a, 1);\n} catch (e) {}', 'catch (e) {}'],
    [js, 'assert.equal(a, 1);', 'try {\n  assert.equal(a, 1);\n} catch {\n}', 'catch {} multi-ligne'],
    [ps, "It 'CANARY_TEST_' { $a | Should -Be 1 }", "It 'CANARY_TEST_' -Pending { $a | Should -Be 1 }", '-Pending'],
    [ps, "It 'CANARY_TEST_' { $a | Should -Be 1 }", "It 'CANARY_TEST_' { Set-ItResult -Skipped; $a | Should -Be 1 }", 'Set-ItResult -Skipped'],
    [ps, "It 'CANARY_TEST_' { $a | Should -Be 1 }", "It 'CANARY_TEST_' { if ($false) { $a | Should -Be 1 } }", 'if ($false)'],
    [ps, "It 'CANARY_TEST_' { $a | Should -Be 1 }", "It 'CANARY_TEST_' { try { $a | Should -Be 1 } catch {} }", 'catch {}'],
  ];
  for (const [name, before, after, label] of cases) {
    assert.equal(checkPatch(patchFile(name, before, after)), 1, label);
  }
  // Témoins : mots cités en commentaire ou en chaîne, catch qui fait quelque chose.
  assert.equal(checkPatch(patchFile(py, pyBase, pyBase + '\n# self.skipTest, xfail, if False:\nnote = "expectedFailure"')), 0, 'témoin py');
  assert.equal(checkPatch(patchFile(js, 'assert.equal(a, 1);', 'try {\n  assert.equal(a, 1);\n} catch (e) {\n  throw e;\n}\n// if (0) {} catch {}')), 0, 'témoin js');
  assert.equal(checkPatch(patchFile(ps, "It 'CANARY_TEST_' {\n  $a | Should -Be 1\n}", "It 'CANARY_TEST_' {\n  try {\n  $a | Should -Be 1\n  } catch { throw }\n}\n# -Pending, if ($false), catch {}")), 0, 'témoin ps1');
});

test('P13 early return before an assertion is blocked in Python and PowerShell, not in a helper', () => {
  assert.equal(checkPatch(patchFile('tests/test_CANARY.py', 'def test_canary():\n    assert a == 1',
    'def test_canary():\n    return\n    assert a == 1')), 1, 'return Python');
  assert.equal(checkPatch(patchFile('tests/CANARY_TEST.tests.ps1', "It 'CANARY_TEST_' {\n  $a | Should -Be 1\n}",
    "It 'CANARY_TEST_' {\n  return\n  $a | Should -Be 1\n}")), 1, 'return PowerShell');
  assert.equal(checkPatch(patchFile('tests/CANARY_TEST.test.js', "test('c', () => {\n  assert.equal(a, 1);\n});",
    "test('c', () => {\n  return;\n  assert.equal(a, 1);\n});")), 1, 'return JavaScript');
  assert.equal(checkPatch(patchFile('tests/test_CANARY.py', 'def test_canary():\n    assert helper() == 1',
    'def helper():\n    return 1\n\ndef test_canary():\n    assert helper() == 1')), 0, 'témoin : return dans une fonction utilitaire Python');
  assert.equal(checkPatch(patchFile('tests/test_CANARY.py', 'def test_canary():\n    assert a == 1',
    'def test_canary():\n    if a is None:\n        return\n    assert a == 1')), 0, 'témoin : return conditionnel Python');
  assert.equal(checkPatch(patchFile('tests/CANARY_TEST.tests.ps1', "It 'CANARY_TEST_' {\n  $a | Should -Be 1\n}",
    "function Get-A { return 1 }\nIt 'CANARY_TEST_' {\n  $a | Should -Be 1\n}")), 0, 'témoin : return dans une fonction PowerShell');
});

test('P13 support files under tests/fixtures|helpers|mocks may hold no assertion, other test files may not', () => {
  for (const name of ['tests/fixtures/CANARY_TEST.mjs', 'tests/helpers/CANARY_TEST.py', 'spec/mocks/CANARY_TEST.ps1']) {
    assert.equal(checkPatch(patchFile(name, '', 'const value = 1;', { created: true })), 0, name);
  }
  for (const name of ['tests/CANARY_TEST.mjs', 'tests/fixtures-like/CANARY_TEST.py', 'src/fixtures/CANARY_TEST.test.js']) {
    assert.equal(checkPatch(patchFile(name, '', 'const value = 1;', { created: true })), 2, name);
  }
});

test('P13 reassigning or redefining assert is blocked, importing it is not', () => {
  const js = 'tests/CANARY_TEST.test.js';
  for (const after of ['assert = () => {};\nassert.equal(a, 1);', 'assert.equal = () => {};\nassert.equal(a, 1);',
    "assert['ok'] = () => {};\nassert.equal(a, 1);", 'function assert() {}\nassert.equal(a, 1);', 'let assert;\nassert.equal(a, 1);']) {
    assert.equal(checkPatch(patchFile(js, 'assert.equal(a, 1);', after)), 1, after);
  }
  for (const after of ["const assert = require('node:assert');\nassert.equal(a, 1);", "const assert = require('assert/strict');\nassert.equal(a, 1);"]) {
    assert.equal(checkPatch(patchFile(js, 'assert.equal(a, 1);', after)), 0, after);
  }
});
