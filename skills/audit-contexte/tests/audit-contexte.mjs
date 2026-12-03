import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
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
      f5.some((f) => f.tool === 'claude' && f.source?.includes('CLAUDE.md') || f.message.includes('CLAUDE.md')),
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
} finally {
  fs.rmSync(tmpDir, { recursive: true, force: true });
}

console.log(`\nResultat : ${passed} passe(s), ${failed} echec(s).`);
if (failed > 0) {
  process.exit(1);
}
