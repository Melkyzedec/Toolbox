import { spawnSync } from 'node:child_process';
import path from 'node:path';
import { pathToFileURL } from 'node:url';

const repo = process.argv[2] ?? process.cwd();
const extensions = ['js', 'mjs', 'cjs', 'jsx', 'ts', 'mts', 'cts', 'tsx', 'py', 'ps1'];
const testNames = ['test', 'test_*', 'test-*', '*_test', '*.test', '*.spec', '*.tests'];
const testPaths = extensions.flatMap((ext) => [
  ...['test', 'tests', '__tests__', 'spec', 'specs'].map((dir) => '**/' + dir + '/**/*.' + ext),
  ...testNames.map((name) => '**/' + name + '.' + ext)
]).map((path) => ':(glob,icase)' + path);

function git(args) {
  const result = spawnSync('git', [
    '--no-pager', '--no-optional-locks', '-c', 'core.fsmonitor=false',
    '-c', 'core.untrackedCache=false', '-C', repo, ...args
  ], { encoding: 'utf8', maxBuffer: 32 * 1024 * 1024, windowsHide: true });
  if (result.status !== 0 || result.error) throw new Error('git-diff-failed');
  return result.stdout;
}

function readPatch(patch) {
  if (patch.includes('\0')) throw new Error('binary-test-diff');
  const files = [];
  let file;
  let hunk = false;
  for (const line of patch.split(/\r?\n/)) {
    if (line.startsWith('diff --git ')) {
      file = { before: [], after: [], added: new Set(), ext: '' };
      files.push(file);
      hunk = false;
    } else if (line.startsWith('@@ ')) {
      hunk = true;
    } else if (hunk && line.startsWith('+')) {
      file.added.add(file.after.length);
      file.after.push(line.slice(1));
    } else if (hunk && line.startsWith('-')) {
      file.before.push(line.slice(1));
    } else if (hunk && line.startsWith(' ')) {
      file.before.push(line.slice(1));
      file.after.push(line.slice(1));
    } else if (file && !hunk && /^(---|\+\+\+) /.test(line)) {
      file.ext = /\.([a-z0-9]+)"?\t?$/i.exec(line)?.[1].toLowerCase() ?? file.ext;
    }
  }
  return files;
}

const jsLexemes = /(?<comment>\/\/[^\n]*|\/\*[\s\S]*?\*\/)|(?<string>"(?:\\[\s\S]|[^"\\])*"|'(?:\\[\s\S]|[^'\\])*'|\x60(?:\\[\s\S]|[^\x60\\])*\x60)/g;
const pythonLexemes = /(?<comment>#[^\n]*)|(?<string>"""[\s\S]*?"""|'''[\s\S]*?'''|"(?:\\[\s\S]|[^"\\])*"|'(?:\\[\s\S]|[^'\\])*')/g;
const powershellLexemes = /(?<comment><#[\s\S]*?#>|#[^\n]*)|(?<string>"(?:\x60[\s\S]|[^"\x60])*"|'(?:''|[^'])*')/g;

function lex(lines, ext) {
  const source = lines.join('\n');
  const pattern = ext === 'py' ? pythonLexemes : ext === 'ps1' ? powershellLexemes : jsLexemes;
  const clean = source.replace(pattern, (part, comment) => comment ? part.replace(/[^\n]/g, ' ') : part);
  const code = clean.replace(pattern, (part) => part.replace(/[^\n]/g, '_'));
  return { code, clean, pattern };
}

function hasAddedDisable(code, added, ext) {
  const markers = /\.\s*(?:skip|only)\b|\b(?:xit|xdescribe)\s*\(|@\s*unittest\s*\.\s*skip\b|@\s*pytest\s*\.\s*mark\s*\.\s*skip\b/gi;
  const pesterSkip = /(?:^|[ \t])-Skip\b/i;
  for (const match of code.matchAll(markers)) {
    const start = code.slice(0, match.index).split('\n').length - 1;
    const end = start + match[0].split('\n').length - 1;
    for (let line = start; line <= end; line++) {
      if (added.has(line)) return true;
    }
  }
  return ext === 'ps1' && code.split('\n').some((line, i) => added.has(i) && pesterSkip.test(line));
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

function assertions({ code, clean, pattern }, ext) {
  const starts = ext === 'ps1' ? /^(?:[^\n]*?\|\s*)?[ \t]*Should\s+-[A-Za-z]+/gim
    : ext === 'py' ? /^[ \t]*assert\b|\b(?:assert\w*|raises|warns)\s*\(/gm
      : /\b(?:assert\w*(?:\s*\.\s*\w+)*|expect(?:\s*\.\s*\w+)*)\s*\(/g;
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
    const signature = clean.slice(match.index, end).replace(spacing, (_part, _comment, quoted) => quoted ?? '');
    counts.set(signature, (counts.get(signature) ?? 0) + 1);
  }
  return counts;
}

function checkPatch(patch) {
  for (const { before, after, added, ext } of readPatch(patch)) {
    const newSource = lex(after, ext);
    if (hasAddedDisable(newSource.code, added, ext)) return 1;
    const remaining = assertions(newSource, ext);
    for (const [signature, count] of assertions(lex(before, ext), ext)) {
      if ((remaining.get(signature) ?? 0) < count) return 2;
    }
  }
  return 0;
}

export { readPatch, lex, hasAddedDisable, endOfExpression, assertions, checkPatch };

const isMain = Boolean(process.argv[1]) &&
  pathToFileURL(path.resolve(process.argv[1])).href === import.meta.url;
if (isMain) {
  try {
    // Compare against HEAD both ways so an unstaged restoration cannot hide a staged weakening.
    // Full patch context keeps multiline assertions intact and permits formatting-only changes.
    const diff = ['diff', '--no-ext-diff', '--no-textconv', '--no-color', '--no-renames', '--text',
      '--src-prefix=a/', '--dst-prefix=b/', '--unified=2147483647'];
    process.exitCode = checkPatch(git([...diff, '--cached', 'HEAD', '--', ...testPaths]))
      || checkPatch(git([...diff, 'HEAD', '--', ...testPaths]));
  } catch {
    process.exitCode = 3;
  }
}
