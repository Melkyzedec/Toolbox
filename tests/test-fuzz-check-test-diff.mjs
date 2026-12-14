import assert from 'node:assert/strict';
import test from 'node:test';
import { checkPatch } from '../skills/github-open-source-release/scripts/check-test-diff.mjs';

function mulberry32(seed) {
  return function next() {
    let value = seed += 0x6D2B79F5;
    value = Math.imul(value ^ value >>> 15, value | 1);
    value ^= value + Math.imul(value ^ value >>> 7, value | 61);
    return ((value ^ value >>> 14) >>> 0) / 4294967296;
  };
}

function patch(ext, before, after) {
  const file = `tests/CANARY_TEST.${ext}`;
  const oldLines = before.split('\n');
  const newLines = after.split('\n');
  return [
    `diff --git a/${file} b/${file}`,
    `--- a/${file}`,
    `+++ b/${file}`,
    `@@ -1,${oldLines.length} +1,${newLines.length} @@`,
    ...oldLines.map((line) => `-${line}`),
    ...newLines.map((line) => `+${line}`),
    '',
  ].join('\n');
}

test('checkPatch survives deterministic hostile patches', () => {
  const random = mulberry32(20261129);
  const fragments = [
    'assert.equal(CANARY_TEST, 1);', '# CANARY_TEST comment', '/* hostile\ncomment */',
    "'unclosed string", '"quoted 😀 value"', '\x01binary\x7f', 'тест\r\n', '@unittest.skip',
    'test.skip(CANARY_TEST)', 'Should -Be', '@@@ malformed',
  ];
  for (let index = 0; index < 240; index++) {
    const ext = ['js', 'py', 'ps1'][Math.floor(random() * 3)];
    const chosen = () => fragments[Math.floor(random() * fragments.length)];
    const content = Array.from({ length: Math.floor(random() * 8) }, chosen).join(random() < 0.5 ? '\n' : '\r\n');
    let candidate = patch(ext, chosen(), content);
    if (random() < 0.25) candidate = candidate.slice(0, Math.floor(random() * candidate.length));
    const result = checkPatch(candidate);
    assert.ok([0, 1, 2].includes(result), `unexpected result ${result}`);
    // Contre-audit 2bf7c19 (constat 12) : verdict déterministe, et une assertion retirée sans rien d'autre est toujours vue.
    assert.equal(checkPatch(candidate), result, 'same patch, same verdict');
  }
  for (const ext of ['js', 'py', 'ps1']) {
    const removed = { js: 'assert.equal(CANARY_TEST, 1);', py: 'assert CANARY_TEST == 1', ps1: '$CANARY_TEST | Should -Be 1' }[ext];
    assert.equal(checkPatch(patch(ext, removed, '')), 2, `${ext}: removed assertion`);
  }
});

test('detects real disable directives and tolerates hostile literals/comments', () => {
  const random = mulberry32(20261129);
  const cases = [
    ['js', "test('CANARY_TEST', () => {});", "test.skip('CANARY_TEST', () => {});", '// test.skip\nconst s = "it.skip";'],
    ['js', "it('CANARY_TEST', () => {});", "it.skip('CANARY_TEST', () => {});", '/* test.skip */\nconst s = \'it.skip\';'],
    ['py', 'def test_canary():\n    assert True', '@unittest.skip("CANARY_TEST")\ndef test_canary():\n    assert True', '# @unittest.skip\ns = "@unittest.skip"'],
    ['ps1', "It 'CANARY_TEST' { $true | Should -Be $true }", "It 'CANARY_TEST' -Skip { $true | Should -Be $true }", "# It 'CANARY_TEST' -Skip\n$s = 'Skip'"],
  ];
  for (let index = 0; index < 120; index++) {
    const [ext, before, disabled, hostile] = cases[Math.floor(random() * cases.length)];
    assert.equal(checkPatch(patch(ext, before, disabled)), 1);
    assert.doesNotThrow(() => checkPatch(patch(ext, before, `${before}\n${hostile}\n${'😀'.repeat(index % 7)}`)));
    // Contre-audit 2bf7c19 (constat 12) : des marqueurs cités en commentaire ou en chaîne ne changent pas le verdict.
    assert.equal(checkPatch(patch(ext, before, `${before}\n${hostile}\n${'😀'.repeat(index % 7)}`)),
      checkPatch(patch(ext, before, before)), `${ext}: hostile literals changed the verdict`);
  }
});

test('distinguishes assertion removal from whitespace-only reformatting', () => {
  const random = mulberry32(20261129);
  const cases = [
    ['js', 'assert.equal(actual, expected);', 'assert.equal( actual , expected );'],
    ['py', 'self.assertEqual(actual, expected)', 'self.assertEqual( actual , expected )'],
    ['ps1', '$actual | Should -Be $expected', '$actual   | Should   -Be   $expected'],
  ];
  for (let index = 0; index < 120; index++) {
    const [ext, original, formatted] = cases[Math.floor(random() * cases.length)];
    assert.equal(checkPatch(patch(ext, original, '')), 2);
    assert.equal(checkPatch(patch(ext, original, `${' '.repeat(index % 5)}${formatted}`)), 0);
  }
});
