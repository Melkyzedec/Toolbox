import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import test from 'node:test';
import { fileURLToPath } from 'node:url';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const CHECK_SCRIPT = path.resolve(__dirname, '../skills/github-open-source-release/scripts/check-test-diff.mjs');

function git(repo, args) {
  const res = spawnSync(
    'git',
    [
      '-C', repo,
      '-c', 'init.templateDir=',
      '-c', 'core.hooksPath=NUL',
      '-c', 'commit.gpgsign=false',
      '-c', 'core.autocrlf=false',
      '-c', 'user.name=CANARY_TEST',
      '-c', 'user.email=1+canary@users.noreply.github.com',
      ...args,
    ],
    { encoding: 'utf8', windowsHide: true }
  );
  assert.equal(res.status, 0, `git ${args.join(' ')} failed: ${res.stderr}`);
}

function runCheck(repo, extra = []) {
  return spawnSync(process.execPath, [CHECK_SCRIPT, repo, ...extra], {
    encoding: 'utf8',
    windowsHide: true,
  }).status;
}

function withTempRepo(fn) {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'ct-check-test-diff-'));
  try {
    git(dir, ['init', '-q', '-b', 'main']);
    fs.mkdirSync(path.join(dir, 'tests'), { recursive: true });
    fs.writeFileSync(
      path.join(dir, 'tests', 'sample.test.mjs'),
      "test('CANARY_TEST_case', () => {\n  assert.equal(actual, 42);\n});\n",
      'utf8'
    );
    fs.writeFileSync(
      path.join(dir, 'tests', 'test_sample.py'),
      "def test_canary():\n    assert actual == 42\n",
      'utf8'
    );
    fs.writeFileSync(
      path.join(dir, 'tests', 'sample.tests.ps1'),
      "It 'CANARY_TEST_case' {\n  $actual | Should -Be 42\n}\n",
      'utf8'
    );
    git(dir, ['add', 'tests']);
    git(dir, ['commit', '-q', '-m', 'CANARY_TEST baseline']);
    fn(dir);
  } finally {
    fs.rmSync(dir, { recursive: true, force: true });
  }
}

test('passes when tests are unchanged or strengthened', () => {
  withTempRepo((repo) => {
    assert.equal(runCheck(repo), 0);
    fs.writeFileSync(
      path.join(repo, 'tests', 'sample.test.mjs'),
      "test('CANARY_TEST_case', () => {\n  assert.equal(\n    actual, 42);\n  assert.ok(actual); // test.skip in comment is ignored\n  const label = 'test.only';\n});\n",
      'utf8'
    );
    assert.equal(runCheck(repo), 0);
  });
});

test('blocks added disable markers across JS, Python, and PowerShell', () => {
  withTempRepo((repo) => {
    const jsPath = path.join(repo, 'tests', 'sample.test.mjs');
    const pyPath = path.join(repo, 'tests', 'test_sample.py');
    const psPath = path.join(repo, 'tests', 'sample.tests.ps1');

    for (const marker of ['test.skip', 'test.only', 'xit', 'xdescribe']) {
      fs.writeFileSync(jsPath, `${marker}('CANARY_TEST_case', () => {\n  assert.equal(actual, 42);\n});\n`, 'utf8');
      assert.equal(runCheck(repo), 1, `expected exit 1 for ${marker}`);
    }
    git(repo, ['checkout', '--', 'tests/sample.test.mjs']);

    for (const decorator of ['@unittest.skip("CANARY_TEST")', '@pytest.mark.skip']) {
      fs.writeFileSync(pyPath, `${decorator}\ndef test_canary():\n    assert actual == 42\n`, 'utf8');
      assert.equal(runCheck(repo), 1, `expected exit 1 for ${decorator}`);
    }
    git(repo, ['checkout', '--', 'tests/test_sample.py']);

    fs.writeFileSync(psPath, "It 'CANARY_TEST_case' -Skip {\n  $actual | Should -Be 42\n}\n", 'utf8');
    assert.equal(runCheck(repo), 1, 'expected exit 1 for Pester -Skip');
  });
});

test('blocks removed or weakened assertions in both staged index and working tree', () => {
  withTempRepo((repo) => {
    const jsPath = path.join(repo, 'tests', 'sample.test.mjs');
    // Stage removal, then restore working tree: staged weakening must still be caught!
    fs.writeFileSync(jsPath, "test('CANARY_TEST_case', () => {\n});\n", 'utf8');
    git(repo, ['add', 'tests/sample.test.mjs']);
    fs.writeFileSync(jsPath, "test('CANARY_TEST_case', () => {\n  assert.equal(actual, 42);\n});\n", 'utf8');
    assert.equal(runCheck(repo), 2, 'staged assertion removal must be blocked');

    // Re-stage clean, then weaken assertion in working tree.
    git(repo, ['add', 'tests/sample.test.mjs']);
    fs.writeFileSync(jsPath, "test('CANARY_TEST_case', () => {\n  assert.equal(actual, actual);\n});\n", 'utf8');
    assert.equal(runCheck(repo), 2, 'weakened assertion must be blocked');
  });
});

// Contre-audit 2bf7c19 (constat 11) : chemins CLI sans test.
test('P13 --base sees a skip already committed on the branch; an invalid base is unavailable', () => {
  withTempRepo((repo) => {
    const jsPath = path.join(repo, 'tests', 'sample.test.mjs');
    fs.writeFileSync(jsPath, "test.skip('CANARY_TEST_case', () => {\n  assert.equal(actual, 42);\n});\n", 'utf8');
    git(repo, ['commit', '-q', '-am', 'CANARY_TEST skip']);
    assert.equal(runCheck(repo), 0, 'without --base, a committed skip is outside the working diff');
    assert.equal(runCheck(repo, ['--base', 'HEAD~1']), 1, '--base HEAD~1 must see the committed skip');
    assert.equal(runCheck(repo, ['--base', 'CANARY_TEST_no_such_ref']), 3, 'unknown base: unavailable');
    assert.equal(runCheck(repo, ['--base', '-x']), 3, 'option-like base: unavailable');
    assert.equal(runCheck(repo, ['--base']), 3, 'missing base: unavailable');
  });
});

test('P13 untracked test files are checked; untracked fixtures may hold no assertion', () => {
  withTempRepo((repo) => {
    const write = (rel, text) => {
      fs.mkdirSync(path.dirname(path.join(repo, rel)), { recursive: true });
      fs.writeFileSync(path.join(repo, rel), text, 'utf8');
    };
    write('tests/fixtures/CANARY_TEST_data.mjs', 'export const value = 1;\n');
    assert.equal(runCheck(repo), 0, 'untracked fixture without assertion is accepted');
    write('tests/new.test.mjs', "test('CANARY_TEST_new', () => {\n  const value = 1;\n});\n");
    assert.equal(runCheck(repo), 2, 'untracked test without assertion is blocked');
    write('tests/new.test.mjs', "test.skip('CANARY_TEST_new', () => {\n  assert.equal(value, 1);\n});\n");
    assert.equal(runCheck(repo), 1, 'untracked skipped test is blocked');
    write('tests/new.test.mjs', "test('CANARY_TEST_new', () => {\n  assert.equal(value, 1);\n});\n");
    assert.equal(runCheck(repo), 0, 'untracked test with an assertion is accepted');
  });
});
