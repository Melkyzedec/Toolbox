/**
 * Audit déterministe (0 token) du contexte envoyé mécaniquement aux modèles
 * dans Claude Code, Codex et Antigravity (règles, skills, MCP, hooks, processus.md).
 *
 * Usage :
 *   node scripts/audit-contexte.mjs
 *   node scripts/audit-contexte.mjs --workspace <dossier> --format json --out <fichier.json>
 */
import { createHash, randomUUID } from 'node:crypto';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { parseToml } from './toml-lite.mjs';

const DEFAULT_WORKSPACE = process.cwd();
const MASKED = '[masqué]';
const KNOWN_LIMITS = [
  'Claude Code 2.1.336 (aide intégrée et schémas de configuration). Au niveau du projet, AGENTS.md sert de repli par défaut. La mesure couvre le dossier audité et les réglages instructionFiles locaux. Les imports, les dossiers parents et les politiques administrées ne sont pas reconstitués.',
  'Claude Code. Le registre installed_plugins.json v2 désigne la copie installée. Seuls les plugins explicitement activés et leur dossier skills standard dans le cache sont inventoriés. Les chemins personnalisés du manifeste et les installations externes ne sont pas mesurés. Les skills réservées à une invocation manuelle restent dans l’inventaire et leur description est exclue du total.',
  'Claude Code. Le contenu de MEMORY.md est hors mesure. Le plafond de 200 lignes comme limite unique de chargement n’a pas été confirmé hors ligne. autoMode.environment concerne le classifieur du mode automatique. Sa taille est affichée séparément de la base estimée.',
  'Codex CLI 0.173.0 (découverte des instructions et des skills dans la distribution). Le premier fichier non vide entre AGENTS.override.md et AGENTS.md est retenu par dossier. Les skills .agents/skills sont recherchées dans le profil et le projet audité. Les niveaux intermédiaires et noms de repli personnalisés ne sont pas parcourus.',
  'Antigravity 2.38.0 (serveur de langage et guide de migration intégrés). Les chemins .agents/skills et ~/.gemini/config/skills sont identifiables. La priorité entre les chemins et le chargement à chaque tour des règles de plugins restent non confirmés hors ligne.',
];

// Same private names as check-release.ps1, package-skills.py and the garde-secrets hook.
const SECRET_FILE_RE = /(?:^\.env(?:\.|$)|\.(?:pem|key|pfx|p12|kdbx|keystore|jks)$|vault.*\.sqlite|^\.?credentials\.json$|^service-account[^/\\]*\.json$|^secrets\.(?:ya?ml|json|toml)$|^id_(?:rsa|ed25519|ecdsa|dsa)$|^\.(?:git-credentials|netrc|pgpass)$|^auth\.json$|^mcp_oauth_tokens\.json$)/i;
const HUMAN_CARD_RE = /carte humaine|doc(?:umentation)? humaine|ne jamais charger en ex[ée]cution|jamais charg[ée]e? en ex[ée]cution|hors ex[ée]cution courante/iu;
const VALUE_FLAGS = { '--workspace': 'workspace', '--home': 'home', '--format': 'format', '--out': 'out', '--profile': 'profile' };
const CLI_HELP = `Utilisation : node scripts/audit-contexte.mjs [options]

  --workspace <dossier>           Projet à auditer (par défaut : dossier courant)
  --home <dossier>                Profil à auditer (par défaut : profil utilisateur)
  --format <md|json>              Format du rapport (par défaut : md)
  --out <fichier>                 Écrire le rapport dans un fichier (par défaut : terminal)
  --profile <standard|personnel>  Profil d’audit (par défaut : standard)
  --help                          Afficher cette aide et quitter`;

const estTokens = (chars) => Math.ceil(chars / 4);

function inside(root, candidate) {
  const rel = path.relative(root, candidate);
  return rel !== '..' && !rel.startsWith('..' + path.sep) && !path.isAbsolute(rel);
}

export function sameProjectPath(left, right, paths = path) {
  return paths.isAbsolute(left) && paths.isAbsolute(right) && paths.relative(left, right) === '';
}

const versionOrder = new Intl.Collator('en', { numeric: true });
const versionParts = /^v?(\d+(?:\.\d+)*)(?:-([\w.-]+))?(?:\+[\w.-]+)?$/;
function compareCacheVersions(left, right) {
  const a = versionParts.exec(left);
  const b = versionParts.exec(right);
  if (!a || !b) {
    if (a || b) return a ? 1 : -1;
    return left < right ? -1 : Number(left > right);
  }
  const core = versionOrder.compare(a[1], b[1]);
  if (core) return core;
  if (!a[2] || !b[2]) return Number(!a[2]) - Number(!b[2]);
  return versionOrder.compare(a[2], b[2]);
}

function referencesOtherWorkspace(text, workspace) {
  const outside = candidate => {
    const windows = /^(?:[a-z]:[\\/]|[\\/]{2}[^\\/]+[\\/][^\\/]+)/i.test(candidate);
    if (!windows && !candidate.startsWith('/')) return false;
    if (windows !== (process.platform === 'win32')) return true;
    return !inside(workspace, candidate);
  };
  for (const line of text.split(/\r?\n/)) {
    // Un chemin cité peut comporter des espaces. Un chemin nu va jusqu'à la fin de la ligne.
    const quoted = /(["'\x60])([^\r\n]*?)\1/g;
    for (const match of line.matchAll(quoted)) {
      if (outside(match[2])) return true;
    }
    const bare = line.replace(quoted, ' ').match(/(?:^|[\s=(])((?:[a-z]:[\\/]|\\\\|\/)[^"'\x60]*)$/i);
    if (bare && outside(bare[1].trim())) return true;
  }
  return false;
}

function sensitivePath(candidate) {
  return SECRET_FILE_RE.test(path.basename(candidate)) ||
    candidate.split(path.sep).some(part => /^(?:\.ssh|\.git|\.aws|\.gnupg)$/i.test(part));
}

function createInputs(workspace, home) {
  const denied = new Set();
  const roots = [];
  function addRoot(base, suffix = '', exact = false) {
    let real = null;
    try {
      real = path.join(fs.realpathSync.native(base), suffix);
    } catch { /* Une racine absente ne fournit aucune entrée. */ }
    roots.push({ logical: path.join(base, suffix), real, exact });
  }
  addRoot(workspace);
  for (const dir of ['.claude', '.codex', '.gemini']) addRoot(home, dir);
  addRoot(home, path.join('.agents', 'skills'));
  addRoot(home, path.join('.claude', 'plugins', 'cache'));
  addRoot(home, '.claude.json', true);
  roots.sort((a, b) => b.logical.length - a.logical.length);

  function resolveInput(candidate) {
    const root = roots.find(r => r.exact ? path.relative(r.logical, candidate) === '' : inside(r.logical, candidate));
    if (root && !sensitivePath(candidate)) {
      try {
        const real = fs.realpathSync.native(candidate);
        const allowed = root.real && (root.exact ? path.relative(root.real, real) === '' : inside(root.real, real));
        if (allowed && !sensitivePath(real)) return real;
      } catch (err) {
        if (err.code === 'ENOENT' || err.code === 'ENOTDIR') {
          // Une entrée facultative absente est normale. Un lien présent sans cible doit être signalé.
          try {
            if (fs.lstatSync(candidate, { throwIfNoEntry: false })?.isSymbolicLink()) denied.add(candidate);
          } catch (statError) {
            if (statError.code !== 'ENOENT' && statError.code !== 'ENOTDIR') denied.add(candidate);
          }
          return null;
        }
      }
    }
    denied.add(candidate);
    return null;
  }

  function readText(candidate) {
    const real = resolveInput(candidate);
    if (!real) return null;
    try {
      return fs.statSync(real).isFile() ? fs.readFileSync(real, 'utf8').normalize('NFC') : null;
    } catch { return null; }
  }
  // An invalid JSON file is reported as unreadable instead of being audited as an empty configuration.
  const unreadableJson = new Set();
  function readJson(candidate) {
    const text = readText(candidate);
    if (!text) return null;
    const body = text.charCodeAt(0) === 0xfeff ? text.slice(1) : text;
    try { return JSON.parse(body); } catch {
      unreadableJson.add(candidate);
      return null;
    }
  }
  function readToml(candidate) {
    const absent = { status: 'absent', config: {} };
    const unreadable = { status: 'unreadable', config: {} };
    const dir = path.dirname(candidate);
    const parent = resolveInput(dir);
    if (!parent) return denied.has(dir) ? unreadable : absent;
    try {
      if (!fs.statSync(parent).isDirectory()) return unreadable;
      if (!fs.lstatSync(path.join(parent, path.basename(candidate)), { throwIfNoEntry: false })) return absent;
      const real = resolveInput(candidate);
      if (!real || !fs.statSync(real).isFile()) return unreadable;
      const text = new TextDecoder('utf-8', { fatal: true }).decode(fs.readFileSync(real));
      return { status: 'readable', config: parseToml(text.normalize('NFC')) };
    } catch { return unreadable; }
  }
  return {
    denied, unreadableJson, readText, readJson, readToml,
    stat(candidate) {
      const real = resolveInput(candidate);
      if (!real) return undefined;
      try { return fs.statSync(real); }
      catch { denied.add(candidate); return undefined; }
    },
    entries(candidate, options) {
      const real = resolveInput(candidate);
      if (!real) return [];
      try { return fs.readdirSync(real, options); }
      catch { denied.add(candidate); return []; }
    },
  };
}

function parseFrontmatter(markdown) {
  const match = String(markdown || '').match(/^\uFEFF?---\r?\n([\s\S]*?)\r?\n---/);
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

function measureRuleFile(filePath, scope, note, textStore, inputs, skipEmpty = false) {
  const text = inputs.readText(filePath);
  if (text === null || (skipEmpty && !text.trim())) return null;
  if (textStore) textStore.set(path.resolve(filePath), text);
  return {
    source: filePath,
    scope,
    chars: text.length,
    estTokens: estTokens(text.length),
    note,
  };
}

function scanSkillsDir(dirPath, origin, textStore, inputs) {
  const items = [];
  for (const entry of inputs.entries(dirPath, { withFileTypes: true })) {
    if (!entry.isDirectory() || entry.name.startsWith('.')) continue;
    const skillDir = path.join(dirPath, entry.name);
    const skillPath = path.join(skillDir, 'SKILL.md');
    const raw = inputs.readText(skillPath);
    if (raw === null) continue;
    if (textStore) textStore.set(path.resolve(skillPath), raw);
    const fm = parseFrontmatter(raw);
    const description = fm.description || '';
    const procPath = path.join(skillDir, 'references', 'processus.md');
    const procFile = inputs.stat(procPath);
    const hasProcFile = Boolean(procFile?.isFile());
    const procBytes = hasProcFile ? procFile.size : 0;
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

function collectEventHooks(events) {
  const hooks = [];
  for (const [event, entries] of Object.entries(events || {})) {
    for (const entry of Array.isArray(entries) ? entries : []) {
      if (!Array.isArray(entry.hooks)) continue;
      for (let i = 0; i < entry.hooks.length; i++) {
        hooks.push({ event, matcher: entry.matcher && entry.matcher !== '*' ? MASKED : '*', target: MASKED });
      }
    }
  }
  return hooks;
}

function collectClaude({ workspace, home, inputs }, textStore) {
  const rules = [];
  const settings = inputs.readJson(path.join(home, '.claude', 'settings.json')) || {};
  const project = inputs.readJson(path.join(workspace, '.claude', 'settings.json')) || {};
  const local = inputs.readJson(path.join(workspace, '.claude', 'settings.local.json')) || {};
  const mode = local.instructionFiles ?? project.instructionFiles ?? settings.instructionFiles ?? 'claude-md-or-agents-md';
  const candidates = [
    [path.join(home, '.claude', 'CLAUDE.md'), 'global'],
    [path.join(workspace, 'CLAUDE.md'), 'workspace'],
    [path.join(workspace, '.claude', 'CLAUDE.md'), 'workspace'],
    [path.join(workspace, 'CLAUDE.local.md'), 'workspace-local'],
  ];
  for (const [p, scope] of candidates) {
    if (mode === 'managed-only') break;
    const r = measureRuleFile(p, scope, '', textStore, inputs);
    if (r) rules.push(r);
  }
  if (mode === 'claude-md-and-agents-md' ||
      (mode === 'claude-md-or-agents-md' && !rules.some(r => r.scope.startsWith('workspace')))) {
    for (const name of ['AGENTS.md', '.claude/AGENTS.md']) {
      const rule = measureRuleFile(path.join(workspace, name), 'workspace', '', textStore, inputs);
      if (rule) rules.push(rule);
    }
  }
  const autoEnv = settings.autoMode?.environment;
  if (Array.isArray(autoEnv) && autoEnv.length > 0) {
    const joined = autoEnv.join('\n');
    const hasForeignPath = referencesOtherWorkspace(joined, workspace);
    const autoSource = path.join(home, '.claude', 'settings.json') + '#autoMode.environment';
    if (textStore) textStore.set(autoSource, joined);
    rules.push({
      source: autoSource,
      scope: 'global-automode',
      chars: joined.length,
      estTokens: estTokens(joined.length),
      note: hasForeignPath ? 'Chemin cible détecté (masqué)' : '',
    });
  }

  const skills = [
    ...scanSkillsDir(path.join(home, '.claude', 'skills'), 'global-claude', textStore, inputs),
    ...scanSkillsDir(path.join(workspace, '.claude', 'skills'), 'workspace-claude', textStore, inputs),
  ];
  const commands = [];
  const cmdDir = path.join(workspace, '.claude', 'commands');
  for (const f of inputs.entries(cmdDir)) {
    if (!f.endsWith('.md')) continue;
    const text = inputs.readText(path.join(cmdDir, f));
    if (text !== null) {
      commands.push({ name: f.replace(/\.md$/, ''), chars: text.length, path: path.join(cmdDir, f) });
    }
  }

  // Claude synced bucket (Desktop/web synced skills)
  let syncedCount = 0;
  const syncedRoot = path.join(home, '.claude', 'skills', 'synced');
  for (const b of inputs.entries(syncedRoot, { withFileTypes: true })) {
    if (b.isDirectory()) {
      syncedCount += inputs.entries(path.join(syncedRoot, b.name)).length;
    }
  }

  // MCP (noms et portée uniquement, jamais les secrets/env)
  const claudeJson = inputs.readJson(path.join(home, '.claude.json')) || {};
  const mcp = [];
  for (const name of Object.keys(claudeJson.mcpServers || {})) {
    mcp.push({ name, scope: 'global' });
  }
  for (const [projKey, projCfg] of Object.entries(claudeJson.projects || {})) {
    if (!sameProjectPath(workspace, projKey)) continue;
    const disabled = new Set(projCfg.disabledMcpServers || []);
    for (const name of Object.keys(projCfg.mcpServers || {})) {
      if (!disabled.has(name)) mcp.push({ name, scope: 'workspace' });
    }
  }
  const wsMcp = inputs.readJson(path.join(workspace, '.mcp.json'));
  for (const name of Object.keys(wsMcp?.mcpServers || {})) {
    mcp.push({ name, scope: 'workspace-.mcp.json' });
  }

  const enabledPlugins = Object.entries({ ...settings.enabledPlugins, ...project.enabledPlugins, ...local.enabledPlugins })
    .filter(([, on]) => on === true)
    .map(([name]) => name);
  const pluginSkills = [];
  const pluginDir = path.join(home, '.claude', 'plugins');
  const cache = path.join(pluginDir, 'cache');
  const registry = enabledPlugins.length ? inputs.readJson(path.join(pluginDir, 'installed_plugins.json')) : null;
  for (const name of enabledPlugins) {
    const records = registry?.version === 2 ? registry.plugins?.[name] : null;
    if (!Array.isArray(records)) continue;
    const matches = records.filter(r => r && (r.scope === 'user' || r.scope === 'managed' ||
      (typeof r.projectPath === 'string' && sameProjectPath(workspace, r.projectPath))));
    const record = ['local', 'project', 'user', 'managed'].map(scope => matches.find(r => r.scope === scope)).find(Boolean);
    const dir = record?.installPath;
    if (typeof dir !== 'string' || !path.isAbsolute(dir) || !inside(cache, dir) || !path.relative(cache, dir)) continue;
    const skillDir = path.join(dir, 'skills');
    if (inputs.stat(skillDir)?.isDirectory()) pluginSkills.push(...scanSkillsDir(skillDir, `plugin:${name}`, textStore, inputs));
  }

  return {
    rules,
    skills,
    pluginSkills,
    commands,
    syncedSkillsCount: syncedCount,
    mcp,
    hooks: collectEventHooks(settings.hooks),
    enabledPlugins,
    agentsMdIgnoredNote: Boolean(inputs.stat(path.join(workspace, 'AGENTS.md'))) &&
      !rules.some(r => r.source === path.join(workspace, 'AGENTS.md')),
  };
}

function collectCodex({ workspace, home, inputs }, textStore) {
  const rules = [];
  for (const [dir, scope] of [[path.join(home, '.codex'), 'global'], [workspace, 'workspace']]) {
    const r = measureRuleFile(path.join(dir, 'AGENTS.override.md'), scope + '-override', '', textStore, inputs, true)
      ?? measureRuleFile(path.join(dir, 'AGENTS.md'), scope, '', textStore, inputs, true);
    if (r) rules.push(r);
  }

  const skills = [
    ...scanSkillsDir(path.join(workspace, '.agents', 'skills'), 'workspace-agents', textStore, inputs),
    ...scanSkillsDir(path.join(home, '.agents', 'skills'), 'global-agents', textStore, inputs),
    ...scanSkillsDir(path.join(workspace, '.codex', 'skills'), 'workspace-codex', textStore, inputs),
    ...scanSkillsDir(path.join(home, '.codex', 'skills'), 'global-codex', textStore, inputs),
    ...scanSkillsDir(path.join(home, '.codex', 'skills', '.system'), 'codex-system', textStore, inputs),
  ];

  const { config: cfg, status: configStatus } = inputs.readToml(path.join(home, '.codex', 'config.toml'));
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
    if (pDir) {
      const vers = inputs.entries(pDir, { withFileTypes: true })
        .filter(e => e.isDirectory() || (e.isSymbolicLink() && inputs.stat(path.join(pDir, e.name))?.isDirectory()))
        .map(e => e.name).sort(compareCacheVersions).at(-1);
      if (vers) {
        const sDir = path.join(pDir, vers, 'skills');
        pluginSkills.push(...scanSkillsDir(sDir, `plugin:${key}`, textStore, inputs));
      }
    }
  }

  return { rules, skills, pluginSkills, mcp, hooks: collectEventHooks(cfg.hooks), enabledPlugins, configStatus };
}

function collectAntigravity({ workspace, home, inputs }, textStore) {
  const rules = [];
  for (const [p, scope] of [
    [path.join(home, '.gemini', 'GEMINI.md'), 'global'],
    [path.join(workspace, 'AGENTS.md'), 'workspace'],
    [path.join(workspace, 'GEMINI.md'), 'workspace'],
  ]) {
    const r = measureRuleFile(p, scope, '', textStore, inputs);
    if (r) rules.push(r);
  }

  const skills = [
    ...scanSkillsDir(path.join(workspace, '.agents', 'skills'), 'workspace-agents', textStore, inputs),
    ...scanSkillsDir(path.join(home, '.gemini', 'config', 'skills'), 'global-antigravity', textStore, inputs),
    ...scanSkillsDir(path.join(home, '.gemini', 'antigravity', 'builtin', 'skills'), 'antigravity-builtin', textStore, inputs),
  ];

  const cfg = inputs.readJson(path.join(home, '.gemini', 'config', 'config.json')) || {};
  const pluginsDir = path.join(home, '.gemini', 'config', 'plugins');
  const enabledPlugins = [];
  const pluginSkills = [];
  for (const name of inputs.entries(pluginsDir)) {
    const pDir = path.join(pluginsDir, name);
    if (!inputs.stat(pDir)?.isDirectory()) continue;
    const pJson = inputs.readJson(path.join(pDir, 'plugin.json')) || {};
    const entry = cfg.plugins?.[name];
    const enabled = entry?.enabled !== undefined ? Boolean(entry.enabled) : !pJson.disabled;
    if (!enabled) continue;
    enabledPlugins.push(name);
    const rDir = path.join(pDir, 'rules');
    for (const rf of inputs.entries(rDir)) {
      if (!rf.endsWith('.md')) continue;
      const r = measureRuleFile(path.join(rDir, rf), `plugin:${name}`, 'Règle trouvée dans le dossier du plugin', textStore, inputs);
      if (r) rules.push(r);
    }
    pluginSkills.push(...scanSkillsDir(path.join(pDir, 'skills'), `plugin:${name}`, textStore, inputs));
  }

  const mcpCfg = inputs.readJson(path.join(home, '.gemini', 'config', 'mcp_config.json')) || {};
  const mcpDir = path.join(home, '.gemini', 'antigravity', 'mcp');
  const mcp = [];
  for (const [name, def] of Object.entries(mcpCfg.mcpServers || {})) {
    if (def?.disabled) continue;
    const schemaDir = path.join(mcpDir, name);
    const toolCount = inputs.stat(schemaDir)?.isDirectory()
      ? inputs.entries(schemaDir, { withFileTypes: true })
        .filter(e => e.name.endsWith('.json') &&
          (e.isFile() || (e.isSymbolicLink() && inputs.stat(path.join(schemaDir, e.name))?.isFile()))).length
      : null;
    mcp.push({ name, scope: 'global-mcp_config.json', toolCount });
  }

  const hooksJson = inputs.readJson(path.join(home, '.gemini', 'config', 'hooks.json')) || {};
  const hooks = [];
  for (const events of Object.values(hooksJson)) {
    if (!events || typeof events !== 'object') continue;
    for (const [event, list] of Object.entries(events)) {
      for (const item of Array.isArray(list) ? list : []) {
        const count = Array.isArray(item.hooks) ? item.hooks.length : 1;
        for (let i = 0; i < count; i++) {
          hooks.push({ event, group: MASKED, target: MASKED });
        }
      }
    }
  }

  return { rules, skills, pluginSkills, mcp, hooks, enabledPlugins };
}

function summarizeTool(data, isClaude = false) {
  const rulesChars = data.rules.filter(r => r.scope !== 'global-automode').reduce((s, r) => s + r.chars, 0);
  const allSkills = [...data.skills, ...(data.pluginSkills || [])];
  const active = isClaude ? allSkills.filter(s => !s.disableModelInvocation) : allSkills;
  const descChars = active.reduce((s, sk) => s + sk.descChars, 0);
  return {
    rulesChars,
    rulesEstTokens: estTokens(rulesChars),
    skillsCount: active.length,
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

function buildFindings({ profile, claude, codex, antigravity, processusAudit, canonicalSkills, textStore }) {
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
        message: `${r.scope} contient une règle de ${r.chars} car. (~${r.estTokens} tok.) sur disque (${r.source}).`,
      });
    }
  }

  const autoMode = claude.rules.find((r) => r.scope === 'global-automode');
  stats.F2.evaluatedCount = autoMode ? 1 : 0;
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
      const hasVolatileHeader = VOLATILE_HEADER_RE.some(re => re.test(first15));
      const dedupKey = `${toolName}::${r.source}`;
      if (hasVolatileHeader && !seenVolatile.has(dedupKey)) {
        seenVolatile.add(dedupKey);
        stats.F5.maxMeasured += 1;
        findings.push({
          check: 'F5',
          severity: 'MEDIUM',
          tool: toolName,
          source: r.source,
          code: 'prompt-cache-volatility',
          message: `Motif dynamique dans les 15 premières lignes de ${r.source}, susceptible de casser le prompt-cache.`,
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
    const locs = cl.occ.slice(0, 3).map((o) => `${path.basename(o.file)}:L${o.line}`).join(', ');
    findings.push({
      check: checkId,
      severity: cl.kind === 'intra-file' ? 'MEDIUM' : 'LOW',
      tool: cl.tools.join('+'),
      code: 'exact-duplicate-sentence',
      message: `Doublon exact (${cl.kind}, ${cl.occ.length}x · ${cl.tools.join(', ')}) dans ${locs}.`,
    });
  }

  // Doublons de descriptions, doublons de noms, et K4 (descriptions cassées)
  for (const [toolName, list] of [
    ['antigravity', [...antigravity.skills, ...antigravity.pluginSkills]],
    ['codex', [...codex.skills, ...codex.pluginSkills]],
    ['claude', [...claude.skills, ...claude.pluginSkills]],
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
          message: `Description cassée pour '${s.name}' (${s.origin}, ${s.descChars} car.).`,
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
    ...claude.pluginSkills,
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

  if (profile === 'personnel') {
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
    F1: ['global-plugin-rule-injection', 'Règles présentes dans les plugins globaux'],
    F2: ['stale-automode-environment', 'Contexte autoMode pointant vers un autre dépôt'],
    F5: ['prompt-cache-volatility', 'Motif dynamique en tête de règle (prompt-cache)'],
    R1: ['exact-duplicate-sentence:intra-file', 'Doublons de phrases intra-fichier'],
    R2: ['exact-duplicate-sentence:inter-file', 'Doublons de phrases inter-fichiers'],
    R3: ['exact-duplicate-sentence:cross-tool', 'Doublons de phrases inter-outils'],
    K1b: ['missing-referenced-skill', 'Skill à tirets citée en règle mais absente'],
    K3a: ['duplicate-skill-description', 'Descriptions de skills dupliquées'],
    K3b: ['duplicate-or-desynced-skill-name', 'Skills chargées en double ou désynchronisées'],
    K3c: ['off-topic-global-skills', 'Skills globales ciblées par le profil personnel'],
    K3d: ['stale-workspace-skill-copy', 'Copie workspace désynchronisée vs canonique'],
    K4: ['broken-skill-description', 'Description YAML cassée ou < 40 car.'],
    M1: ['global-mcp-always-active', 'MCP globaux ciblés par le profil personnel'],
    P1: ['missing-processus-human-card-note', 'Mention « carte humaine » manquante'],
  };

  const checksEvaluated = Object.entries(CHECK_LABELS).map(([id, [code, label]]) => {
    const findingsCount = findings.filter((f) => f.check === id).length;
    let status = findingsCount === 0 ? 'ok' : 'alerte';
    if (profile !== 'personnel' && (id === 'M1' || id === 'K3c')) status = 'désactivé';
    return {
      id,
      code,
      label,
      evaluatedCount: stats[id].evaluatedCount,
      findingsCount,
      maxMeasured: stats[id].maxMeasured,
      status,
    };
  });

  return { findings, checksEvaluated };
}

function validateProfile(profile) {
  if (!['standard', 'personnel'].includes(profile)) throw new Error('--profile doit valoir standard ou personnel');
}

export function runContextAudit({ workspace = DEFAULT_WORKSPACE, home = os.homedir(), profile = 'standard' } = {}) {
  validateProfile(profile);
  const resolvedWs = path.resolve(workspace);
  const resolvedHome = path.resolve(home);
  const textStore = new Map();
  const inputs = createInputs(resolvedWs, resolvedHome);
  const context = { workspace: resolvedWs, home: resolvedHome, inputs };
  const claude = collectClaude(context, textStore);
  const codex = collectCodex(context, textStore);
  const antigravity = collectAntigravity(context, textStore);

  const canonicalSkills = scanSkillsDir(path.join(resolvedWs, 'skills'), 'workspace-canonical', textStore, inputs);
  const allSkillEntries = [
    ...canonicalSkills,
    ...claude.skills,
    ...claude.pluginSkills,
    ...codex.skills,
    ...antigravity.skills,
  ];
  // Codex et Antigravity peuvent inventorier le même SKILL.md de .agents/skills.
  const distinctSkills = new Map(allSkillEntries.map(skill => [skill.skillPath, skill]));
  const processusAudit = [...distinctSkills.values()]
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
    claude: summarizeTool(claude, true),
    codex: summarizeTool(codex),
    antigravity: summarizeTool(antigravity),
  };
  const { findings, checksEvaluated } = buildFindings({
    profile,
    claude,
    codex,
    antigravity,
    processusAudit,
    canonicalSkills,
    textStore,
  });
  const inputDigest = computeInputDigest({ textStore, claude, codex, antigravity });
  if (codex.configStatus === 'unreadable') {
    findings.push({ check: 'Lecture', severity: 'HIGH', tool: 'codex', code: 'config-unreadable',
      message: 'config.toml : config illisible. Inventaire des plugins, MCP et hooks indéterminé.' });
  }
  // Les contrôles comparent les descriptions originales. Seules les mesures sortent dans le rapport.
  for (const tool of [claude, codex, antigravity]) {
    for (const skill of [...tool.skills, ...(tool.pluginSkills || [])]) {
      if (skill.description) skill.description = MASKED;
    }
  }
  if (inputs.unreadableJson.size) {
    // Only the folder and file names, never the content nor the full path.
    const names = [...inputs.unreadableJson].map(p => path.join(path.basename(path.dirname(p)), path.basename(p))).sort();
    findings.push({ check: 'Lecture', severity: 'HIGH', tool: 'all', code: 'json-unreadable',
      message: `JSON illisible (${names.join(', ')}) : inventaire des réglages, MCP et hooks indéterminé.` });
  }
  if (inputs.denied.size) {
    findings.push({ check: 'Lecture', severity: 'HIGH', tool: 'all', code: 'read-path-denied',
      message: `Lecture impossible ou refusée pour ${inputs.denied.size} chemin(s).` });
  }

  return {
    generatedAt: new Date().toISOString(),
    profile,
    workspace: resolvedWs,
    inputDigest,
    summary,
    tools: { claude, codex, antigravity },
    processusAudit,
    checksEvaluated,
    knownLimits: [...KNOWN_LIMITS],
    findings,
  };
}

export function formatAuditMarkdown(report) {
  const lines = [
    '# Audit mécanique du contexte injecté (0 token)',
    '',
    '> **Pistes indicatives — vérifier avant d\'agir.**',
    '',
    `- **Profil :** ${report.profile ?? 'standard'}`,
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
    const configUnreadable = t.configStatus === 'unreadable';
    lines.push(
      `| ${name} | ${s.rulesChars} / ~${s.rulesEstTokens} | ${s.skillsCount} | ${s.skillDescChars} / ~${s.skillDescEstTokens} | ${s.baselineChars} / ~${s.baselineEstTokens} | ${configUnreadable ? 'indéterminé' : t.mcp.length} | ${configUnreadable ? 'indéterminé' : t.hooks.length} |`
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

  lines.push('', '## 3. Règles et paramètres relevés sur disque', '');
  for (const name of ['claude', 'codex', 'antigravity']) {
    lines.push(`### ${name}`);
    for (const r of report.tools[name].rules) {
      lines.push(`- \`${r.scope}\` — \`${r.source}\` : ${r.chars} car. (~${r.estTokens} tok.)${r.note ? ` — *${r.note}*` : ''}`);
    }
    if (name === 'claude' && report.tools.claude.agentsMdIgnoredNote) {
      lines.push('- *Le fichier AGENTS.md présent à la racine n’est pas retenu pour Claude avec les conventions et réglages examinés.*');
    }
    lines.push('');
  }

  lines.push('## 4. Plugins, MCP et hooks actifs', '');
  for (const name of ['claude', 'codex', 'antigravity']) {
    const t = report.tools[name];
    if (t.configStatus === 'unreadable') {
      lines.push(`- **${name}** — Inventaire indisponible (config illisible).`);
      continue;
    }
    const pluginList = t.enabledPlugins?.length ? t.enabledPlugins.join(', ') : 'aucun';
    const mcpList = t.mcp.length
      ? t.mcp.map((m) => (m.toolCount ? `${m.name} (${m.toolCount} schémas)` : m.name)).join(', ')
      : 'aucun';
    const hookList = t.hooks.length
      ? t.hooks.map(h => h.event).join(', ')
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

  lines.push('', '## 7. Limites connues', '');
  for (const limit of report.knownLimits ?? []) lines.push(`- ${limit}`);
  return `${lines.join('\n')}\n`;
}

function protectedOutput(candidate) {
  return sensitivePath(candidate) ||
    /^(?:settings(?:\.local)?\.json|config\.toml|\.claude\.json)$/i.test(path.basename(candidate));
}

function checkOutputPath(file, createParents = false) {
  const root = path.parse(file).root;
  const parts = file.slice(root.length).split(path.sep);
  const refuse = () => { throw new Error('Chemin --out refusé.'); };
  if (!parts[0] || protectedOutput(file)) refuse();
  if (process.platform === 'win32' && (/^\\\\[?.]\\/.test(file) ||
      parts.some(part => /:|[. ]$/.test(part) || /^(?:con|prn|aux|nul|com[1-9]|lpt[1-9])(?:\.|$)/i.test(part)))) refuse();

  let current = root;
  for (const part of parts) {
    current = path.join(current, part);
    if (protectedOutput(current)) refuse();
    const leaf = current === file;
    let stat = fs.lstatSync(current, { throwIfNoEntry: false });
    if (!stat && !leaf && createParents) {
      try { fs.mkdirSync(current); } catch (err) { if (err.code !== 'EEXIST') throw err; }
      stat = fs.lstatSync(current);
    }
    if (!stat) continue;
    if (stat.isSymbolicLink() || protectedOutput(fs.realpathSync.native(current))) refuse();
    if (leaf ? !stat.isFile() : !stat.isDirectory()) refuse();
    if (leaf) {
      fs.accessSync(current, fs.constants.W_OK);
      return stat;
    }
  }
}

function writeReport(file, output) {
  const previous = checkOutputPath(file, true);
  const parent = fs.realpathSync.native(path.dirname(file));
  const temporary = path.join(parent, '.audit-' + randomUUID() + '.tmp');
  const fd = fs.openSync(temporary, 'wx', previous ? previous.mode & 0o777 : 0o600);
  let published = false;
  try {
    try { fs.writeFileSync(fd, output, 'utf8'); } finally { fs.closeSync(fd); }
    checkOutputPath(file);
    fs.renameSync(temporary, path.join(parent, path.basename(file)));
    published = true;
  } finally {
    if (!published) fs.rmSync(temporary, { force: true });
  }
}

export function parseArgs(argv = process.argv.slice(2)) {
  const opts = { workspace: DEFAULT_WORKSPACE, home: os.homedir(), format: 'md', out: null };
  for (let i = 0; i < argv.length; i += 1) {
    const flag = argv[i];
    if (flag === '--help') {
      opts.help = true;
      continue;
    }
    if (!Object.hasOwn(VALUE_FLAGS, flag)) throw new Error(`Option inconnue : ${flag}`);
    const val = argv[i += 1];
    if (!val || val.startsWith('--')) throw new Error(`Valeur manquante pour ${flag}`);
    opts[VALUE_FLAGS[flag]] = val;
  }
  if (!['md', 'json'].includes(opts.format)) throw new Error('--format doit valoir md ou json');
  if (opts.profile !== undefined) validateProfile(opts.profile);
  opts.workspace = path.resolve(opts.workspace);
  opts.home = path.resolve(opts.home);
  if (opts.out && !opts.help) {
    opts.out = path.resolve(opts.out);
    checkOutputPath(opts.out);
  }
  return opts;
}

function isCliEntry() {
  if (typeof import.meta.main === 'boolean') return import.meta.main;
  const entry = process.argv[1];
  if (!entry || !fs.existsSync(entry)) return false;
  return path.relative(fs.realpathSync.native(entry), fs.realpathSync.native(fileURLToPath(import.meta.url))) === '';
}

function runCli() {
  const version = process.versions.node;
  if (Number(version.split('.')[0]) < 18) {
    console.error(`audit-contexte : Node.js 18 ou ultérieur est requis (version détectée : ${version}).`);
    process.exitCode = 1;
    return;
  }
  let opts;
  try {
    opts = parseArgs();
  } catch (error) {
    console.error(`audit-contexte : ${error.message}\nConsultez --help pour les options.`);
    process.exitCode = 1;
    return;
  }
  if (opts.help) {
    console.log(CLI_HELP);
    return;
  }
  const report = runContextAudit(opts);
  const output = opts.format === 'json' ? `${JSON.stringify(report, null, 2)}\n` : formatAuditMarkdown(report);
  if (opts.out) {
    writeReport(opts.out, output);
    process.stdout.write(`Audit écrit dans ${opts.out}\n`);
  } else {
    process.stdout.write(output);
  }
}

if (isCliEntry()) runCli();
