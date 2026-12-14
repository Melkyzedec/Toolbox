import { spawnSync } from 'node:child_process';
import { closeSync, fstatSync, lstatSync, mkdtempSync, openSync, readFileSync, realpathSync, rmdirSync, unlinkSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';

// Usage: check-test-diff.mjs [repo] [--base <ref>]
// Exit codes: 0 accepted, 1 test disabled, 2 assertion lost or missing, 3 check unavailable.
const options = process.argv.slice(2);
const repo = options.length && options[0] !== '--base' ? options.shift() : process.cwd();
const extensions = ['js', 'mjs', 'cjs', 'jsx', 'ts', 'mts', 'cts', 'tsx', 'py', 'ps1'];
const testNames = ['test', 'test_*', 'test-*', '*_test', '*.test', '*.spec', '*.tests'];
const testPaths = extensions.flatMap((ext) => [
  ...['test', 'tests', '__tests__', 'spec', 'specs'].map((dir) => '**/' + dir + '/**/*.' + ext),
  ...testNames.map((name) => '**/' + name + '.' + ext)
]).map((path) => ':(glob,icase)' + path);
const pathspec = [...testPaths, ...['00-BRUT-CLIENT', '.ssh', '.aws', '.gnupg'].map((dir) =>
  ':(exclude,glob,icase)**/' + dir + '/**')];
// Support files below a test directory may legitimately hold no assertion.
const utilityPath = /(?:^|\/)(?:test|tests|__tests__|spec|specs)\/(?:[^/]+\/)*(?:fixtures|helpers|mocks)\//i;
const maxGitOutput = 32 * 1024 * 1024;
const strictUtf8 = new TextDecoder('utf-8', { fatal: true });

function git(args) {
  const command = [
    '--no-pager', '--no-optional-locks', '--no-replace-objects', '-c', 'core.fsmonitor=false',
    '-c', 'core.untrackedCache=false', '-C', repo, ...args
  ];
  const settings = {
    maxBuffer: maxGitOutput, windowsHide: true, env: { ...process.env, GIT_NO_LAZY_FETCH: '1' }
  };
  const result = spawnSync('git', command, settings);
  if (result.error?.code === 'EPERM' && process.platform === 'win32') {
    // On Windows a sandbox can deny libuv pipe handles while allowing file handles.
    const directory = mkdtempSync(join(tmpdir(), 'check-test-diff-'));
    const path = join(directory, 'git-output');
    let output;
    try {
      output = openSync(path, 'wx+');
      const child = spawnSync('git', command, { ...settings, stdio: ['ignore', output, 'ignore'] });
      if (child.status !== 0 || child.error || fstatSync(output).size > maxGitOutput) throw new Error('git-diff-failed');
      return strictUtf8.decode(readFileSync(path));
    } finally {
      if (output !== undefined) {
        closeSync(output);
        unlinkSync(path);
      }
      rmdirSync(directory);
    }
  }
  if (result.status !== 0 || result.error) throw new Error('git-diff-failed');
  return strictUtf8.decode(result.stdout);
}

function readPatch(patch) {
  if (patch.includes('\0')) throw new Error('binary-test-diff');
  const files = [];
  let file;
  let hunk = false;
  for (const line of patch.split(/\r?\n/)) {
    if (line.startsWith('diff --git ')) {
      // Renames are disabled, so both halves name the same file: a/<path> b/<path>, possibly quoted.
      // An empty new file has no ---/+++ lines: this header is the only place that always names it.
      const names = line.slice('diff --git '.length);
      const path = names.slice(0, (names.length - 1) / 2).replace(/^"|"$/g, '').slice(2);
      const ext = /\.([a-z0-9]+)$/i.exec(path)?.[1].toLowerCase() ?? '';
      file = { path, ext, before: [], after: [], added: new Set(), created: false, deleted: false, edited: false };
      files.push(file);
      hunk = false;
    } else if (line.startsWith('@@ ')) {
      hunk = true;
      file.edited = true;
    } else if (hunk && line.startsWith('+')) {
      file.added.add(file.after.length);
      file.after.push(line.slice(1));
    } else if (hunk && line.startsWith('-')) {
      file.before.push(line.slice(1));
    } else if (hunk && line.startsWith(' ')) {
      file.before.push(line.slice(1));
      file.after.push(line.slice(1));
    } else if (file && !hunk && line.startsWith('new file mode ')) {
      file.created = true;
    } else if (file && !hunk && line.startsWith('deleted file mode ')) {
      file.deleted = true;
    }
  }
  return files;
}

// In expression-start contexts a slash starts a regex literal. Consume it before its quotes.
const jsLexemes = /(?<comment>\/\/[^\n]*|\/\*[\s\S]*?\*\/)|(?<string>"(?:\\[\s\S]|[^"\\])*"|'(?:\\[\s\S]|[^'\\])*'|\x60(?:\\[\s\S]|[^\x60\\])*\x60)|(?<regex>(?<=^\s*|(?:=>|[=(:,;!?{\[&|])\s*|\b(?:return|throw|yield|case)\s+)\/(?![/*])(?:\\[^\r\n]|\[(?:\\[^\r\n]|[^\]\\\r\n])*\]|[^/[\\\r\n])+\/[a-z]*)/gm;
const pythonLexemes = /(?<comment>#[^\n]*)|(?<string>"""[\s\S]*?"""|'''[\s\S]*?'''|"(?:\\[\s\S]|[^"\\])*"|'(?:\\[\s\S]|[^'\\])*')/g;
const powershellLexemes = /(?<comment><#[\s\S]*?#>|#[^\n]*)|(?<string>"(?:\x60[\s\S]|[^"\x60])*"|'(?:''|[^'])*')/g;

function lex(lines, ext) {
  const source = lines.join('\n');
  const pattern = ext === 'py' ? pythonLexemes : ext === 'ps1' ? powershellLexemes : jsLexemes;
  const clean = source.replace(pattern, (part, comment) => comment ? part.replace(/[^\n]/g, ' ') : part);
  const code = clean.replace(pattern, (part) => part.replace(/[^\n]/g, '_'));
  return { code, clean, pattern };
}

function touchesAdded(source, index, length, added) {
  const start = source.slice(0, index).split('\n').length - 1;
  const end = start + source.slice(index, index + length).split('\n').length - 1;
  for (let line = start; line <= end; line++) {
    if (added.has(line)) return true;
  }
  return false;
}

const jsAssertionCall = /\b(?:await\s+)?(?:assert\w*(?:\s*\.\s*\w+)*|expect(?:\s*\.\s*\w+)*)\s*\(/g;
// Disable markers: skip/only/focus, expected failures, dead branches (if false/0) and empty catch blocks.
const languageMarkers = {
  js: /\.\s*(?:skip|skipIf|only)\b|\b(?:xit|xtest|xdescribe)\s*\(|\bskip\s*:\s*true\b|\bif\s*\(\s*(?:false|0)\s*\)|\bcatch\s*(?:\(\s*[\w$]*\s*\)\s*)?\{\s*\}|\b(?:function|class)\s+assert\b|\b(?:const|let|var)\s+assert\s*(?=[,;])/gi,
  py: /\.\s*(?:skip|skipif|only|xfail)\b|\bskipTest\b|\bexpectedFailure\b|\bxfail\b|^[ \t]*(?:el)?if\s+(?:False|0)\s*:/gim,
  ps1: /\.\s*(?:skip|only)\b|(?:^|[ \t])-(?:Skip|Pending)\b|\bSet-ItResult\s+-(?:Skipped|Pending|Inconclusive)\b|\bif\s*\(\s*(?:\$false|0)\s*\)|\bcatch\s*(?:\[[^\]\n]*\]\s*)?\{\s*\}/gim
};

const jsStopOrAssert = /[{}]|\b(?:assert\w*(?:\s*\.\s*\w+)*|expect(?:\s*\.\s*\w+)*)\s*\(/g;

// An added return followed, in the same block, by an assertion makes that assertion unreachable.
function hasEarlyReturn(code, added, stopOrAssert = jsStopOrAssert, returnWord = /(?<![.$\w])return\b/g) {
  stopOrAssert = new RegExp(stopOrAssert.source, stopOrAssert.flags);
  for (const match of code.matchAll(returnWord)) {
    if (!touchesAdded(code, match.index, match[0].length, added)) continue;
    const start = match.index + match[0].length;
    const expressionEnd = endOfExpression(code, start, true);
    let depth = 0;
    stopOrAssert.lastIndex = expressionEnd;
    let next;
    while ((next = stopOrAssert.exec(code)) !== null) {
      if (next[0] === '}') {
        if (depth === 0) break;
        depth--;
      } else if (next[0] === '{') {
        depth++;
      } else {
        return true;
      }
    }
  }
  return false;
}

// Python blocks are indentation: the block of an added return runs until the first line indented less.
function hasEarlyReturnPython(code, added) {
  const lines = code.split('\n');
  for (let i = 0; i < lines.length; i++) {
    const match = added.has(i) && /^([ \t]*)return\b/.exec(lines[i]);
    if (!match) continue;
    for (let j = i + 1; j < lines.length; j++) {
      if (!lines[j].trim()) continue;
      if (/^[ \t]*/.exec(lines[j])[0].length < match[1].length) break;
      if (/^[ \t]*assert\b|\b(?:assert\w*|raises|warns)\s*\(/.test(lines[j])) return true;
    }
  }
  return false;
}

function hasAddedDisable(source, added, ext) {
  // Also accepts the bare code string of earlier versions (then the code serves as its own clean text).
  const { code, clean } = typeof source === 'string' ? { code: source, clean: source } : source;
  const language = ext === 'py' || ext === 'ps1' ? ext : 'js';
  const markers = languageMarkers[language];
  for (const match of code.matchAll(markers)) {
    if (touchesAdded(code, match.index, match[0].length, added)) return true;
  }
  if (language === 'py') return hasEarlyReturnPython(code, added);
  if (language === 'ps1') {
    return hasEarlyReturn(code, added, new RegExp('[{}]|' + powershellAssertions.source, 'gim'), /(?<![.$\w-])return\b/gi);
  }
  const assignments = /(?<![.$\w])(?<declaration>(?:const|let|var)\s+)?assert(?<member>(?:\s*\.\s*\w+|\s*\[[^\]\n]+\])*)\s*=(?!=|>)/g;
  for (const match of code.matchAll(assignments)) {
    if (!touchesAdded(code, match.index, match[0].length, added)) continue;
    const value = clean.slice(match.index + match[0].length);
    if (match.groups.declaration && !match.groups.member &&
        /^\s*require\s*\(\s*(['"])(?:node:)?assert(?:\/strict)?\1\s*\)(?=\s*(?:[;,\r\n]|$))/.test(value)) continue;
    return true;
  }
  for (const match of clean.matchAll(/(?<option>["']skip["']\s*:\s*true\b)|(?<member>\[\s*["'](?:skip|skipIf|only)["']\s*\])/g)) {
    if (match.groups.option && !/true\b/.test(code.slice(match.index, match.index + match[0].length))) continue;
    if (match.groups.member && (code[match.index] !== '[' || !/[\w$.)\]]\s*$/.test(code.slice(0, match.index)))) continue;
    if (touchesAdded(clean, match.index, match[0].length, added)) return true;
  }
  return hasEarlyReturn(code, added);
}

function endOfExpression(code, start, untilLineEnd) {
  let depth = 0;
  for (let i = start; i < code.length; i++) {
    const char = code[i];
    if ('([{'.includes(char)) depth++;
    if (')]}'.includes(char)) {
      if (depth === 0) return i;
      depth--;
      if (depth === 0 && !untilLineEnd) return i + 1;
    }
    if (depth === 0 && (char === ';' || (char === '\n' && untilLineEnd && !/[\\\x60]/.test(code[i - 1] ?? '')))) return i;
  }
  return code.length;
}

// Pester "Should -X", Assert-*/Confirm-* calls (not their function definitions), throw statements and the
// Check/Expect helpers of plain PowerShell test scripts, called with a label: Check 'label' (...), Expect "...".
// The lookahead accepts "_" because the code view masks string contents with underscores.
const powershellAssertions = /^(?:[^\n]*?\|\s*)?[ \t]*Should\s+-[A-Za-z]+|(?<!\bfunction\s+(?:\w+:)?)(?<![\w$.-])(?:Assert|Confirm)-\w[\w-]*|(?<!\bfunction\s+)(?<![\w$.:-])(?:Check|Expect)(?=[ \t]+[_"'$(])|(?<![\w$.:-])throw(?![\w-])/gim;

function assertions({ code, clean, pattern }, ext) {
  const starts = ext === 'ps1' ? powershellAssertions
    : ext === 'py' ? /^[ \t]*assert\b|\b(?:assert\w*|raises|warns)\s*\(/gm
      : jsAssertionCall;
  const spacing = new RegExp(pattern.source + '|\\s+', 'g');
  const counts = new Map();
  for (const match of code.matchAll(starts)) {
    const untilLineEnd = ext === 'ps1' || !match[0].endsWith('(');
    const start = ext === 'ps1' ? match.index + match[0].length : match.index;
    let end = endOfExpression(code, untilLineEnd ? start : match.index + match[0].length - 1, untilLineEnd);
    // Include chained Jest/Chai matchers and their arguments in the signature.
    while (!untilLineEnd) {
      const member = /^\s*\.\s*\w+(\s*\()?/u.exec(code.slice(end));
      if (!member) break;
      end += member[0].length;
      if (member[1]) end = endOfExpression(code, end - 1, false);
    }
    const signature = clean.slice(match.index, end).replace(spacing, (_part, _comment, quoted, regex) =>
      quoted ?? (ext !== 'py' && ext !== 'ps1' ? regex : undefined) ?? '');
    counts.set(signature, (counts.get(signature) ?? 0) + 1);
  }
  return counts;
}

function checkFiles(files) {
  for (const { path, ext, before, after, added, created, deleted, edited } of files) {
    const newSource = lex(after, ext);
    if (hasAddedDisable(newSource, added, ext)) return 1;
    const remaining = assertions(newSource, ext);
    for (const [signature, count] of assertions(lex(before, ext), ext)) {
      if ((remaining.get(signature) ?? 0) < count) return 2;
    }
    // A new or edited test file must hold at least one recognized assertion.
    if ((created || edited) && !deleted && remaining.size === 0 && !utilityPath.test(path)) return 2;
  }
  return 0;
}

function* untrackedTests() {
  for (const path of git(['ls-files', '--others', '--exclude-standard', '-z', '--', ...pathspec]).split('\0')) {
    if (!path) continue;
    const file = join(repo, path);
    const info = lstatSync(file);
    if (!info.isFile() || info.size > maxGitOutput) throw new Error('unreadable-untracked-test');
    const source = strictUtf8.decode(readFileSync(file));
    if (source.includes('\0')) throw new Error('binary-test-diff');
    const after = source.split(/\r?\n/);
    const ext = path.slice(path.lastIndexOf('.') + 1).toLowerCase();
    yield { path, ext, after, before: [], added: new Set(after.keys()), created: true };
  }
}

function checkPatch(patch) {
  return checkFiles(readPatch(patch));
}

// The merge base keeps changes made on the base branch after the fork out of the comparison.
function mergeBase(ref) {
  const commit = git(['rev-parse', '--verify', '--quiet', ref + '^{commit}']).trim();
  return git(['merge-base', commit, 'HEAD']).trim();
}

// Run as a command only when launched directly; importing the module (tests) runs nothing.
// Both sides go through the native realpath so a short 8.3 or differently cased path still runs the check.
function launchedDirectly() {
  if (!process.argv[1]) return false;
  try {
    return realpathSync.native(process.argv[1]) === realpathSync.native(fileURLToPath(import.meta.url));
  } catch {
    return true;
  }
}

if (launchedDirectly()) try {
  if (git(['rev-parse', '--show-prefix']).trim()) throw new Error('invalid-git-root');
  const references = ['HEAD'];
  if (options.length) {
    const [flag, ref, ...extra] = options;
    if (flag !== '--base' || !ref || ref.startsWith('-') || extra.length) throw new Error('invalid-arguments');
    // Resolved before any comparison: an unusable base always reports "unavailable".
    references.push(mergeBase(ref));
  }
  // Compare each reference both ways so an unstaged restoration cannot hide a staged weakening.
  // HEAD covers pending changes, the optional base covers weakenings that are already committed.
  // Full patch context keeps multiline assertions intact and permits formatting-only changes.
  const diff = ['diff', '--no-ext-diff', '--no-textconv', '--no-color', '--no-renames', '--text',
    '--src-prefix=a/', '--dst-prefix=b/', '--unified=2147483647'];
  let verdict = 0;
  for (const reference of references) {
    verdict ||= checkFiles(readPatch(git([...diff, '--cached', reference, '--', ...pathspec])))
      || checkFiles(readPatch(git([...diff, reference, '--', ...pathspec])));
  }
  process.exitCode = verdict || checkFiles(untrackedTests());
} catch {
  process.exitCode = 3;
}

export { readPatch, lex, hasAddedDisable, endOfExpression, assertions, checkFiles, checkPatch };
