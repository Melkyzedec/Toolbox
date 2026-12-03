/**
 * Audit déterministe (0 token) du contexte envoyé mécaniquement aux modèles
 * dans Claude Code, Codex et Antigravity (règles, skills, MCP, hooks, processus.md).
 *
 * Usage :
 *   node scripts/audit-contexte.mjs
 *   node scripts/audit-contexte.mjs --workspace <dossier> --format json --out <fichier.json>
 */
import { createHash } from 'node:crypto';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { parseToml } from './toml-lite.mjs';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const DEFAULT_WORKSPACE = process.cwd();

const SECRET_FILE_RE = /(?:^\.env(?:\.|$)|\.(?:pem|key|pfx|p12|kdbx)$|vault.*\.sqlite|^\.credentials\.json$|^auth\.json$|^mcp_oauth_tokens\.json$)/i;
const HUMAN_CARD_RE = /carte humaine|doc(?:umentation)? humaine|ne jamais charger en ex[ée]cution|jamais charg[ée]e? en ex[ée]cution|hors ex[ée]cution courante/iu;
const VALUE_FLAGS = { '--workspace': 'workspace', '--home': 'home', '--format': 'format', '--out': 'out' };

const estTokens = (chars) => Math.ceil(chars / 4);

function safeReadText(filePath) {
  const base = path.basename(filePath);
  if (SECRET_FILE_RE.test(base) || /[\\/]\.ssh[\\/]/i.test(filePath)) return null;
  if (!fs.existsSync(filePath)) return null;
  try {
    const st = fs.statSync(filePath);
    return st.isFile() ? fs.readFileSync(filePath, 'utf8').normalize('NFC') : null;
  } catch {
    return null;
  }
}

function safeReadJson(filePath) {
  const text = safeReadText(filePath);
  if (!text) return null;
  try { return JSON.parse(text); } catch { return null; }
}

function safeReadToml(filePath) {
  const text = safeReadText(filePath);
  if (!text) return null;
  try { return parseToml(text); } catch { return null; }
}

function parseFrontmatter(markdown) {
  const match = String(markdown || '').match(/^---\r?\n([\s\S]*?)\r?\n---/);
  if (!match) return {};
  const fm = {};
  const lines = match[1].split(/\r?\n/);
  for (let i = 0; i < lines.length; i += 1) {
    const kv = lines[i].match(/^([A-Za-z0-9_-]+):\s*(.*)$/);
    if (!kv) continue;
    let val = kv[2].trim();
    if (/^[|>][-+]?$/.test(val) && i + 1 < lines.length) {
      const buf = [];
      while (i + 1 < lines.length && /^\s+/.test(lines[i + 1])) {
        buf.push(lines[i += 1].trim());
      }
      val = buf.join(' ');
    }
    fm[kv[1]] = val.replace(/^["']|["']$/g, '');
  }
  return fm;
}

const VOLATILE_HEADER_RE = [
  /\b20\d{2}-\d{2}-\d{2}(?:[T ]\d{2}:\d{2}(?::\d{2})?)?\b/,
  /\b(?:tour|run|iteration|itération|compteur|counter|session|build)\s*[:#]?\s*\d+\b/i,
  /\b(?:dernière\s+mise\s+[àa]\s+jour|mise\s+[àa]\s+jour|updated|generated|horodatage|date)\s*[:=]\s*[^\r\n]*\d/i,
];

export function isBrokenDescription(desc) {
  const t = String(desc || '').replace(/\s+/g, ' ').trim();
  return t.length < 40 || /^[>|][-+]?$/.test(t) || /[,:;(]$/.test(t);
}

export function sentencesOf(text) {
  const out = [];
  const lines = String(text || '').split(/\r?\n/);
  let inFrontmatter = lines.length > 0 && lines[0].trim() === '---';
  let inCodeFence = false;
  lines.forEach((line, idx) => {
    if (inFrontmatter) {
      if (idx > 0 && line.trim() === '---') inFrontmatter = false;
      return;
    }
    if (/^\s*```/.test(line)) {
      inCodeFence = !inCodeFence;
      return;
    }
    if (inCodeFence || /^\s*#/.test(line) || /^\s*\|[\s:-]+\|/.test(line) || !line.trim()) return;
    const body = line.replace(/^\s*(?:[-*+]|\d+[.)])\s+/, '');
    for (const seg of body.split(/(?<=[.!?])\s+(?=[A-ZÀ-ÖØ-Þ`"(*])/)) {
      const norm = seg
        .replace(/[`*]/g, '')
        .replace(/\s+/g, ' ')
        .trim()
        .replace(/[.;:,!]+$/, '')
        .toLowerCase();
      if (norm.length >= 25) out.push({ line: idx + 1, text: seg.trim(), norm });
    }
  });
  return out;
}

export function dupClusters(docs) {
  const map = new Map();
  for (const d of docs || []) {
    for (const s of sentencesOf(d.text)) {
      if (!map.has(s.norm)) map.set(s.norm, []);
      map.get(s.norm).push({
        tools: Array.isArray(d.tools) && d.tools.length ? d.tools : [d.tool],
        file: d.file,
        line: s.line,
        text: s.text,
      });
    }
  }
  const clusters = [];
  for (const [norm, occ] of map) {
    if (occ.length < 2) continue;
    const files = [...new Set(occ.map((o) => o.file))];
    const tools = [...new Set(occ.flatMap((o) => o.tools))].sort();
    const kind = files.length === 1 ? 'intra-file' : tools.length >= 2 ? 'cross-tool' : 'inter-file';
    clusters.push({ norm, kind, tools, files, occ });
  }
  return clusters.sort((a, b) => a.kind.localeCompare(b.kind) || b.occ.length - a.occ.length || a.norm.localeCompare(b.norm));
}

function measureRuleFile(filePath, scope, note = '', textStore = null) {
  const text = safeReadText(filePath);
  if (text === null) return null;
  if (textStore) textStore.set(path.resolve(filePath), text);
  return {
    source: filePath,
    scope,
    chars: text.length,
    estTokens: estTokens(text.length),
    note,
  };
}

function scanSkillsDir(dirPath, origin, textStore = null) {
  if (!fs.existsSync(dirPath)) return [];
  const items = [];
  for (const entry of fs.readdirSync(dirPath, { withFileTypes: true })) {
    if (!entry.isDirectory() || entry.name.startsWith('.')) continue;
    const skillDir = path.join(dirPath, entry.name);
    const skillPath = path.join(skillDir, 'SKILL.md');
    const raw = safeReadText(skillPath);
    if (raw === null) continue;
    if (textStore) textStore.set(path.resolve(skillPath), raw);
    const fm = parseFrontmatter(raw);
    const description = fm.description || '';
    const procPath = path.join(skillDir, 'references', 'processus.md');
    const hasProcFile = fs.existsSync(procPath);
    const procBytes = hasProcFile ? fs.statSync(procPath).size : 0;
    const mentionsProc = /processus\.md/i.test(raw);
    items.push({
      dirName: entry.name,
      name: fm.name || entry.name,
      origin,
      skillPath,
      skillChars: raw.length,
      skillHash: createHash('sha256').update(raw, 'utf8').digest('hex'),
      description,
      descChars: description.length,
      disableModelInvocation: String(fm['disable-model-invocation'] || '').toLowerCase() === 'true',
      hasProcFile,
      procBytes,
      mentionsProc,
      hasHumanCardNote: HUMAN_CARD_RE.test(raw),
    });
  }
  return items;
}

function collectClaude({ workspace, home }, textStore) {
  const rules = [];
  const candidates = [
    [path.join(home, '.claude', 'CLAUDE.md'), 'global'],
    [path.join(workspace, 'CLAUDE.md'), 'workspace'],
    [path.join(workspace, '.claude', 'CLAUDE.md'), 'workspace'],
    [path.join(workspace, 'CLAUDE.local.md'), 'workspace-local'],
  ];
  for (const [p, scope] of candidates) {
    const r = measureRuleFile(p, scope, '', textStore);
    if (r) rules.push(r);
  }

  const settings = safeReadJson(path.join(home, '.claude', 'settings.json')) || {};
  const autoEnv = settings.autoMode?.environment;
  if (Array.isArray(autoEnv) && autoEnv.length > 0) {
    const joined = autoEnv.join('\n');
    const foreignMatch = joined.match(/([A-Za-z]:\\[^\r\n)"']+)/);
    const autoSource = path.join(home, '.claude', 'settings.json') + '#autoMode.environment';
    if (textStore) textStore.set(autoSource, joined);
    rules.push({
      source: autoSource,
      scope: 'global-automode',
      chars: joined.length,
      estTokens: estTokens(joined.length),
      note: foreignMatch ? `Chemin cible détecté : ${foreignMatch[1]}` : '',
    });
  }

  const skills = [
    ...scanSkillsDir(path.join(home, '.claude', 'skills'), 'global-claude', textStore),
  ];
  const commands = [];
  const cmdDir = path.join(workspace, '.claude', 'commands');
  if (fs.existsSync(cmdDir)) {
    for (const f of fs.readdirSync(cmdDir)) {
      if (!f.endsWith('.md')) continue;
      const text = safeReadText(path.join(cmdDir, f));
      if (text !== null) {
        commands.push({ name: f.replace(/\.md$/, ''), chars: text.length, path: path.join(cmdDir, f) });
      }
    }
  }

  // Claude synced bucket (Desktop/web synced skills)
  let syncedCount = 0;
  const syncedRoot = path.join(home, '.claude', 'skills', 'synced');
  if (fs.existsSync(syncedRoot)) {
    for (const b of fs.readdirSync(syncedRoot, { withFileTypes: true })) {
      if (b.isDirectory()) {
        syncedCount += fs.readdirSync(path.join(syncedRoot, b.name)).length;
      }
    }
  }

  // MCP (noms et portée uniquement, jamais les secrets/env)
  const claudeJson = safeReadJson(path.join(home, '.claude.json')) || {};
  const mcp = [];
  for (const name of Object.keys(claudeJson.mcpServers || {})) {
    mcp.push({ name, scope: 'global' });
  }
  const wsNorm = path.resolve(workspace).replace(/\\/g, '/').toLowerCase();
  for (const [projKey, projCfg] of Object.entries(claudeJson.projects || {})) {
    if (projKey.replace(/\\/g, '/').toLowerCase() !== wsNorm) continue;
    const disabled = new Set(projCfg.disabledMcpServers || []);
    for (const name of Object.keys(projCfg.mcpServers || {})) {
      if (!disabled.has(name)) mcp.push({ name, scope: 'workspace' });
    }
  }
  const wsMcp = safeReadJson(path.join(workspace, '.mcp.json'));
  for (const name of Object.keys(wsMcp?.mcpServers || {})) {
    mcp.push({ name, scope: 'workspace-.mcp.json' });
  }

  const hooks = [];
  for (const [event, entries] of Object.entries(settings.hooks || {})) {
    for (const entry of Array.isArray(entries) ? entries : []) {
      for (const h of Array.isArray(entry.hooks) ? entry.hooks : []) {
        hooks.push({ event, matcher: entry.matcher || '*', target: path.basename(h.args?.[0] || h.command || 'cmd') });
      }
    }
  }

  const enabledPlugins = Object.entries(settings.enabledPlugins || {})
    .filter(([, on]) => Boolean(on))
    .map(([name]) => name);

  return {
    rules,
    skills,
    commands,
    syncedSkillsCount: syncedCount,
    mcp,
    hooks,
    enabledPlugins,
    agentsMdIgnoredNote: fs.existsSync(path.join(workspace, 'AGENTS.md')) && !fs.existsSync(path.join(workspace, 'CLAUDE.md')),
  };
}

function collectCodex({ workspace, home }, textStore) {
  const rules = [];
  for (const [p, scope] of [
    [path.join(home, '.codex', 'AGENTS.md'), 'global'],
    [path.join(workspace, 'AGENTS.md'), 'workspace'],
    [path.join(workspace, 'AGENTS.override.md'), 'workspace-override'],
  ]) {
    const r = measureRuleFile(p, scope, '', textStore);
    if (r) rules.push(r);
  }

  const skills = [
    ...scanSkillsDir(path.join(workspace, '.codex', 'skills'), 'workspace-codex', textStore),
    ...scanSkillsDir(path.join(home, '.codex', 'skills'), 'global-codex', textStore),
    ...scanSkillsDir(path.join(home, '.codex', 'skills', '.system'), 'codex-system', textStore),
  ];

  const cfg = safeReadToml(path.join(home, '.codex', 'config.toml')) || {};
  const mcp = [];
  for (const [name, def] of Object.entries(cfg.mcp_servers || {})) {
    if (def && def.enabled === false) continue;
    mcp.push({ name, scope: 'global-config.toml' });
  }

  const enabledPlugins = [];
  const pluginSkills = [];
  const cacheBase = path.join(home, '.codex', 'plugins', 'cache');
  for (const [key, def] of Object.entries(cfg.plugins || {})) {
    if (!def || def.enabled !== true) continue;
    enabledPlugins.push(key);
    const [plg, mkt] = key.split('@');
    const pDir = plg && mkt ? path.join(cacheBase, mkt, plg) : null;
    if (pDir && fs.existsSync(pDir)) {
      const vers = fs.readdirSync(pDir).sort().at(-1);
      if (vers) {
        const sDir = path.join(pDir, vers, 'skills');
        pluginSkills.push(...scanSkillsDir(sDir, `plugin:${key}`, textStore));
      }
    }
  }

  const hooks = [];
  for (const [event, list] of Object.entries(cfg.hooks || {})) {
    if (!Array.isArray(list)) continue;
    for (const entry of list) {
      for (const h of Array.isArray(entry.hooks) ? entry.hooks : []) {
        const cmd = String(h.command || '');
        const script = cmd.match(/([A-Za-z0-9_.-]+\.(?:mjs|js|ps1|py))/)?.[1] || cmd.split(/\s+/)[0];
        hooks.push({ event, matcher: entry.matcher || '*', target: script });
      }
    }
  }

  return { rules, skills, pluginSkills, mcp, hooks, enabledPlugins };
}

function collectAntigravity({ workspace, home }, textStore) {
  const rules = [];
  for (const [p, scope] of [
    [path.join(home, '.gemini', 'GEMINI.md'), 'global'],
    [path.join(workspace, 'AGENTS.md'), 'workspace'],
    [path.join(workspace, 'GEMINI.md'), 'workspace'],
  ]) {
    const r = measureRuleFile(p, scope, '', textStore);
    if (r) rules.push(r);
  }

  const skills = [
    ...scanSkillsDir(path.join(workspace, '.agents', 'skills'), 'workspace-agents', textStore),
    ...scanSkillsDir(path.join(home, '.gemini', 'config', 'skills'), 'global-antigravity', textStore),
    ...scanSkillsDir(path.join(home, '.gemini', 'antigravity', 'builtin', 'skills'), 'antigravity-builtin', textStore),
  ];

  const cfg = safeReadJson(path.join(home, '.gemini', 'config', 'config.json')) || {};
  const pluginsDir = path.join(home, '.gemini', 'config', 'plugins');
  const enabledPlugins = [];
  const pluginSkills = [];
  if (fs.existsSync(pluginsDir)) {
    for (const name of fs.readdirSync(pluginsDir)) {
      const pDir = path.join(pluginsDir, name);
      if (!fs.statSync(pDir).isDirectory()) continue;
      const pJson = safeReadJson(path.join(pDir, 'plugin.json')) || {};
      const entry = cfg.plugins?.[name];
      const enabled = entry?.enabled !== undefined ? Boolean(entry.enabled) : !pJson.disabled;
      if (!enabled) continue;
      enabledPlugins.push(name);
      const rDir = path.join(pDir, 'rules');
      if (fs.existsSync(rDir)) {
        for (const rf of fs.readdirSync(rDir)) {
          if (!rf.endsWith('.md')) continue;
          const r = measureRuleFile(path.join(rDir, rf), `plugin:${name}`, `Règle de plugin chargée globalement`, textStore);
          if (r) rules.push(r);
        }
      }
      pluginSkills.push(...scanSkillsDir(path.join(pDir, 'skills'), `plugin:${name}`, textStore));
    }
  }

  const mcpCfg = safeReadJson(path.join(home, '.gemini', 'config', 'mcp_config.json')) || {};
  const mcpDir = path.join(home, '.gemini', 'antigravity', 'mcp');
  const mcp = [];
  for (const [name, def] of Object.entries(mcpCfg.mcpServers || {})) {
    if (def?.disabled) continue;
    const schemaDir = path.join(mcpDir, name);
    const toolCount = fs.existsSync(schemaDir)
      ? fs.readdirSync(schemaDir).filter((f) => f.endsWith('.json') && f !== 'instructions.md').length
      : null;
    mcp.push({ name, scope: 'global-mcp_config.json', toolCount });
  }

  const hooksJson = safeReadJson(path.join(home, '.gemini', 'config', 'hooks.json')) || {};
  const hooks = [];
  for (const [group, events] of Object.entries(hooksJson)) {
    if (!events || typeof events !== 'object') continue;
    for (const [event, list] of Object.entries(events)) {
      for (const item of Array.isArray(list) ? list : []) {
        const listHooks = Array.isArray(item.hooks) ? item.hooks : [item];
        for (const h of listHooks) {
          const cmd = String(h.command || '');
          const script = cmd.match(/([A-Za-z0-9_.-]+\.(?:mjs|js|ps1|py))/)?.[1] || group;
          hooks.push({ event, group, target: script });
        }
      }
    }
  }

  return { rules, skills, pluginSkills, mcp, hooks, enabledPlugins };
}

function summarizeTool(data) {
  const rulesChars = data.rules.reduce((s, r) => s + r.chars, 0);
  const allSkills = [...data.skills, ...(data.pluginSkills || [])];
  const descChars = allSkills.reduce((s, sk) => s + sk.descChars, 0);
  return {
    rulesChars,
    rulesEstTokens: estTokens(rulesChars),
    skillsCount: allSkills.length,
    skillDescChars: descChars,
    skillDescEstTokens: estTokens(descChars),
    baselineChars: rulesChars + descChars,
    baselineEstTokens: estTokens(rulesChars + descChars),
  };
}

const escapeRe = (s) => String(s).replace(/[.*+?^${}()|[\]\\]/g, '\\$&');

function computeInputDigest({ textStore, claude, codex, antigravity }) {
  const hash = createHash('sha256');
  const keys = [...textStore.keys()].sort();
  for (const k of keys) {
    hash.update(k);
    hash.update('\0');
    hash.update(textStore.get(k));
    hash.update('\0');
  }
  const meta = {
    claude: { mcp: claude.mcp.map((m) => m.name).sort(), plugins: [...claude.enabledPlugins].sort() },
    codex: { mcp: codex.mcp.map((m) => m.name).sort(), plugins: [...codex.enabledPlugins].sort() },
    antigravity: { mcp: antigravity.mcp.map((m) => m.name).sort(), plugins: [...antigravity.enabledPlugins].sort() },
  };
  hash.update(JSON.stringify(meta));
  return hash.digest('hex');
}

function buildFindings({ workspace, claude, codex, antigravity, processusAudit, canonicalSkills, textStore }) {
  const findings = [];
  const stats = {
    F1: { evaluatedCount: 0, maxMeasured: 0 },
    F2: { evaluatedCount: 0, maxMeasured: 0 },
    F5: { evaluatedCount: 0, maxMeasured: 0 },
    R1: { evaluatedCount: 0, maxMeasured: 0 },
    R2: { evaluatedCount: 0, maxMeasured: 0 },
    R3: { evaluatedCount: 0, maxMeasured: 0 },
    K1b: { evaluatedCount: 0, maxMeasured: 0 },
    K3a: { evaluatedCount: 0, maxMeasured: 0 },
    K3b: { evaluatedCount: 0, maxMeasured: 0 },
    K3c: { evaluatedCount: 0, maxMeasured: 0 },
    K3d: { evaluatedCount: 0, maxMeasured: 0 },
    K4: { evaluatedCount: 0, maxMeasured: 0 },
    M1: { evaluatedCount: 0, maxMeasured: 0 },
    P1: { evaluatedCount: processusAudit.length, maxMeasured: 0 },
  };

  for (const r of antigravity.rules) {
    stats.F1.evaluatedCount += 1;
    if (r.scope.startsWith('plugin:')) {
      stats.F1.maxMeasured = Math.max(stats.F1.maxMeasured, r.chars);
      findings.push({
        check: 'F1',
        severity: 'HIGH',
        tool: 'antigravity',
        code: 'global-plugin-rule-injection',
        message: `${r.scope} injecte ${r.chars} car. (~${r.estTokens} tok.) à chaque tour dans tous les dépôts (${r.source}).`,
      });
    }
  }

  const autoMode = claude.rules.find((r) => r.scope === 'global-automode');
  stats.F2.evaluatedCount = 1;
  if (autoMode && autoMode.note) {
    stats.F2.maxMeasured = autoMode.chars;
    findings.push({
      check: 'F2',
      severity: 'MEDIUM',
      tool: 'claude',
      code: 'stale-automode-environment',
      message: `settings.json > autoMode.environment (${autoMode.chars} car.) référence un autre dossier (${autoMode.note}).`,
    });
  }

  // F5 — Stabilité du prompt-cache (motifs dynamiques dans les 15 premières lignes des règles)
  const seenVolatile = new Set();
  for (const [toolName, toolData] of [['claude', claude], ['codex', codex], ['antigravity', antigravity]]) {
    for (const r of toolData.rules) {
      stats.F5.evaluatedCount += 1;
      const text = textStore.get(path.resolve(r.source)) ?? textStore.get(r.source) ?? '';
      const first15 = text.split(/\r?\n/).slice(0, 15).join('\n');
      const hit = VOLATILE_HEADER_RE.map((re) => first15.match(re)?.[0]).find(Boolean);
      const dedupKey = `${toolName}::${r.source}`;
      if (hit && !seenVolatile.has(dedupKey)) {
        seenVolatile.add(dedupKey);
        stats.F5.maxMeasured += 1;
        findings.push({
          check: 'F5',
          severity: 'MEDIUM',
          tool: toolName,
          source: r.source,
          code: 'prompt-cache-volatility',
          message: `Motif dynamique en tête de ${path.basename(r.source)} (« ${hit} ») susceptible de casser le prompt-cache (${r.source}).`,
        });
      }
    }
  }

  // R1–R3 — Phrases dupliquées exactes sur règles toujours injectées et SKILL.md canoniques
  const uniqueRuleDocs = new Map();
  for (const [toolName, toolData] of [['claude', claude], ['codex', codex], ['antigravity', antigravity]]) {
    for (const r of toolData.rules) {
      const key = r.source.includes('#') ? r.source : path.resolve(r.source);
      const text = textStore.get(key) ?? '';
      if (!text) continue;
      if (!uniqueRuleDocs.has(key)) {
        uniqueRuleDocs.set(key, { file: key, tools: new Set([toolName]), text });
      } else {
        uniqueRuleDocs.get(key).tools.add(toolName);
      }
    }
  }
  const dupDocs = [...uniqueRuleDocs.values()].map((d) => ({ file: d.file, tools: [...d.tools], text: d.text }));
  for (const cs of canonicalSkills) {
    const key = path.resolve(cs.skillPath);
    const text = textStore.get(key) ?? '';
    if (text) dupDocs.push({ file: key, tools: ['canonical'], text });
  }
  const clusters = dupClusters(dupDocs);
  stats.R1.evaluatedCount = dupDocs.length;
  stats.R2.evaluatedCount = dupDocs.length;
  stats.R3.evaluatedCount = dupDocs.length;
  for (const cl of clusters) {
    const checkId = cl.kind === 'intra-file' ? 'R1' : cl.kind === 'inter-file' ? 'R2' : 'R3';
    stats[checkId].maxMeasured = Math.max(stats[checkId].maxMeasured, cl.occ.length);
    const excerpt = cl.occ[0].text.slice(0, 72) + (cl.occ[0].text.length > 72 ? '…' : '');
    const locs = cl.occ.slice(0, 3).map((o) => `${path.basename(o.file)}:L${o.line}`).join(', ');
    findings.push({
      check: checkId,
      severity: cl.kind === 'intra-file' ? 'MEDIUM' : 'LOW',
      tool: cl.tools.join('+'),
      code: 'exact-duplicate-sentence',
      message: `Doublon exact (${cl.kind}, ${cl.occ.length}x · ${cl.tools.join(', ')}) dans ${locs} : « ${excerpt} ».`,
    });
  }

  // Doublons de descriptions, doublons de noms, et K4 (descriptions cassées)
  for (const [toolName, list] of [
    ['antigravity', [...antigravity.skills, ...antigravity.pluginSkills]],
    ['codex', [...codex.skills, ...codex.pluginSkills]],
    ['claude', claude.skills],
  ]) {
    const byDesc = new Map();
    for (const s of list) {
      stats.K4.evaluatedCount += 1;
      if (isBrokenDescription(s.description)) {
        stats.K4.maxMeasured += 1;
        findings.push({
          check: 'K4',
          severity: s.origin.startsWith('plugin:') ? 'LOW' : 'MEDIUM',
          tool: toolName,
          code: 'broken-skill-description',
          message: `Description cassée pour '${s.name}' (${s.origin}, ${s.descChars} car.) : "${String(s.description || '').slice(0, 50)}".`,
        });
      }
      stats.K3a.evaluatedCount += 1;
      if (!s.description) continue;
      const arr = byDesc.get(s.description) ?? [];
      arr.push(`${s.name} (${s.origin})`);
      byDesc.set(s.description, arr);
    }
    for (const [, names] of byDesc) {
      if (names.length > 1) {
        stats.K3a.maxMeasured = Math.max(stats.K3a.maxMeasured, names.length);
        findings.push({
          check: 'K3a',
          severity: 'MEDIUM',
          tool: toolName,
          code: 'duplicate-skill-description',
          message: `Description dupliquée dans ${toolName} : ${names.join(' == ')}.`,
        });
      }
    }

    // Doublons de nom entre local et global
    const byName = new Map();
    for (const s of list) {
      stats.K3b.evaluatedCount += 1;
      const arr = byName.get(s.name) ?? [];
      arr.push(s);
      byName.set(s.name, arr);
    }
    for (const [name, copies] of byName) {
      if (copies.length > 1) {
        const hashes = [...new Set(copies.map((c) => c.skillHash || String(c.skillChars)))];
        stats.K3b.maxMeasured = Math.max(stats.K3b.maxMeasured, copies.length);
        findings.push({
          check: 'K3b',
          severity: hashes.length > 1 ? 'HIGH' : 'MEDIUM',
          tool: toolName,
          code: hashes.length > 1 ? 'desynced-duplicate-skill' : 'duplicate-skill-name',
          message: hashes.length > 1
            ? `Skill '${name}' désynchronisée dans ${toolName} : ${copies.map((c) => `${c.origin}=${c.skillChars}c`).join(', ')}.`
            : `Skill '${name}' chargée en double dans ${toolName} (${copies.map((c) => c.origin).join(' + ')}).`,
        });
      }
    }
  }

  // K1b — Skill à tirets citée dans les règles toujours injectées mais absente de l'outil
  const allKnownHyphenSkills = new Set();
  for (const s of [
    ...canonicalSkills,
    ...claude.skills,
    ...codex.skills,
    ...codex.pluginSkills,
    ...antigravity.skills,
    ...antigravity.pluginSkills,
  ]) {
    for (const id of [s.name, s.dirName]) {
      if (id && id.includes('-') && id.length >= 6) allKnownHyphenSkills.add(id);
    }
  }
  for (const [toolName, toolData] of [['claude', claude], ['codex', codex], ['antigravity', antigravity]]) {
    const resolvedIds = new Set();
    for (const s of [...toolData.skills, ...(toolData.pluginSkills || [])]) {
      if (s.name) resolvedIds.add(s.name);
      if (s.dirName) resolvedIds.add(s.dirName);
    }
    for (const cmd of toolData.commands || []) {
      resolvedIds.add(cmd.name);
    }

    const missingHits = new Map();
    for (const r of toolData.rules) {
      stats.K1b.evaluatedCount += 1;
      const text = textStore.get(path.resolve(r.source)) ?? textStore.get(r.source) ?? '';
      for (const m of text.matchAll(/skills\/([a-z0-9][a-z0-9-]{4,})\/SKILL\.md/gi)) {
        const slug = m[1];
        if (!resolvedIds.has(slug)) missingHits.set(slug, path.basename(r.source));
      }
      for (const id of allKnownHyphenSkills) {
        if (resolvedIds.has(id)) continue;
        const re = new RegExp(`(?<![\\w-])${escapeRe(id)}(?![\\w-]|\\.(?:md|mjs|js|ps1|py|json|toml|sqlite))`, 'i');
        if (re.test(text)) missingHits.set(id, path.basename(r.source));
      }
    }
    for (const [skillId, srcName] of missingHits) {
      stats.K1b.maxMeasured += 1;
      findings.push({
        check: 'K1b',
        severity: 'MEDIUM',
        tool: toolName,
        code: 'missing-referenced-skill',
        message: `Skill '${skillId}' citée dans ${srcName} mais absente/inactive dans ${toolName}.`,
      });
    }
  }

  // Skills globales lourdes hors périmètre (GameDev dans Codex, MCP externes globaux)
  const gamedevCodex = codex.skills.filter((s) => s.origin === 'global-codex' && /(?:2d|sprite|map|media)/i.test(s.name));
  stats.K3c.evaluatedCount = codex.skills.filter((s) => s.origin === 'global-codex').length;
  if (gamedevCodex.length > 0) {
    const chars = gamedevCodex.reduce((sum, s) => sum + s.descChars, 0);
    stats.K3c.maxMeasured = chars;
    findings.push({
      check: 'K3c',
      severity: 'MEDIUM',
      tool: 'codex',
      code: 'off-topic-global-skills',
      message: `${gamedevCodex.length} skills GameDev globales dans ~/.codex/skills (${chars} car. de descriptions injectés partout) : ${gamedevCodex.map((s) => s.name).join(', ')}.`,
    });
  }

  for (const [toolName, mcpList] of [['codex', codex.mcp], ['antigravity', antigravity.mcp]]) {
    stats.M1.evaluatedCount += mcpList.length;
    const ext = mcpList.filter((m) => ['buffer', 'file-transfer'].includes(m.name));
    if (ext.length > 0) {
      stats.M1.maxMeasured += ext.length;
      findings.push({
        check: 'M1',
        severity: 'MEDIUM',
        tool: toolName,
        code: 'global-mcp-always-active',
        message: `MCP externes actifs globalement dans ${toolName} : ${ext.map((m) => m.name + (m.toolCount ? ` (${m.toolCount} schémas)` : '')).join(', ')}.`,
      });
    }
  }

  const missingNote = processusAudit.filter((p) => !p.hasHumanCardNote);
  stats.P1.maxMeasured = missingNote.length;
  if (missingNote.length > 0) {
    findings.push({
      check: 'P1',
      severity: 'HIGH',
      tool: 'all',
      code: 'missing-processus-human-card-note',
      message: `${missingNote.length} entrée(s) SKILL.md liées à references/processus.md sans mention explicite « carte humaine / ne jamais charger en exécution courante » : ${missingNote.slice(0, 6).map((p) => `${p.origin}:${p.skillName}`).join(', ')}${missingNote.length > 6 ? '…' : ''}.`,
    });
  }

  // Vérification référence workspace skills/ vs .codex/skills/ et .agents/skills/ (SHA-256)
  for (const cs of canonicalSkills) {
    for (const [toolName, origin, folder, list] of [
      ['codex', 'workspace-codex', '.codex', codex.skills],
      ['antigravity', 'workspace-agents', '.agents', antigravity.skills],
    ]) {
      for (const copy of list.filter((s) => s.origin === origin && s.name === cs.name)) {
        stats.K3d.evaluatedCount += 1;
        if (copy.skillHash !== cs.skillHash) {
          stats.K3d.maxMeasured = Math.max(stats.K3d.maxMeasured, Math.max(1, Math.abs(copy.skillChars - cs.skillChars)));
          findings.push({
            check: 'K3d',
            severity: 'HIGH',
            tool: toolName,
            code: 'stale-workspace-skill-copy',
            message: `Copie obsolète dans ${folder}/skills/${copy.dirName} (${copy.skillChars}c vs canonique ${cs.skillChars}c).`,
          });
        }
      }
    }
  }

  const CHECK_LABELS = {
    F1: ['global-plugin-rule-injection', 'Règles de plugin chargées globalement'],
    F2: ['stale-automode-environment', 'Contexte autoMode pointant vers un autre dépôt'],
    F5: ['prompt-cache-volatility', 'Motif dynamique en tête de règle (prompt-cache)'],
    R1: ['exact-duplicate-sentence:intra-file', 'Doublons de phrases intra-fichier'],
    R2: ['exact-duplicate-sentence:inter-file', 'Doublons de phrases inter-fichiers'],
    R3: ['exact-duplicate-sentence:cross-tool', 'Doublons de phrases inter-outils'],
    K1b: ['missing-referenced-skill', 'Skill à tirets citée en règle mais absente'],
    K3a: ['duplicate-skill-description', 'Descriptions de skills dupliquées'],
    K3b: ['duplicate-or-desynced-skill-name', 'Skills chargées en double ou désynchronisées'],
    K3c: ['off-topic-global-skills', 'Skills globales hors périmètre (GameDev)'],
    K3d: ['stale-workspace-skill-copy', 'Copie workspace désynchronisée vs canonique'],
    K4: ['broken-skill-description', 'Description YAML cassée ou < 40 car.'],
    M1: ['global-mcp-always-active', 'MCP externes actifs globalement'],
    P1: ['missing-processus-human-card-note', 'Mention « carte humaine » manquante'],
  };

  const checksEvaluated = Object.entries(CHECK_LABELS).map(([id, [code, label]]) => {
    const findingsCount = findings.filter((f) => f.check === id).length;
    return {
      id,
      code,
      label,
      evaluatedCount: stats[id].evaluatedCount,
      findingsCount,
      maxMeasured: stats[id].maxMeasured,
      status: findingsCount === 0 ? 'ok' : 'alerte',
    };
  });

  return { findings, checksEvaluated };
}

export function runContextAudit({ workspace = DEFAULT_WORKSPACE, home = os.homedir() } = {}) {
  const resolvedWs = path.resolve(workspace);
  const resolvedHome = path.resolve(home);
  const textStore = new Map();
  const claude = collectClaude({ workspace: resolvedWs, home: resolvedHome }, textStore);
  const codex = collectCodex({ workspace: resolvedWs, home: resolvedHome }, textStore);
  const antigravity = collectAntigravity({ workspace: resolvedWs, home: resolvedHome }, textStore);

  const canonicalSkills = scanSkillsDir(path.join(resolvedWs, 'skills'), 'workspace-canonical', textStore);
  const allSkillEntries = [
    ...canonicalSkills,
    ...claude.skills,
    ...codex.skills,
    ...antigravity.skills,
  ];
  const processusAudit = allSkillEntries
    .filter((s) => s.hasProcFile || s.mentionsProc)
    .map((s) => ({
      origin: s.origin,
      skillName: s.dirName,
      skillPath: s.skillPath,
      procBytes: s.procBytes,
      mentionsProc: s.mentionsProc,
      hasHumanCardNote: s.hasHumanCardNote,
    }));

  const summary = {
    claude: summarizeTool(claude),
    codex: summarizeTool(codex),
    antigravity: summarizeTool(antigravity),
  };
  const { findings, checksEvaluated } = buildFindings({
    workspace: resolvedWs,
    claude,
    codex,
    antigravity,
    processusAudit,
    canonicalSkills,
    textStore,
  });
  const inputDigest = computeInputDigest({ textStore, claude, codex, antigravity });

  return {
    generatedAt: new Date().toISOString(),
    workspace: resolvedWs,
    inputDigest,
    summary,
    tools: { claude, codex, antigravity },
    processusAudit,
    checksEvaluated,
    findings,
  };
}

export function formatAuditMarkdown(report) {
  const lines = [
    '# Audit mécanique du contexte injecté (0 token)',
    '',
    '> **Pistes indicatives — vérifier avant d\'agir.**',
    '',
    `- **Date :** ${report.generatedAt}`,
    `- **Dépôt :** \`${report.workspace}\``,
    `- **Empreinte des entrées (\`input_digest\`) :** \`${report.inputDigest}\``,
    '',
    '## 1. Synthèse par outil (base fixe mesurée sur disque)',
    '',
    '| Outil | Règles (car. / ~tok) | Skills actives | Descriptions (car. / ~tok) | Total base (car. / ~tok) | MCP actifs | Hooks |',
    '| --- | --- | --- | --- | --- | --- | --- |',
  ];

  for (const name of ['claude', 'codex', 'antigravity']) {
    const s = report.summary[name];
    const t = report.tools[name];
    lines.push(
      `| ${name} | ${s.rulesChars} / ~${s.rulesEstTokens} | ${s.skillsCount} | ${s.skillDescChars} / ~${s.skillDescEstTokens} | ${s.baselineChars} / ~${s.baselineEstTokens} | ${t.mcp.length} | ${t.hooks.length} |`
    );
  }

  lines.push('', '## 2. Anomalies & coupes proposées', '');
  if (report.findings.length === 0) {
    lines.push('- Aucune anomalie détectée.');
  } else {
    for (const f of report.findings) {
      lines.push(`- **[${f.severity}] (${f.tool} · \`${f.code}\`)** ${f.message}`);
    }
  }

  lines.push('', '## 3. Détail des règles toujours injectées', '');
  for (const name of ['claude', 'codex', 'antigravity']) {
    lines.push(`### ${name}`);
    for (const r of report.tools[name].rules) {
      lines.push(`- \`${r.scope}\` — \`${r.source}\` : ${r.chars} car. (~${r.estTokens} tok.)${r.note ? ` — *${r.note}*` : ''}`);
    }
    if (name === 'claude' && report.tools.claude.agentsMdIgnoredNote) {
      lines.push('- *Note : `AGENTS.md` est présent à la racine sans `CLAUDE.md` (Claude Code ne charge pas `AGENTS.md` d’office).*');
    }
    lines.push('');
  }

  lines.push('## 4. Plugins, MCP et hooks actifs', '');
  for (const name of ['claude', 'codex', 'antigravity']) {
    const t = report.tools[name];
    const pluginList = t.enabledPlugins?.length ? t.enabledPlugins.join(', ') : 'aucun';
    const mcpList = t.mcp.length
      ? t.mcp.map((m) => (m.toolCount ? `${m.name} (${m.toolCount} schémas)` : m.name)).join(', ')
      : 'aucun';
    const hookList = t.hooks.length
      ? t.hooks.map((h) => `${h.event}:${h.target}`).join(', ')
      : 'aucun';
    const extra = name === 'claude' && t.syncedSkillsCount ? ` · skills synced Desktop: ${t.syncedSkillsCount}` : '';
    lines.push(`- **${name}** — Plugins: ${pluginList} | MCP: ${mcpList} | Hooks: ${hookList}${extra}`);
  }

  lines.push('', '## 5. Audit `references/processus.md` (« carte humaine »)', '');
  lines.push('| Origine | Skill | `processus.md` (octets) | Lié dans `SKILL.md` | Mention « carte humaine » |');
  lines.push('| --- | --- | --- | --- | --- |');
  for (const p of report.processusAudit) {
    lines.push(`| ${p.origin} | ${p.skillName} | ${p.procBytes} | ${p.mentionsProc ? 'oui' : 'non'} | ${p.hasHumanCardNote ? 'oui' : 'non'} |`);
  }

  lines.push('', '## 6. Contrôles évalués', '');
  lines.push('| ID | Code | Contrôle | Éléments | Alertes | Max mesuré | Statut |');
  lines.push('| --- | --- | --- | --- | --- | --- | --- |');
  for (const c of report.checksEvaluated || []) {
    lines.push(`| ${c.id} | \`${c.code}\` | ${c.label} | ${c.evaluatedCount} | ${c.findingsCount} | ${c.maxMeasured} | ${c.status} |`);
  }

  return `${lines.join('\n')}\n`;
}

export function parseArgs(argv = process.argv.slice(2)) {
  const opts = { workspace: DEFAULT_WORKSPACE, home: os.homedir(), format: 'md', out: null };
  for (let i = 0; i < argv.length; i += 1) {
    const flag = argv[i];
    if (!Object.hasOwn(VALUE_FLAGS, flag)) throw new Error(`Option inconnue : ${flag}`);
    const val = argv[i += 1];
    if (!val || val.startsWith('--')) throw new Error(`Valeur manquante pour ${flag}`);
    opts[VALUE_FLAGS[flag]] = val;
  }
  if (!['md', 'json'].includes(opts.format)) throw new Error('--format doit valoir md ou json');
  opts.workspace = path.resolve(opts.workspace);
  opts.home = path.resolve(opts.home);
  if (opts.out) {
    const base = path.basename(opts.out);
    if (SECRET_FILE_RE.test(base) || /[\\/]\.git[\\/]/i.test(path.resolve(opts.out))) {
      throw new Error(`Chemin --out refusé : ${opts.out}`);
    }
    opts.out = path.resolve(opts.out);
  }
  return opts;
}

if (process.argv[1] && path.resolve(process.argv[1]) === __filename) {
  const opts = parseArgs();
  const report = runContextAudit({ workspace: opts.workspace, home: opts.home });
  const output = opts.format === 'json' ? `${JSON.stringify(report, null, 2)}\n` : formatAuditMarkdown(report);
  if (opts.out) {
    fs.mkdirSync(path.dirname(opts.out), { recursive: true });
    fs.writeFileSync(opts.out, output, 'utf8');
    process.stdout.write(`Audit écrit dans ${opts.out}\n`);
  } else {
    process.stdout.write(output);
  }
}
