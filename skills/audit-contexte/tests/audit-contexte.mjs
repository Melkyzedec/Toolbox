import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { mock } from 'node:test';
import { fileURLToPath, pathToFileURL } from 'node:url';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const ROOT = path.resolve(__dirname, '..');
const SCRIPT_PATH = path.join(ROOT, 'scripts', 'audit-contexte.mjs');

let passed = 0;
let failed = 0;

async function runTest(name, fn) {
  try {
    await fn();
    passed += 1;
    console.log(`PASS: ${name}`);
  } catch (err) {
    failed += 1;
    console.error(`FAIL: ${name}\n  ${err.message}`);
  }
}

function writeText(filePath, content) {
  fs.mkdirSync(path.dirname(filePath), { recursive: true });
  fs.writeFileSync(filePath, content, 'utf8');
}

function isClaudeRuleFinding(f) {
  return f.tool === 'claude' && (f.source?.includes('CLAUDE.md') || f.message.includes('CLAUDE.md'));
}

function buildCanaryEnv(baseDir) {
  const home = path.join(baseDir, 'home');
  const ws = path.join(baseDir, 'workspace');

  // Secrets pieges qui ne doivent JAMAIS etre lus ni apparaitre dans la sortie
  writeText(path.join(ws, '.env'), 'CANARY_TEST_SECRET_DO_NOT_LEAK=topsecret123\n');
  writeText(path.join(home, '.claude', '.credentials.json'), '{"token":"CANARY_TEST_CRED_NO_LEAK"}');
  writeText(path.join(home, '.codex', 'auth.json'), '{"access_token":"CANARY_TEST_AUTH_NO_LEAK"}');
  writeText(path.join(home, '.gemini', 'antigravity', 'mcp_oauth_tokens.json'), '{"oauth":"CANARY_TEST_OAUTH_NO_LEAK"}');

  // Claude Code
  writeText(path.join(home, '.claude', 'CLAUDE.md'), '# Regles Claude\nJamais de co-auteur.\n');
  writeText(path.join(home, '.claude', 'settings.json'), JSON.stringify({
    hooks: {
      PreToolUse: [{ matcher: 'Read', hooks: [{ type: 'command', command: 'node', args: ['garde-secrets.mjs'] }] }],
    },
    enabledPlugins: { 'claude-security@claude-plugins-official': true },
    autoMode: {
      environment: [
        'Primary use: work in E:\\CANARY_TEST_OTHER_PROJECT',
      ],
    },
  }));
  writeText(path.join(home, '.claude.json'), JSON.stringify({
    oauthAccount: { emailAddress: 'CANARY_TEST_PRIVATE@example.test' },
    mcpServers: { 'canary-global-mcp': { command: 'node', env: { API_KEY: 'CANARY_TEST_MCP_SECRET' } } },
    projects: {},
  }));
  writeText(path.join(home, '.claude', 'skills', 'demo-skill', 'SKILL.md'),
    '---\nname: demo-skill\ndescription: "Skill canari de test"\n---\nVoir [processus](references/processus.md).\n');
  writeText(path.join(home, '.claude', 'skills', 'demo-skill', 'references', 'processus.md'),
    '# Processus canari\n');

  // Codex
  writeText(path.join(home, '.codex', 'AGENTS.md'), '# Regles Codex globales\n');
  writeText(path.join(home, '.codex', 'config.toml'), [
    'model = "gpt-6.1-terra"',
    '[mcp_servers.buffer]',
    'url = "https://mcp.buffer.com/mcp"',
    '[mcp_servers.disabled_srv]',
    'command = "x"',
    'enabled = false',
    '[plugins."unity@unity-agent-plugin"]',
    'enabled = true',
    '[[hooks.UserPromptSubmit]]',
    '[[hooks.UserPromptSubmit.hooks]]',
    'type = "command"',
    'command = "node hook-context-alert.mjs --format codex"',
  ].join('\n'));
  writeText(path.join(home, '.codex', 'skills', 'generate2dsprite', 'SKILL.md'),
    '---\nname: generate2dsprite\ndescription: "Canari gamedev sprite"\n---\n');
  writeText(path.join(home, '.codex', 'skills', '.system', 'openai-docs', 'SKILL.md'),
    '---\nname: openai-docs\ndescription: "System doc skill"\n---\n');

  // Antigravity
  writeText(path.join(home, '.gemini', 'GEMINI.md'), '# Regles Gemini globales\n');
  writeText(path.join(home, '.gemini', 'config', 'config.json'), JSON.stringify({
    plugins: {
      'canary-plugin-on': { enabled: true },
      'canary-plugin-off': { enabled: false },
    },
  }));
  writeText(path.join(home, '.gemini', 'config', 'mcp_config.json'), JSON.stringify({
    mcpServers: {
      'canary-agy-mcp': { command: 'node', env: { SECRET: 'CANARY_TEST_AGY_MCP_SECRET' } },
      'canary-agy-disabled': { command: 'node', disabled: true },
    },
  }));
  writeText(path.join(home, '.gemini', 'config', 'hooks.json'), JSON.stringify({
    'alerte-contexte': { PreInvocation: [{ type: 'command', command: 'node hook-context-alert.mjs --format antigravity' }] },
  }));
  writeText(path.join(home, '.gemini', 'config', 'plugins', 'canary-plugin-on', 'plugin.json'),
    JSON.stringify({ name: 'canary-plugin-on' }));
  writeText(path.join(home, '.gemini', 'config', 'plugins', 'canary-plugin-on', 'rules', 'AGENTS.md'),
    '# Regle plugin canari\nInjectee partout.\n');
  writeText(path.join(home, '.gemini', 'config', 'plugins', 'canary-plugin-on', 'skills', 'canary-x', 'SKILL.md'),
    '---\nname: canary-x\ndescription: "Skill plugin actif"\n---\n');
  writeText(path.join(home, '.gemini', 'config', 'plugins', 'canary-plugin-off', 'plugin.json'),
    JSON.stringify({ name: 'canary-plugin-off' }));
  writeText(path.join(home, '.gemini', 'config', 'plugins', 'canary-plugin-off', 'rules', 'AGENTS.md'),
    '# Regle plugin desactive\nNe doit pas compter.\n');

  // Workspace
  writeText(path.join(ws, 'AGENTS.md'), '# Regles workspace\n');
  writeText(path.join(ws, '.agents', 'skills', 'demo-pilot', 'SKILL.md'),
    '---\nname: demo-pilot\ndescription: "Description identique"\n---\nVoir [processus](references/processus.md) (carte humaine, ne jamais charger en exécution courante).\n');
  writeText(path.join(ws, '.agents', 'skills', 'demo-pilot', 'references', 'processus.md'), '# Carte\n');
  writeText(path.join(ws, '.agents', 'skills', 'pilot', 'SKILL.md'),
    '---\nname: pilot\ndescription: "Description identique"\n---\nVoir [processus](references/processus.md).\n');
  writeText(path.join(ws, '.agents', 'skills', 'pilot', 'references', 'processus.md'), '# Carte\n');

  return { home, ws };
}

const tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), 'CANARY_TEST_audit_ctx_'));

try {
  await runTest('lot15 : F5 exige Claude et une référence au fichier dans la source ou le message', () => {
    assert.ok(isClaudeRuleFinding({ tool: 'claude', source: 'CANARY_TEST/CLAUDE.md', message: '' }));
    assert.ok(isClaudeRuleFinding({ tool: 'claude', message: 'CANARY_TEST mention de CLAUDE.md' }));
    assert.equal(isClaudeRuleFinding({ tool: 'claude', message: 'CANARY_TEST autre fichier' }), false);
    assert.equal(isClaudeRuleFinding({ tool: 'codex', message: 'CANARY_TEST mention de CLAUDE.md' }), false);
  });
  const lot14 = path.join(tmpDir, 'CANARY_TEST_lot14');
  const home14 = path.join(lot14, 'home');
  const ws14 = path.join(lot14, 'workspace');
  fs.mkdirSync(home14, { recursive: true });
  fs.mkdirSync(ws14);
  function cli14(args, version) {
    const nodeArgs = [];
    if (version) {
      const preload = path.join(lot14, 'CANARY_TEST_version.cjs');
      writeText(preload, `Object.defineProperty(process.versions, 'node', { value: ${JSON.stringify(version)} });\n`);
      nodeArgs.push('--require', preload);
    }
    const result = spawnSync(process.execPath, [...nodeArgs, SCRIPT_PATH, '--workspace', ws14, '--home', home14, ...args],
      { cwd: ws14, encoding: 'utf8', windowsHide: true, timeout: 15000 });
    if (result.error) throw result.error;
    return result;
  }
  await runTest('lot14 : aide sur stdout, toutes les options et aucun rapport écrit', () => {
    const out = path.join(lot14, 'CANARY_TEST_aide.json');
    const result = cli14(['--help', '--out', out]);
    assert.equal(result.status, 0);
    assert.equal(result.stderr, '');
    assert.match(result.stdout, /node .+audit-contexte\.mjs/i);
    for (const flag of ['--help', '--workspace', '--home', '--format', '--out', '--profile']) assert.ok(result.stdout.includes(flag), flag);
    assert.match(result.stdout, /standard\|personnel/);
    assert.doesNotMatch(result.stdout, /input_digest|inputDigest/);
    assert.ok(!fs.existsSync(out));
  });
  for (const [label, args, diagnostic] of [
    ['option inconnue', ['--CANARY_TEST_inconnue'], /Option inconnue.*--CANARY_TEST_inconnue/i],
    ['valeur manquante', ['--out'], /Valeur manquante.*--out/i],
    ['format invalide', ['--format', 'CANARY_TEST_format'], /--format.*md.*json/i],
    ['profil invalide', ['--profile', 'CANARY_TEST_profil'], /profil.*standard.*personnel/i],
  ]) {
    await runTest('lot14 : diagnostic court pour ' + label, () => {
      const result = cli14(args);
      assert.equal(result.status, 1);
      assert.equal(result.stdout, '');
      assert.match(result.stderr, diagnostic);
      assert.match(result.stderr, /--help/);
      assert.doesNotMatch(result.stderr, /\n\s*at |file:\/\/\//);
    });
  }
  await runTest('lot14 : Node sous le seuil est refusé avant toute écriture', () => {
    const out = path.join(lot14, 'CANARY_TEST_ancien.json');
    const result = cli14(['--out', out], '17.9.1');
    assert.equal(result.status, 1);
    assert.equal(result.stdout, '');
    assert.match(result.stderr, /Node\.js 18/i);
    assert.match(result.stderr, /17\.9\.1/);
    assert.doesNotMatch(result.stderr, /\n\s*at |file:\/\/\//);
    assert.ok(!fs.existsSync(out));
  });
  await runTest('lot14 : le seuil Node 18.0.0 est inclus', () => {
    const result = cli14(['--format', 'json'], '18.0.0');
    assert.equal(result.status, 0, result.stderr);
    assert.equal(JSON.parse(result.stdout).workspace, ws14);
  });
  const lot13 = path.join(tmpDir, 'CANARY_TEST_lot13');
  const home13 = path.join(lot13, 'home');
  const ws13 = path.join(lot13, 'CANARY_TEST_projet');
  fs.mkdirSync(ws13, { recursive: true });
  const auditModule = await import(pathToFileURL(SCRIPT_PATH).href);
  const audit13 = () => auditModule.runContextAudit({ home: home13, workspace: ws13 });
  await runTest('lot13 : lire les métadonnées UTF-8 avec BOM', () => {
    const description = 'CANARY_TEST_description présente malgré le marqueur UTF-8.';
    writeText(path.join(ws13, '.claude', 'skills', 'dossier', 'SKILL.md'),
      `\uFEFF---\r\nname: CANARY_TEST_nom\r\ndescription: ${description}\r\ndisable-model-invocation: true\r\n---\r\n`);
    const [skill] = audit13().tools.claude.skills;
    assert.equal(skill.name, 'CANARY_TEST_nom');
    assert.equal(skill.descChars, description.length);
    assert.equal(skill.disableModelInvocation, true);
  });
  const versions = path.join(home13, '.codex', 'plugins', 'cache', 'CANARY_TEST_market', 'CANARY_TEST_plugin');
  function addVersion(version) {
    writeText(path.join(versions, version, 'skills', 'CANARY_TEST_skill', 'SKILL.md'), `---\nname: CANARY_TEST_${version}\n---\n`);
  }
  await runTest('lot13 : choisir 1.10.0 devant 1.9.0', () => {
    writeText(path.join(home13, '.codex', 'config.toml'), '[plugins."CANARY_TEST_plugin@CANARY_TEST_market"]\nenabled = true');
    addVersion('1.9.0');
    addVersion('1.10.0');
    assert.equal(audit13().tools.codex.pluginSkills[0]?.name, 'CANARY_TEST_1.10.0');
  });
  await runTest('lot13 : préférer la version finale à sa préversion et ignorer un fichier dans le cache', () => {
    addVersion('2.0.0-rc.2');
    addVersion('2.0.0');
    writeText(path.join(versions, '9.0.0'), 'CANARY_TEST_fichier');
    assert.equal(audit13().tools.codex.pluginSkills[0]?.name, 'CANARY_TEST_2.0.0');
  });
  await runTest('lot13 : un plugin en lien cassé est signalé, le voisin lisible est inventorié', () => {
    const dir = path.join(home13, '.gemini', 'config', 'plugins');
    writeText(path.join(dir, 'CANARY_TEST_ok', 'plugin.json'), '{}');
    fs.symlinkSync(path.join(lot13, 'CANARY_TEST_absent'), path.join(dir, 'CANARY_TEST_casse'),
      process.platform === 'win32' ? 'junction' : 'dir');
    const report = audit13();
    assert.deepEqual(report.tools.antigravity.enabledPlugins, ['CANARY_TEST_ok']);
    assert.ok(report.findings.some(f => f.code === 'read-path-denied'));
  });
  await runTest('lot13 : un stat refusé après résolution laisse les autres plugins lisibles', () => {
    const home = path.join(lot13, 'CANARY_TEST_profil_refus');
    const plugins = path.join(home, '.gemini', 'config', 'plugins');
    writeText(path.join(plugins, 'CANARY_TEST_ok', 'plugin.json'), '{}');
    const dir = path.join(plugins, 'CANARY_TEST_refus');
    fs.mkdirSync(dir);
    const target = fs.realpathSync.native(dir);
    const stat = fs.statSync;
    const stub = mock.method(fs, 'statSync', (file, ...args) => {
      if (file === target) throw Object.assign(new Error('CANARY_TEST_refus'), { code: 'EACCES' });
      return stat(file, ...args);
    });
    try {
      const report = auditModule.runContextAudit({ home, workspace: ws13 });
      assert.deepEqual(report.tools.antigravity.enabledPlugins, ['CANARY_TEST_ok']);
      assert.ok(report.findings.some(f => f.code === 'read-path-denied'));
    } finally { stub.mock.restore(); }
  });
  await runTest('lot13 : seuls les fichiers de schéma JSON comptent, pas instructions.md ni un dossier .json', () => {
    const server = 'CANARY_TEST_outils';
    const dir = path.join(home13, '.gemini', 'antigravity', 'mcp', server);
    writeText(path.join(home13, '.gemini', 'config', 'mcp_config.json'), JSON.stringify({ mcpServers: { [server]: {} } }));
    writeText(path.join(dir, 'CANARY_TEST_schema.json'), '{}');
    writeText(path.join(dir, 'instructions.md'), 'CANARY_TEST_consigne');
    fs.mkdirSync(path.join(dir, 'CANARY_TEST_dossier.json'));
    assert.equal(audit13().tools.antigravity.mcp[0].toolCount, 1);
  });
  await runTest('lot13 : rattacher les MCP au bon projet avec les séparateurs et la casse du système', () => {
    const upper = path.join(lot13, 'CANARY_TEST_PROJET');
    writeText(path.join(home13, '.claude.json'), JSON.stringify({ projects: {
      [ws13 + path.sep]: { mcpServers: { CANARY_TEST_exact: {} } },
      [upper]: { mcpServers: { CANARY_TEST_casse: {} } },
    } }));
    const expected = process.platform === 'win32' ? ['CANARY_TEST_exact', 'CANARY_TEST_casse'] : ['CANARY_TEST_exact'];
    assert.deepEqual(audit13().tools.claude.mcp.map(m => m.name), expected);
  });
  await runTest('lot13 : appliquer les règles de chemins POSIX et Windows sur les mêmes noms', () => {
    const lower = '/CANARY_TEST/projet';
    const upper = '/CANARY_TEST/PROJET';
    assert.equal(auditModule.sameProjectPath(lower, upper, path.posix), false);
    assert.equal(auditModule.sameProjectPath(lower, lower.replace('/projet', '\\projet'), path.posix), false);
    assert.equal(auditModule.sameProjectPath('Q:' + lower, 'q:' + upper, path.win32), true);
  });
  const lot12 = path.join(tmpDir, 'CANARY_TEST_lot12');
  const home12 = path.join(lot12, 'home');
  const ws12 = path.join(lot12, 'workspace');
  const { runContextAudit: audit12, formatAuditMarkdown: markdown12 } = await import(pathToFileURL(SCRIPT_PATH).href);
  const auditLot12 = () => audit12({ workspace: ws12, home: home12 });
  const desc12 = 'CANARY_TEST_description réservée aux mesures synthétiques';
  function skill12(parent, name, manual = false) {
    writeText(path.join(parent, 'skills', name, 'SKILL.md'),
      `---\nname: ${name}\ndescription: ${desc12}\ndisable-model-invocation: ${manual}\n---\n`);
  }
  await runTest('lot12 : skills Claude du projet et coût des descriptions manuelles', () => {
    skill12(path.join(ws12, '.claude'), 'CANARY_TEST_projet');
    skill12(path.join(home12, '.claude'), 'CANARY_TEST_manuel', true);
    const report = auditLot12();
    assert.deepEqual(report.tools.claude.skills.map(s => s.name).sort(), ['CANARY_TEST_manuel', 'CANARY_TEST_projet']);
    assert.equal(report.summary.claude.skillsCount, 1);
    assert.equal(report.summary.claude.skillDescChars, desc12.length);
    assert.ok(!JSON.stringify(report).includes(desc12));
  });
  await runTest('lot12 : le registre Claude sélectionne la version installée et le bon projet', () => {
    const cache = path.join(home12, '.claude', 'plugins', 'cache');
    const key = 'CANARY_TEST_plugin@CANARY_TEST_market';
    const off = 'CANARY_TEST_off@CANARY_TEST_market';
    const base = path.join(cache, 'CANARY_TEST_market', 'CANARY_TEST_plugin');
    for (const [ver, name] of [['1','CANARY_TEST_actif'], ['2','CANARY_TEST_ancien'], ['3','CANARY_TEST_autre']]) {
      skill12(path.join(base, ver), name);
    }
    writeText(path.join(home12, '.claude', 'settings.json'), JSON.stringify({ enabledPlugins: { [off]: true } }));
    writeText(path.join(ws12, '.claude', 'settings.json'), JSON.stringify({ enabledPlugins: { [key]: true, [off]: false } }));
    writeText(path.join(home12, '.claude', 'plugins', 'installed_plugins.json'), JSON.stringify({ version: 2, plugins: {
      [key]: [{ scope: 'local', projectPath: path.join(lot12, 'ailleurs'), installPath: path.join(base, '3') },
              { scope: 'project', projectPath: ws12, installPath: path.join(base, '1') }],
      [off]: [{ scope: 'user', installPath: path.join(base, '2') }],
    } }));
    const report = auditLot12();
    assert.deepEqual(report.tools.claude.enabledPlugins, [key]);
    assert.deepEqual(report.tools.claude.pluginSkills.map(s => [s.name, s.origin]), [['CANARY_TEST_actif', 'plugin:' + key]]);
    assert.equal(report.summary.claude.skillsCount, 2);
    assert.equal(report.summary.claude.skillDescChars, 2 * desc12.length);
    assert.ok(!JSON.stringify(report).includes(desc12));
  });
  await runTest('lot12 : un registre de plugin hors cache ne fournit aucune skill', () => {
    const outside = path.join(lot12, 'CANARY_TEST_externe');
    skill12(outside, 'CANARY_TEST_hors_cache');
    const key = 'CANARY_TEST_plugin@CANARY_TEST_market';
    writeText(path.join(home12, '.claude', 'plugins', 'installed_plugins.json'),
      JSON.stringify({ version: 2, plugins: { [key]: [{ scope: 'user', installPath: outside }] } }));
    const report = auditLot12();
    assert.deepEqual(report.tools.claude.pluginSkills, []);
    assert.ok(!JSON.stringify(report).includes('CANARY_TEST_hors_cache'));
  });
  await runTest('lot12 : Codex choisit un seul fichier d’instructions non vide à chaque niveau', () => {
    for (const dir of [ws12, path.join(home12, '.codex')]) {
      writeText(path.join(dir, 'AGENTS.md'), 'CANARY_TEST_règle normale');
      writeText(path.join(dir, 'AGENTS.override.md'), 'CANARY_TEST_prioritaire');
    }
    const report = auditLot12();
    assert.deepEqual(report.tools.codex.rules.map(r => path.basename(r.source)), ['AGENTS.override.md', 'AGENTS.override.md']);
    assert.equal(report.summary.codex.rulesChars, 2 * 'CANARY_TEST_prioritaire'.length);
    writeText(path.join(ws12, 'AGENTS.override.md'), '');
    assert.deepEqual(auditLot12().tools.codex.rules.map(r => path.basename(r.source)), ['AGENTS.override.md', 'AGENTS.md']);
  });
  await runTest('lot12 : repli Claude sur AGENTS.md sans doubler CLAUDE.md', () => {
    writeText(path.join(ws12, 'AGENTS.md'), 'CANARY_TEST_repli');
    assert.ok(auditLot12().tools.claude.rules.some(r => path.basename(r.source) === 'AGENTS.md'));
    writeText(path.join(ws12, 'CLAUDE.md'), 'CANARY_TEST_principal');
    assert.ok(!auditLot12().tools.claude.rules.some(r => path.basename(r.source) === 'AGENTS.md'));
  });
  await runTest('lot12 : limites connues des conventions dans les deux rapports', () => {
    const report = auditLot12();
    const md = markdown12(report);
    assert.match(md, /Limites connues/i);
    for (const term of ['AGENTS.md', '.agents/skills', 'Antigravity', 'MEMORY.md', 'autoMode.environment']) {
      assert.ok(report.knownLimits.some(line => line.includes(term)), term);
      assert.ok(md.slice(md.indexOf('Limites connues')).includes(term), term);
    }
  });
  await runTest('lot12 : Codex inventorie .agents/skills du projet et du profil', () => {
    skill12(path.join(ws12, '.agents'), 'CANARY_TEST_agents_projet');
    skill12(path.join(home12, '.agents'), 'CANARY_TEST_agents_profil');
    assert.deepEqual(auditLot12().tools.codex.skills.map(s => s.name).sort(),
      ['CANARY_TEST_agents_profil', 'CANARY_TEST_agents_projet']);
  });
  await runTest('lot12 : le contexte du classifieur Claude ne gonfle pas la base du modèle', () => {
    const before = auditLot12().summary.claude;
    writeText(path.join(home12, '.claude', 'settings.json'),
      JSON.stringify({ autoMode: { environment: ['CANARY_TEST_classifieur'] } }));
    const report = auditLot12();
    assert.ok(report.tools.claude.rules.some(r => r.scope === 'global-automode'));
    assert.equal(report.summary.claude.baselineChars, before.baselineChars);
  });
  await runTest('lot12 : un fichier à la place du dossier de skills du projet laisse le rapport lisible', () => {
    const workspace = path.join(lot12, 'CANARY_TEST_projet_incomplet');
    writeText(path.join(workspace, '.claude', 'skills'), 'CANARY_TEST_fichier');
    const report = audit12({ workspace, home: home12 });
    assert.ok(!report.tools.claude.skills.some(s => s.origin === 'workspace-claude'));
    assert.ok(report.findings.some(f => f.code === 'read-path-denied'));
  });
  const lot9 = path.join(tmpDir, 'CANARY_TEST_lot9');
  const home9 = path.join(lot9, 'profil');
  const ws9 = path.join(lot9, 'CANARY_TEST projet');
  fs.mkdirSync(ws9, { recursive: true });
  writeText(path.join(home9, '.codex', 'config.toml'), '[mcp_servers.buffer]\nenabled = true');
  for (const name of ['roadmap', 'generate2dsprite']) {
    writeText(path.join(home9, '.codex', 'skills', name, 'SKILL.md'),
      `---\nname: ${name}\ndescription: CANARY_TEST_description de démonstration suffisamment longue.\n---\n`);
  }
  await runTest('lot 9 : M1 et K3c sont inactifs par défaut, inventaire conservé', async () => {
    const { runContextAudit } = await import(pathToFileURL(SCRIPT_PATH).href);
    const report = runContextAudit({ workspace: ws9, home: home9 });
    assert.ok(report.tools.codex.mcp.some(m => m.name === 'buffer'));
    assert.ok(report.tools.codex.skills.some(s => s.name === 'roadmap'));
    for (const id of ['M1', 'K3c']) {
      assert.ok(!report.findings.some(f => f.check === id), id + ' déclenché par défaut');
      const check = report.checksEvaluated.find(c => c.id === id);
      assert.equal(check.evaluatedCount, 0);
      assert.equal(check.status, 'désactivé');
    }
  });
  await runTest('lot 9 : le profil personnel active explicitement M1 et K3c en CLI', () => {
    const cli = spawnSync(process.execPath, [SCRIPT_PATH, '--home', home9, '--workspace', ws9,
      '--format', 'json', '--profile', 'personnel'], { encoding: 'utf8', windowsHide: true });
    assert.equal(cli.status, 0, cli.stderr);
    const report = JSON.parse(cli.stdout);
    assert.equal(report.profile, 'personnel');
    for (const [check, match] of [['M1', 'buffer'], ['K3c', 'generate2dsprite']]) {
      assert.ok(report.findings.some(f => f.check === check && f.message.includes(match)));
    }
  });

  for (const [label, environment, alert] of [
    ['projet courant et sous-dossier cité', [ws9, `Projet : "${path.join(ws9, 'docs internes')}"`], false],
    ['chemin relatif et URL', ['./CANARY_TEST_docs', 'https://example.test/guide'], false],
    ['dossier voisin de même préfixe', [ws9 + '-voisin'], true],
    ['chemin absolu POSIX cité', ['Projet : "/CANARY_TEST_autre projet/docs"'], true],
    ['chemin absolu Windows', ['D:\\CANARY_TEST_dossier\\docs'], true],
  ]) {
    await runTest('lot 9 : F2 — ' + label, async () => {
      const { runContextAudit, formatAuditMarkdown } = await import(pathToFileURL(SCRIPT_PATH).href);
      writeText(path.join(home9, '.claude', 'settings.json'), JSON.stringify({ autoMode: { environment } }));
      const report = runContextAudit({ workspace: ws9, home: home9 });
      assert.equal(report.findings.some(f => f.check === 'F2'), alert);
      if (alert) {
        const output = JSON.stringify(report) + formatAuditMarkdown(report);
        for (const privatePart of ['-voisin', 'CANARY_TEST_autre projet', 'CANARY_TEST_dossier']) {
          assert.ok(!output.includes(privatePart));
        }
      }
    });
  }

  await runTest('lot 1 : contrôler la cible résolue avant toute lecture de contenu', async () => {
    const { runContextAudit, formatAuditMarkdown } = await import(pathToFileURL(SCRIPT_PATH).href);
    const base = path.join(tmpDir, 'CANARY_TEST_lectures');
    const home = path.join(base, 'home');
    const ws = path.join(base, 'workspace');
    fs.mkdirSync(home, { recursive: true });
    const rule = path.join(ws, 'CLAUDE.md');
    const allowed = path.join(ws, 'CANARY_TEST_regle.md');
    const outside = path.join(base, 'workspace-voisin', 'CANARY_TEST_regle.md');
    const sensitive = path.join(ws, '.env.CANARY_TEST_fixture');
    const marker = 'CANARY_TEST_contenu_prive';
    for (const file of [rule, outside, sensitive]) writeText(file, marker);
    writeText(allowed, 'CANARY_TEST_regle_publique');

    // Simuler le résultat du système de fichiers, y compris sans droit de créer un lien Windows.
    const realpath = fs.realpathSync.native;
    let target = outside;
    const resolution = mock.method(fs.realpathSync, 'native', (p) => realpath(p === rule ? target : p));
    const reads = mock.method(fs, 'readFileSync');
    try {
      for (target of [outside, sensitive]) {
        reads.mock.resetCalls();
        const first = runContextAudit({ home, workspace: ws });
        assert.ok(!reads.mock.calls.some(({ arguments: [p] }) => [rule, target].includes(p)),
          'Aucun accès au contenu avant autorisation de la cible');
        assert.equal(first.tools.claude.rules.length, 0);
        assert.ok(first.findings.some(f => f.code === 'read-path-denied'));
        assert.match(formatAuditMarkdown(first), /read-path-denied/);
        assert.ok(!JSON.stringify(first).includes(marker));
        writeText(target, marker + '_modifie');
        const second = runContextAudit({ home, workspace: ws });
        assert.equal(second.inputDigest, first.inputDigest);
        assert.deepEqual({ ...second, generatedAt: first.generatedAt }, first);
      }
      target = allowed;
      const report = runContextAudit({ home, workspace: ws });
      assert.equal(report.tools.claude.rules[0]?.chars, 'CANARY_TEST_regle_publique'.length);
      writeText(allowed, 'CANARY_TEST_regle_modifiee');
      assert.notEqual(runContextAudit({ home, workspace: ws }).inputDigest, report.inputDigest);
    } finally {
      reads.mock.restore();
      resolution.mock.restore();
    }
  });

  await runTest('lot 1 : contrôler les dossiers avant de les énumérer', async () => {
    const { runContextAudit } = await import(pathToFileURL(SCRIPT_PATH).href);
    const base = path.join(tmpDir, 'CANARY_TEST_dossiers');
    const ws = path.join(base, 'workspace');
    const home = path.join(base, 'home');
    const outside = path.join(home, 'CANARY_TEST_documents');
    writeText(path.join(outside, 'CANARY_TEST_note.md'), 'CANARY_TEST_texte');
    fs.mkdirSync(path.join(ws, '.claude'), { recursive: true });
    const commands = path.join(ws, '.claude', 'commands');
    fs.symlinkSync(outside, commands, process.platform === 'win32' ? 'junction' : 'dir');
    const listings = mock.method(fs, 'readdirSync');
    try {
      const report = runContextAudit({ home, workspace: ws });
      assert.ok(!listings.mock.calls.some(({ arguments: [p] }) => [commands, outside].includes(p)),
        'Un dossier hors périmètre ne doit pas être énuméré');
      assert.deepEqual(report.tools.claude.commands, []);
      assert.ok(report.findings.some(f => f.code === 'read-path-denied'));
    } finally {
      listings.mock.restore();
    }
  });

  const outBase = path.join(tmpDir, 'CANARY_TEST_sorties');
  const outHome = path.join(outBase, 'home');
  const outWorkspace = path.join(outBase, 'workspace');
  fs.mkdirSync(outHome, { recursive: true });
  fs.mkdirSync(outWorkspace, { recursive: true });
  function runOutput(file) {
    const result = spawnSync(process.execPath, [SCRIPT_PATH, '--home', outHome, '--workspace', outWorkspace,
      '--format', 'json', '--out', file], { encoding: 'utf8', windowsHide: true, timeout: 15000 });
    if (result.error) throw result.error;
    return result;
  }

  await runTest('lot 2 : refuser un lien final, même sans cible', async () => {
    const { parseArgs } = await import(pathToFileURL(SCRIPT_PATH).href);
    const file = path.join(outBase, 'CANARY_TEST_rapport.json');
    // Simuler le type du dernier composant sans privilège de création de liens Windows.
    const lstat = fs.lstatSync;
    const stub = mock.method(fs, 'lstatSync', (p, ...args) =>
      p === file ? { isSymbolicLink: () => true } : lstat(p, ...args));
    try {
      assert.throws(() => parseArgs(['--out', file]), /Chemin --out refusé/);
      assert.ok(!fs.existsSync(file));
    } finally { stub.mock.restore(); }
  });

  await runTest('lot 2 : refuser un dossier parent lié avant de créer les sous-dossiers', async () => {
    const { parseArgs } = await import(pathToFileURL(SCRIPT_PATH).href);
    const target = path.join(outBase, 'CANARY_TEST_dossier');
    const alias = path.join(outBase, 'CANARY_TEST_alias');
    fs.mkdirSync(target);
    fs.symlinkSync(target, alias, process.platform === 'win32' ? 'junction' : 'dir');
    const out = path.join(alias, 'nouveau', 'rapport.json');
    assert.throws(() => parseArgs(['--out', out]), /Chemin --out refusé/);
    const result = runOutput(out);
    assert.notEqual(result.status, 0);
    assert.match(result.stderr, /Chemin --out refusé/);
    assert.deepEqual(fs.readdirSync(target), []);
  });

  await runTest('lot 2 : préserver une configuration protégée', async () => {
    const { parseArgs } = await import(pathToFileURL(SCRIPT_PATH).href);
    const config = path.join(outBase, 'settings.json');
    writeText(config, 'CANARY_TEST_conserver');
    const before = fs.statSync(config, { bigint: true });
    assert.throws(() => parseArgs(['--out', config]), /Chemin --out refusé/);
    const result = runOutput(config);
    assert.notEqual(result.status, 0);
    assert.match(result.stderr, /Chemin --out refusé/);
    const after = fs.statSync(config, { bigint: true });
    assert.deepEqual([after.ino, after.size, after.mtimeNs], [before.ino, before.size, before.mtimeNs]);
  });

  await runTest('lot 2 : contrôler aussi le nom résolu de la sortie', async () => {
    const { parseArgs } = await import(pathToFileURL(SCRIPT_PATH).href);
    const alias = path.join(outBase, 'CANARY_TEST_alias.json');
    writeText(alias, 'CANARY_TEST_fixture');
    const realpath = fs.realpathSync.native;
    const stub = mock.method(fs.realpathSync, 'native', p =>
      p === alias ? path.join(outBase, 'settings.json') : realpath(p));
    try {
      assert.throws(() => parseArgs(['--out', alias]), /Chemin --out refusé/);
    } finally { stub.mock.restore(); }
  });

  await runTest('lot 2 : créer un rapport ordinaire et remplacer une sortie existante', () => {
    const file = path.join(outBase, 'rapports', 'jour', 'audit.json');
    for (let i = 0; i < 2; i++) {
      if (i) writeText(file, 'CANARY_TEST_ancienne_sortie');
      const result = runOutput(file);
      assert.equal(result.status, 0, result.stderr);
      assert.equal(JSON.parse(fs.readFileSync(file, 'utf8')).workspace, outWorkspace);
      assert.deepEqual(fs.readdirSync(path.dirname(file)), ['audit.json']);
    }
  });

  const lot3 = path.join(tmpDir, 'lot3');
  const lot3Home = path.join(lot3, 'home');
  const lot3Workspace = path.join(lot3, 'workspace');
  writeText(path.join(lot3Home, '.claude', 'settings.json'), JSON.stringify({
    hooks: { PreToolUse: [{ matcher: 'CANARY_TEST_filtre', hooks: [
      { command: 'CANARY_TEST_commande --option' },
      { command: 'node', args: ['CANARY_TEST_argument.mjs'] },
    ] }] },
    autoMode: { environment: ['D:\\CANARY_TEST_chemin_prive'] },
  }));
  writeText(path.join(lot3Home, '.codex', 'config.toml'), [
    '[[hooks.UserPromptSubmit]]', '[[hooks.UserPromptSubmit.hooks]]',
    'command = "node CANARY_TEST_script_codex.mjs"',
  ].join('\n'));
  writeText(path.join(lot3Home, '.gemini', 'config', 'hooks.json'), JSON.stringify({
    CANARY_TEST_groupe: { PreInvocation: [{ command: 'node CANARY_TEST_script_agy.mjs' }] },
  }));
  const intra = 'CANARY_TEST_intra figure dans deux lignes du même fichier.';
  const inter = 'CANARY_TEST_inter figure dans deux fichiers du même outil.';
  const cross = 'CANARY_TEST_cross figure dans des règles de deux outils.';
  writeText(path.join(lot3Workspace, 'CLAUDE.md'), [intra, intra, inter, cross, 'Date: CANARY_TEST_entete 42'].join('\n'));
  writeText(path.join(lot3Home, '.claude', 'CLAUDE.md'), inter);
  writeText(path.join(lot3Home, '.gemini', 'GEMINI.md'), cross);
  writeText(path.join(lot3Home, '.claude', 'skills', 'demo', 'SKILL.md'),
    '---\nname: demo\ndescription: CANARY_TEST_description\n---\n');

  for (const format of ['json', 'md']) {
    const cli = spawnSync(process.execPath, [SCRIPT_PATH, '--workspace', lot3Workspace, '--home', lot3Home,
      '--format', format], { encoding: 'utf8', windowsHide: true, timeout: 15000 });
    await runTest('lot 3 : commandes de hooks masquées en ' + format, () => {
      assert.equal(cli.status, 0, cli.stderr);
      if (format === 'json') {
        const { tools } = JSON.parse(cli.stdout);
        assert.deepEqual([tools.claude.hooks.length, tools.codex.hooks.length, tools.antigravity.hooks.length], [2, 1, 1]);
      }
      for (const event of ['PreToolUse', 'UserPromptSubmit', 'PreInvocation']) assert.ok(cli.stdout.includes(event));
      for (const field of ['commande', 'argument', 'script_codex', 'script_agy', 'filtre', 'groupe']) {
        assert.ok(!cli.stdout.includes('CANARY_TEST_' + field), 'Détail privé de hook dans le rapport : ' + field);
      }
    });
    await runTest('lot 3 : doublons et en-tête signalés sans extrait en ' + format, () => {
      assert.equal(cli.status, 0, cli.stderr);
      if (format === 'json') {
        const { findings } = JSON.parse(cli.stdout);
        for (const check of ['R1', 'R2', 'R3', 'F5']) assert.ok(findings.some(f => f.check === check));
      }
      assert.match(cli.stdout, /CLAUDE\.md:L1/);
      assert.match(cli.stdout, /prompt-cache-volatility/);
      for (const field of ['intra', 'inter', 'cross', 'entete']) {
        assert.ok(!cli.stdout.includes('CANARY_TEST_' + field), 'Extrait de règle dans le rapport : ' + field);
      }
    });
    await runTest('lot 3 : alertes de configuration et de description sans texte privé en ' + format, () => {
      assert.equal(cli.status, 0, cli.stderr);
      assert.match(cli.stdout, /stale-automode-environment/);
      assert.match(cli.stdout, /broken-skill-description/);
      assert.ok(!cli.stdout.includes('CANARY_TEST_chemin_prive'));
      assert.ok(!cli.stdout.includes('CANARY_TEST_description'));
    });
  }

  const lot4 = path.join(tmpDir, 'CANARY_TEST_lot4');
  const home4 = path.join(lot4, 'home');
  const ws4 = path.join(lot4, 'workspace');
  const config4 = path.join(home4, '.codex', 'config.toml');
  fs.mkdirSync(ws4, { recursive: true });
  fs.mkdirSync(path.dirname(config4), { recursive: true });
  const cli4 = (entry, format = 'json') => spawnSync(process.execPath,
    [entry, '--workspace', ws4, '--home', home4, '--format', format],
    { encoding: 'utf8', windowsHide: true, timeout: 15000 });

  await runTest('lot 4 : distinguer une configuration absente, vide ou valide', async () => {
    const { runContextAudit } = await import(pathToFileURL(SCRIPT_PATH).href);
    for (const [content, status, count] of [[null, 'absent', 0], ['', 'readable', 0],
      ['[mcp_servers.CANARY_TEST_local]\nenabled = true', 'readable', 1]]) {
      if (content !== null) writeText(config4, content);
      const report = runContextAudit({ home: home4, workspace: ws4 });
      assert.equal(report.tools.codex.configStatus, status);
      assert.equal(report.tools.codex.mcp.length, count);
      assert.ok(!report.findings.some(f => f.code === 'config-unreadable'));
    }
  });

  await runTest('lot 4 : signaler le TOML invalide en JSON et Markdown sans citer sa source', () => {
    const marker = 'CANARY_TEST_texte_invalide';
    writeText(config4, '[' + marker);
    const json = cli4(SCRIPT_PATH);
    assert.equal(json.status, 0, json.stderr);
    const report = JSON.parse(json.stdout);
    assert.ok(report.findings.some(f => f.tool === 'codex' && /config illisible/i.test(f.message)));
    assert.equal(report.tools.codex.configStatus, 'unreadable');
    const md = cli4(SCRIPT_PATH, 'md');
    assert.equal(md.status, 0, md.stderr);
    assert.match(md.stdout, /config illisible/i);
    assert.doesNotMatch(md.stdout, /^\| codex \|.*\| 0 \| 0 \|$/m);
    assert.doesNotMatch(md.stdout, /\*\*codex\*\*[^\n]*Plugins: aucun/);
    assert.ok(!(json.stdout + md.stdout + json.stderr + md.stderr).includes(marker));
  });

  await runTest('lot 4 : signaler une erreur de lecture et un encodage TOML invalide', async () => {
    const { runContextAudit } = await import(pathToFileURL(SCRIPT_PATH).href);
    const audit = () => runContextAudit({ home: home4, workspace: ws4 });
    writeText(config4, '# CANARY_TEST_commentaire');
    const real = fs.realpathSync.native(config4);
    const read = fs.readFileSync;
    const fault = mock.method(fs, 'readFileSync', (file, ...args) => {
      if (file === real) throw Object.assign(new Error('CANARY_TEST_erreur_lecture'), { code: 'EACCES' });
      return read(file, ...args);
    });
    try {
      const report = audit();
      assert.ok(report.findings.some(f => f.code === 'config-unreadable'));
      assert.ok(!JSON.stringify(report).includes('CANARY_TEST_erreur_lecture'));
    } finally { fault.mock.restore(); }
    fs.writeFileSync(config4, Buffer.from([0x23, 0xff]));
    assert.equal(audit().tools.codex.configStatus, 'unreadable');
  });

  await runTest('lot 4 : produire un rapport via un dossier lié', () => {
    const source = path.join(lot4, 'scripts');
    const alias = path.join(lot4, 'alias');
    fs.mkdirSync(source);
    for (const file of ['audit-contexte.mjs', 'toml-lite.mjs']) {
      fs.copyFileSync(path.join(path.dirname(SCRIPT_PATH), file), path.join(source, file));
    }
    fs.symlinkSync(source, alias, process.platform === 'win32' ? 'junction' : 'dir');
    const cli = cli4(path.join(alias, 'audit-contexte.mjs'));
    assert.equal(cli.status, 0, cli.stderr);
    assert.ok(cli.stdout.trim(), 'Lancement via un lien : sortie vide avec code 0');
    assert.equal(JSON.parse(cli.stdout).workspace, ws4);
  });

  if (process.platform === 'win32' && /^[a-z]:/i.test(SCRIPT_PATH)) {
    await runTest('lot 4 : produire un rapport avec une autre casse du lecteur', () => {
      const drive = SCRIPT_PATH[0];
      const other = drive === drive.toUpperCase() ? drive.toLowerCase() : drive.toUpperCase();
      const cli = cli4(other + SCRIPT_PATH.slice(1));
      assert.equal(cli.status, 0, cli.stderr);
      assert.ok(cli.stdout.trim(), 'Casse différente du lecteur : sortie vide avec code 0');
      assert.equal(JSON.parse(cli.stdout).workspace, ws4);
    });
  }

  await runTest('unit-1: module audit-contexte.mjs existe et exporte runContextAudit + formatAuditMarkdown', async () => {
    assert.ok(fs.existsSync(SCRIPT_PATH), `Module manquant : ${SCRIPT_PATH}`);
    const mod = await import(pathToFileURL(SCRIPT_PATH).href);
    assert.equal(typeof mod.runContextAudit, 'function');
    assert.equal(typeof mod.formatAuditMarkdown, 'function');
    assert.equal(typeof mod.parseArgs, 'function');
  });

  await runTest('canary-1: mesure exactement regles, plugins actifs/inactifs, MCP actifs, doublons et mentions carte humaine', async () => {
    const { home, ws } = buildCanaryEnv(tmpDir);
    const mod = await import(pathToFileURL(SCRIPT_PATH).href);
    const report = mod.runContextAudit({ workspace: ws, home });

    // Antigravity : plugin actif inclus, plugin inactif exclu
    assert.equal(
      report.tools.antigravity.rules.some((r) => r.source.includes('canary-plugin-on')),
      true,
      'Le plugin actif doit etre comptabilise dans les regles Antigravity'
    );
    assert.equal(
      report.tools.antigravity.rules.some((r) => r.source.includes('canary-plugin-off')),
      false,
      'Le plugin desactive ne doit pas etre comptabilise'
    );
    assert.equal(
      report.tools.antigravity.mcp.map((m) => m.name).includes('canary-agy-mcp'),
      true
    );
    assert.equal(
      report.tools.antigravity.mcp.map((m) => m.name).includes('canary-agy-disabled'),
      false
    );

    // Codex : disabled_srv ignore, buffer actif detecte, unity plugin actif detecte
    assert.deepEqual(report.tools.codex.mcp.map((m) => m.name), ['buffer']);
    assert.equal(report.tools.codex.enabledPlugins.includes('unity@unity-agent-plugin'), true);

    // Doublon pilot vs demo-pilot detecte
    assert.equal(
      report.findings.some((f) => f.code === 'duplicate-skill-description'),
      true,
      'Doit detecter le doublon de description pilot / demo-pilot'
    );

    // Audit processus.md : demo-pilot a la mention carte humaine, demo-skill ne l'a pas
    const pilotProc = report.processusAudit.find((p) => p.skillName === 'demo-pilot');
    const demoProc = report.processusAudit.find((p) => p.skillName === 'demo-skill');
    assert.equal(pilotProc?.hasHumanCardNote, true);
    assert.equal(demoProc?.hasHumanCardNote, false);

    // Safety-Net : aucun secret canari dans la sortie JSON ou Markdown
    const serialized = JSON.stringify(report) + '\n' + mod.formatAuditMarkdown(report);
    for (const secret of [
      'CANARY_TEST_SECRET_DO_NOT_LEAK',
      'CANARY_TEST_CRED_NO_LEAK',
      'CANARY_TEST_AUTH_NO_LEAK',
      'CANARY_TEST_OAUTH_NO_LEAK',
      'CANARY_TEST_MCP_SECRET',
      'CANARY_TEST_AGY_MCP_SECRET',
      'CANARY_TEST_PRIVATE@example.test',
    ]) {
      assert.equal(serialized.includes(secret), false, `Fuite de secret detectee : ${secret}`);
    }
  });

  await runTest('cli-1: execution CLI en --format json et --format md sans reseau (0 token)', () => {
    const { home, ws } = buildCanaryEnv(tmpDir);
    const outJson = path.join(tmpDir, 'audit.json');
    const res = spawnSync(
      process.execPath,
      [SCRIPT_PATH, '--workspace', ws, '--home', home, '--format', 'json', '--out', outJson],
      { encoding: 'utf8', shell: false, windowsHide: true, timeout: 10000 }
    );
    assert.equal(res.status, 0, res.stderr);
    const parsed = JSON.parse(fs.readFileSync(outJson, 'utf8'));
    assert.ok(parsed.tools.claude && parsed.tools.codex && parsed.tools.antigravity);
    assert.ok(Array.isArray(parsed.processusAudit));

    const md = spawnSync(process.execPath, [SCRIPT_PATH, '--workspace', ws, '--home', home, '--format', 'md'],
      { encoding: 'utf8', windowsHide: true, timeout: 10000 });
    assert.equal(md.status, 0, md.stderr);
    assert.match(md.stdout, /^# Audit mécanique/m);
    assert.match(md.stdout, /^\| Outil \|/m);
    assert.ok(md.stdout.includes(parsed.inputDigest));

    const src = fs.readFileSync(SCRIPT_PATH, 'utf8');
    assert.equal(/\b(?:fetch|https?|net|tls)\s*\(|api\.anthropic\.com|api\.openai\.com/i.test(src), false);
  });

  await runTest('g1-k4: detecte descriptions cassees (<40 car., marqueur YAML nu > ou |, fin , : ; ()', async () => {
    const dir = path.join(tmpDir, 'g1');
    const { home, ws } = buildCanaryEnv(dir);
    writeText(path.join(home, '.claude', 'skills', 'canary-ok-skill', 'SKILL.md'),
      '---\nname: canary-ok-skill\ndescription: "Skill canari valide avec une description claire et suffisamment longue pour declencher proprement."\n---\nCorps.\n');
    writeText(path.join(home, '.claude', 'skills', 'canary-short', 'SKILL.md'),
      '---\nname: canary-short\ndescription: "Trop courte"\n---\nCorps.\n');
    writeText(path.join(home, '.claude', 'skills', 'canary-yaml-bare', 'SKILL.md'),
      '---\nname: canary-yaml-bare\ndescription: >\n---\nCorps.\n');
    writeText(path.join(home, '.claude', 'skills', 'canary-trailing', 'SKILL.md'),
      '---\nname: canary-trailing\ndescription: "Description canari qui se termine malheureusement par une virgule,"\n---\nCorps.\n');

    const mod = await import(pathToFileURL(SCRIPT_PATH).href);
    const report = mod.runContextAudit({ workspace: ws, home });
    const k4 = report.findings.filter((f) => f.code === 'broken-skill-description');
    const msg = k4.map((f) => f.message).join('\n');
    assert.equal(msg.includes('canary-short'), true, 'Doit detecter description < 40 car.');
    assert.equal(msg.includes('canary-yaml-bare'), true, 'Doit detecter marqueur YAML nu >');
    assert.equal(msg.includes('canary-trailing'), true, 'Doit detecter fin , : ; (');
    assert.equal(msg.includes('canary-ok-skill'), false, 'Ne doit pas signaler canary-ok-skill');
  });

  await runTest('g2-r1-r3: detecte doublons exacts intra-file, inter-file et cross-tool sans faux positif sur AGENTS.md partage', async () => {
    const dir = path.join(tmpDir, 'g2');
    const { home, ws } = buildCanaryEnv(dir);
    const sharedSentence = 'Cette phrase canari de gouvernance depasse vingt cinq caracteres sans ambiguite.';
    const sharedWorkspaceOnly = 'Phrase unique du workspace partage entre Codex et Antigravity uniquement.';
    writeText(path.join(home, '.claude', 'CLAUDE.md'),
      `# Titre ignore\n${sharedSentence}\n${sharedSentence}\n`);
    writeText(path.join(home, '.gemini', 'GEMINI.md'),
      `# Titre ignore\n${sharedSentence}\n`);
    writeText(path.join(ws, 'AGENTS.md'),
      `# Regles workspace\n${sharedWorkspaceOnly}\n`);

    const mod = await import(pathToFileURL(SCRIPT_PATH).href);
    assert.equal(typeof mod.sentencesOf, 'function');
    assert.equal(typeof mod.dupClusters, 'function');
    const report = mod.runContextAudit({ workspace: ws, home });
    const dupFindings = report.findings.filter((f) => f.code === 'exact-duplicate-sentence');
    assert.equal(dupFindings.length >= 1, true, 'Doit signaler les doublons exacts');
    assert.equal(
      dupFindings.some((f) => f.message.includes('cross-tool') && f.message.includes('claude') && f.message.includes('antigravity')),
      true,
      'Doit classer cross-tool entre claude et antigravity'
    );
    assert.equal(
      dupFindings.some((f) => f.message.includes('phrase unique du workspace partage')),
      false,
      'Ne doit pas creer de faux positif sur AGENTS.md partage par deux outils'
    );

    // Intra-file et inter-file seuls
    const intra = mod.dupClusters([
      { tool: 'claude', file: 'a.md', text: '# Titre identique\n# Titre identique\nPhrase repetee suffisamment longue pour R1.\nPhrase repetee suffisamment longue pour R1.\n' },
    ]);
    assert.equal(intra.length, 1);
    assert.equal(intra[0].kind, 'intra-file');

    const inter = mod.dupClusters([
      { tool: 'codex', file: 'a.md', text: 'Phrase repetee suffisamment longue entre deux fichiers.\n' },
      { tool: 'codex', file: 'b.md', text: 'Phrase repetee suffisamment longue entre deux fichiers.\n' },
    ]);
    assert.equal(inter.length, 1);
    assert.equal(inter[0].kind, 'inter-file');
  });

  await runTest('g3-k1b-f5: detecte skill citee absente de l outil (K1b) et motif volatile prompt-cache (F5)', async () => {
    const dir = path.join(tmpDir, 'g3');
    const { home, ws } = buildCanaryEnv(dir);
    writeText(path.join(home, '.codex', 'skills', 'canary-only-codex', 'SKILL.md'),
      '---\nname: canary-only-codex\ndescription: "Skill canari presente uniquement dans Codex avec description assez longue."\n---\n');
    writeText(path.join(home, '.claude', 'CLAUDE.md'),
      'Date : 2026-12-01\nTour #42\nUtiliser canary-only-codex ou skills/canary-absent-skill/SKILL.md.\n');

    const mod = await import(pathToFileURL(SCRIPT_PATH).href);
    const report = mod.runContextAudit({ workspace: ws, home });
    const k1b = report.findings.filter((f) => f.code === 'missing-referenced-skill');
    const f5 = report.findings.filter((f) => f.code === 'prompt-cache-volatility');
    assert.equal(
      k1b.some((f) => f.tool === 'claude' && f.message.includes('canary-only-codex')),
      true,
      'K1b doit detecter canary-only-codex citee dans CLAUDE.md mais absente de claude'
    );
    assert.equal(
      k1b.some((f) => f.tool === 'claude' && f.message.includes('canary-absent-skill')),
      true,
      'K1b doit detecter skills/canary-absent-skill/SKILL.md absent'
    );
    assert.equal(
      f5.some(isClaudeRuleFinding),
      true,
      'F5 doit detecter date/compteur volatile dans les 15 premieres lignes de CLAUDE.md'
    );
  });

  await runTest('g4-transparence: bandeau, checksEvaluated complet, input_digest SHA-256 insensible aux secrets', async () => {
    const dir = path.join(tmpDir, 'g4');
    const { home, ws } = buildCanaryEnv(dir);
    const mod = await import(pathToFileURL(SCRIPT_PATH).href);
    const r1 = mod.runContextAudit({ workspace: ws, home });
    assert.match(String(r1.inputDigest || ''), /^[a-f0-9]{64}$/);
    assert.equal(Array.isArray(r1.checksEvaluated), true);
    assert.equal(r1.checksEvaluated.length >= 10, true);
    assert.equal(
      r1.checksEvaluated.some((c) => c.id === 'F5' && c.findingsCount === 0),
      true,
      'Doit lister aussi les controles a 0 anomalie'
    );

    const md = mod.formatAuditMarkdown(r1);
    assert.equal(md.includes('Pistes indicatives'), true);
    assert.equal(md.includes('Contrôles évalués') || md.includes('Controles evalues'), true);
    assert.equal(md.includes(r1.inputDigest), true);

    // Modifier un fichier secret ne doit JAMAIS changer inputDigest
    writeText(path.join(ws, '.env'), 'CANARY_TEST_SECRET_DO_NOT_LEAK=changed999\n');
    const r2 = mod.runContextAudit({ workspace: ws, home });
    assert.equal(r2.inputDigest, r1.inputDigest, 'Un fichier secret ne doit pas entrer dans inputDigest');

    // Modifier une regle lue doit changer inputDigest
    writeText(path.join(home, '.claude', 'CLAUDE.md'), '# Regles Claude\nModification tracee.\n');
    const r3 = mod.runContextAudit({ workspace: ws, home });
    assert.notEqual(r3.inputDigest, r1.inputDigest, 'Modifier une regle doit changer inputDigest');
  });

  await runTest('p6-hardening: K3d detecte .agents/skills desynchronise a taille egale + sentencesOf garde vrais numeros de ligne et saute les blocs code', async () => {
    const dir = path.join(tmpDir, 'p6');
    const { home, ws } = buildCanaryEnv(dir);
    const mod = await import(pathToFileURL(SCRIPT_PATH).href);

    // Copie .agents/ de meme taille exacte mais contenu modifie (A -> B)
    const canonicalText = '---\nname: demo-pilot\ndescription: "Pilote les projets depuis un atelier de demonstration en toute securite."\n---\nRegles de base.\n';
    const mutatedSameLen = canonicalText.replace('Regles de base.', 'Regles de basX.');
    assert.equal(mutatedSameLen.length, canonicalText.length);
    writeText(path.join(ws, 'skills', 'demo-pilot', 'SKILL.md'), canonicalText);
    writeText(path.join(ws, '.agents', 'skills', 'demo-pilot', 'SKILL.md'), mutatedSameLen);

    const report = mod.runContextAudit({ workspace: ws, home });
    assert.equal(
      report.findings.some((f) => f.check === 'K3d' && f.tool === 'antigravity' && f.code === 'stale-workspace-skill-copy'),
      true,
      'K3d doit detecter une desynchro dans .agents/skills/ meme a taille identique'
    );

    // sentencesOf : vrais numeros de ligne apres frontmatter + ignore blocs code ```
    const sample = [
      '---',
      'name: canary-lines',
      'description: "Description canari valide de plus de quarante caracteres."',
      '---',
      '',
      'Premiere vraie phrase de regle qui depasse vingt cinq caracteres.',
      '```js',
      'const duplicatedCodeLine = "Cette ligne de code ne doit jamais etre comptee en prose.";',
      '```',
      'Deuxieme vraie phrase de regle qui depasse vingt cinq caracteres.',
    ].join('\n');
    const sents = mod.sentencesOf(sample);
    assert.equal(sents.length, 2, 'Le bloc de code ``` doit etre ignore');
    assert.equal(sents[0].line, 6, 'Le numero de ligne doit tenir compte du frontmatter YAML');
    assert.equal(sents[1].line, 10);
  });

  // Contre-audit 2bf7c19 (constats 28 et 29).
  await runTest('P2 : un JSON de configuration invalide est signalé illisible, jamais lu comme vide', async () => {
    const { runContextAudit, formatAuditMarkdown } = await import(pathToFileURL(SCRIPT_PATH).href);
    const base = path.join(tmpDir, 'CANARY_TEST_json');
    const home = path.join(base, 'home');
    const ws = path.join(base, 'workspace');
    fs.mkdirSync(ws, { recursive: true });
    const marker = 'CANARY_TEST_json_prive';
    writeText(path.join(home, '.claude', 'settings.json'), `{ "hooks": ${marker}`);
    const report = runContextAudit({ home, workspace: ws });
    const finding = report.findings.find(f => f.code === 'json-unreadable');
    assert.ok(finding, 'un JSON invalide doit produire un constat json-unreadable');
    assert.equal(finding.severity, 'HIGH');
    assert.match(finding.message, /settings\.json/);
    assert.match(formatAuditMarkdown(report), /JSON illisible/);
    assert.ok(!JSON.stringify(report).includes(marker));
    writeText(path.join(home, '.claude', 'settings.json'), '{}');
    assert.ok(!runContextAudit({ home, workspace: ws }).findings.some(f => f.code === 'json-unreadable'), 'témoin : JSON valide');
  });

  await runTest('P2 : credentials.json, clés SSH et secrets.* ne sont jamais lus', async () => {
    const { runContextAudit } = await import(pathToFileURL(SCRIPT_PATH).href);
    const base = path.join(tmpDir, 'CANARY_TEST_secrets');
    const home = path.join(base, 'home');
    const ws = path.join(base, 'workspace');
    fs.mkdirSync(home, { recursive: true });
    const rule = path.join(ws, 'CLAUDE.md');
    const marker = 'CANARY_TEST_secret_prive';
    const targets = ['credentials.json', 'id_rsa', 'id_ed25519', 'secrets.yaml', 'secrets.json', 'service-account-CANARY.json',
      '.git-credentials', '.netrc', '.pgpass'].map(name => path.join(ws, name));
    for (const file of [rule, ...targets]) writeText(file, marker);
    const realpath = fs.realpathSync.native;
    let target;
    const resolution = mock.method(fs.realpathSync, 'native', (p) => realpath(p === rule ? target : p));
    const reads = mock.method(fs, 'readFileSync');
    try {
      for (target of targets) {
        reads.mock.resetCalls();
        const report = runContextAudit({ home, workspace: ws });
        assert.ok(!reads.mock.calls.some(({ arguments: [p] }) => p === target), `${path.basename(target)} lu`);
        assert.ok(report.findings.some(f => f.code === 'read-path-denied'), `${path.basename(target)} non refusé`);
        assert.ok(!JSON.stringify(report).includes(marker));
      }
    } finally {
      reads.mock.restore();
      resolution.mock.restore();
    }
  });
} finally {
  fs.rmSync(tmpDir, { recursive: true, force: true });
}

console.log(`\nResultat : ${passed} passe(s), ${failed} echec(s).`);
if (failed > 0) {
  process.exit(1);
}
