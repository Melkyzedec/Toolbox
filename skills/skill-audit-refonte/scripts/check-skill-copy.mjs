import crypto from "node:crypto";
import fs from "node:fs";
import path from "node:path";
import { parseArgs } from "node:util";
import { fileURLToPath } from "node:url";

function listFilesRecursive(dir, baseDir = dir) {
  const out = [];
  for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
    const full = path.join(dir, entry.name);
    if (entry.isSymbolicLink() || fs.lstatSync(full).isSymbolicLink()) {
      throw new Error(`Lien symbolique ou jonction interdit dans la skill : ${path.relative(baseDir, full).replace(/\\/g, "/")}`);
    }
    if (entry.isDirectory()) {
      out.push(...listFilesRecursive(full, baseDir));
    } else if (entry.isFile()) {
      out.push({
        relPosix: path.relative(baseDir, full).replace(/\\/g, "/"),
        fullPath: full,
      });
    }
  }
  return out.sort((a, b) => a.relPosix.localeCompare(b.relPosix));
}

function readCopy(skillRoot) {
  const files = listFilesRecursive(skillRoot);
  if (!files.length) throw new Error("Aucun fichier à vérifier.");
  const hashes = Object.create(null);
  const mdFiles = [];
  const checkedTextFiles = [];
  for (const entry of files) {
    let bytes;
    try { bytes = fs.readFileSync(entry.fullPath); }
    catch { throw new Error(`Fichier illisible : ${entry.relPosix}`); }
    hashes[entry.relPosix] = crypto.createHash("sha256").update(bytes).digest("hex");
    const file = { ...entry, bytes };
    const markdown = /\.md$/i.test(entry.relPosix);
    if (markdown) mdFiles.push(file);
    if (markdown || /\.(?:[cm]?[jt]sx?|pyw?|ps[dm]?1|sh|bash|zsh|fish|bat|cmd|vbs|wsf|rb|pl)$/i.test(entry.relPosix) ||
        bytes.subarray(0, 2).toString() === "#!") checkedTextFiles.push(file);
  }
  if (!mdFiles.length) throw new Error("Aucun fichier Markdown à vérifier.");
  return { hashes, mdFiles, checkedTextFiles };
}

function extractFrontmatter(content) {
  const match = content.match(/^---\r?\n([\s\S]*?)\r?\n---/);
  if (!match) return null;
  const raw = match[1];
  const nameMatch = raw.match(/^name:\s*["']?([^"'\r\n]+?)["']?\s*$/m);
  const descInline = raw.match(/^description:\s*["']([\s\S]*?)["']\s*$/m);
  const descBlock = raw.match(/^description:\s*[>|]-?\r?\n((?:[ \t]+.*\r?\n?)+)/m);
  const descPlain = raw.match(/^description:\s*([^>|"'\r\n].*)$/m);
  const description = descInline
    ? descInline[1].trim()
    : descBlock
      ? descBlock[1].replace(/^[ \t]+/gm, "").replace(/\r?\n/g, " ").trim()
      : descPlain
        ? descPlain[1].trim()
        : "";
  return {
    name: nameMatch ? nameMatch[1].trim() : "",
    description,
  };
}

// Les chevrons isolés sont du texte. Une balise a un nom et, éventuellement, des attributs.
const htmlTag = /<\/[a-z][a-z0-9-]*\s*>|<[a-z][a-z0-9-]*(?:\s+[a-z_:][\w.:-]*(?:\s*=\s*(?:"[^"]*"|'[^']*'|[^\s"'=<>`]+))?)*\s*\/?>/i;

function* proseParagraphs(text) {
  let fence = "";
  let lines = [];
  let quoteDepth = 0;
  let listIndent = 0;
  for (let line of text.split(/\r?\n/)) {
    const quote = /^(?: {0,3}>[ \t]?)+/.exec(line)?.[0] ?? "";
    const depth = quote.split(">").length - 1;
    if (depth !== quoteDepth) {
      if (lines.length) yield lines.join("\n");
      lines = [];
      fence = "";
      listIndent = 0;
      quoteDepth = depth;
    }
    line = line.slice(quote.length);
    // Dans une liste, l'indentation du texte se mesure après la puce.
    if (listIndent && line.trim()) {
      if (line.startsWith(" ".repeat(listIndent))) line = line.slice(listIndent);
      else { listIndent = 0; fence = ""; }
    }
    const item = !fence && /^ {0,3}(?:[-+*]|\d{1,9}[.)]) {1,4}(?! )/.exec(line);
    if (item) {
      if (lines.length) yield lines.join("\n");
      lines = [];
      listIndent += item[0].length;
      line = line.slice(item[0].length);
    }
    const marker = /^ {0,3}(`{3,}|~{3,})(.*)$/.exec(line);
    if (fence) {
      if (marker && marker[1].startsWith(fence) && !marker[2].trim()) fence = "";
      continue;
    }
    if (marker && !(marker[1][0] === "`" && marker[2].includes("`"))) fence = marker[1];
    if (fence || !line.trim()) {
      if (lines.length) yield lines.join("\n");
      lines = [];
    } else if (lines.length || !/^(?: {4}| {0,3}\t)/.test(line)) {
      lines.push(line);
    }
  }
  if (lines.length) yield lines.join("\n");
}

function* markdownLinkTargets(text) {
  // Un span de code se ferme avec une suite de même longueur, même sur la ligne suivante.
  const codeSpan = /(?<![\\`])(`+)(?!`)[\s\S]*?(?<!`)\1(?!`)/g;
  const link = /(?<!\\)\[[^\]\n]*\]\(\s*(?:<([^<>\n]*)>|((?:\([^()\n]*\)|[^()\n])+?))(?:\s+(?:"(?:\\.|[^"\\])*"|'(?:\\.|[^'\\])*'|\((?:\\.|[^()\\])*\)))?\s*\)/g;
  for (const paragraph of proseParagraphs(text)) {
    for (const match of paragraph.replace(codeSpan, " ").matchAll(link)) {
      yield (match[1] ?? match[2]).trim();
    }
  }
}

// Les segments personnels identifient le chemin indépendamment du lecteur ou du nom du projet.
const driveHome = /\b[a-z]:[\\/]+users[\\/]+[\p{L}\p{N}_.-]+/iu;
const drivePersonal = /\b[a-z]:[\\/]+(?:[^\\/\r\n"'`<>|:*?]+[\\/]+)*(?:documents|mes documents|desktop|bureau|downloads|téléchargements|onedrive[^\\/\r\n"'`]*|dropbox|google drive|clients?|factures|paie)[\\/]+/i;
const unixHome = /(?:^|[\s"'(`=:])\/(?:home|Users)\/[\p{L}\p{N}_.-]+/mu;
const namedShare = /(?:^|[\s"'(`=])\\{2}(?:\\{2})?[a-z\d][\w.-]*\\+[\w$.-]+/im;

const assistantName = /(?:claude|anthropic|gemini|antigravity|codex|open ?ai|chat ?gpt|gpt-?\d[\w.-]*|(?:github )?copilot|cursor(?:[ -](?:ai|agent))?|windsurf|devin|aider|bard|mistral|llama|deepseek|grok|perplexity|ai|ia|llm|coding assistant|language model|modèle de langage|intelligence artificielle|artificial intelligence)\b/i;
const creditVerb = /(?:co[- ]?)?(?:developed|coded|authored|written|created|built|generated|made|powered|assisted|helped|implemented|designed|drafted|produced|programmed|développé|codé|écrit|aidé|rédigé|généré|fait|réalisé|créé|conçu|produit|assisté|propulsé)(?:e?s?)?/i;
const creditPhrase = /with (?:the )?(?:help|assistance|support) (?:of|from)|avec l['’]aide d[e'’]|grâce à|thanks to/i;
const creditedName = new RegExp(
  "(?:^|[^\\p{L}\\p{N}_])(?:" + creditVerb.source + "[ \\t-]+(?:by|with|using|par|avec)|" + creditPhrase.source + ")" +
  "[ \\t]*:?[ \\t]*(?:[^\\s,;.]+[ \\t]+(?:and|et|&)[ \\t]+)?[('\"*`_«\\[]*" +
  "(?:(?:the|le|la|un|une|an?|our|notre)[ \\t]+|l['’])?(?:assistant[ \\t]+)?" + assistantName.source, "ium");
const sessionTrailer = /(?:^|[\s#;/])(?:claude|codex|gemini|openai|copilot|anthropic|chatgpt|antigravity)-(?:session|run)[ \t]*:/im;
const creditTrailer = /(?:^|[\s#;/])(?:co-authored-by|co-developed-by|assisted-by|generated-by|generated-with|made-with|written-by|authored-by|developed-by|helped-by|ai-assisted-by|suggested-by|reviewed-by|signed-off-by)[ \t]*:([^\r\n]*)/gim;
const trailerName = new RegExp("\\b" + assistantName.source, "i");

export function checkSkillCopy(targetArg, { profile = "standard" } = {}) {
  if (!["standard", "mon-standard"].includes(profile)) throw new Error("Profil inconnu pour --profile.");
  const skillRoot = path.resolve(targetArg);
  const rootInfo = fs.lstatSync(skillRoot, { throwIfNoEntry: false });
  if (rootInfo?.isSymbolicLink()) {
    throw new Error(`Lien symbolique ou jonction interdit comme dossier racine : ${skillRoot}`);
  }
  if (!rootInfo?.isDirectory()) {
    throw new Error(`Dossier introuvable : ${skillRoot}`);
  }

  const checks = [];
  const warnings = [];

  function runCheck(name, fn) {
    if (!copy) return;
    try {
      const warning = fn();
      if (warning) {
        warnings.push(warning);
        checks.push({ name, ok: true, warning });
      } else {
        checks.push({ name, ok: true });
      }
    } catch (err) {
      checks.push({ name, ok: false, error: err.message });
    }
  }

  let copy;
  try {
    copy = readCopy(skillRoot);
  } catch (err) {
    checks.push({ name: "0. Inventaire complet et lisible", ok: false, error: err.message });
  }
  const mdFiles = copy?.mdFiles ?? [];
  function markdownAt(relativePath) {
    const full = path.join(skillRoot, relativePath);
    return mdFiles.find(entry => path.relative(full, entry.fullPath) === "")?.bytes;
  }
  const skillBytes = markdownAt("SKILL.md");
  const skillText = skillBytes?.toString("utf8") ?? "";

  runCheck("1. SKILL.md present, UTF-8 sans BOM et frontmatter valide", () => {
    if (!skillBytes) {
      throw new Error(`SKILL.md absent dans ${skillRoot}`);
    }
    const buf = skillBytes;
    if (buf.length >= 3 && buf[0] === 0xef && buf[1] === 0xbb && buf[2] === 0xbf) {
      throw new Error("SKILL.md contient un BOM UTF-8");
    }
    const txt = skillText;
    const fm = extractFrontmatter(txt);
    if (!fm) throw new Error("Frontmatter YAML absent ou mal ferme");
    if (!/^[a-z0-9-]+$/.test(fm.name) || fm.name.length > 64) {
      throw new Error(`name invalide : "${fm.name}"`);
    }
    const folderName = path.basename(skillRoot);
    if (fm.name !== folderName) {
      warnings.push(`name ("${fm.name}") differe du nom de dossier ("${folderName}")`);
    }
    if (!fm.description || fm.description.length > 1024 || htmlTag.test(fm.description)) {
      throw new Error("description absente, > 1024 car. ou contient une balise HTML");
    }
    if (txt.length > 6500) {
      warnings.push(`SKILL.md depasse le repere de 6 500 car. (${txt.length} car.)`);
    }
  });

  runCheck("2. Liens Markdown internes valides", () => {
    for (const entry of mdFiles) {
      const rel = entry.relPosix;
      const filePath = entry.fullPath;
      const dir = path.dirname(filePath);
      const txt = entry.bytes.toString("utf8");
      for (const destination of markdownLinkTargets(txt)) {
        const target = destination.split("#")[0];
        if (!target || /^(?:https?|mailto):/i.test(target)) continue;
        const resolved = path.resolve(dir, target);
        const relative = path.relative(skillRoot, resolved);
        if (relative === ".." || relative.startsWith(".." + path.sep) || path.isAbsolute(relative)) {
          throw new Error(`Lien hors du dossier skill dans ${rel} -> ${target}`);
        }
        if (!fs.existsSync(resolved)) {
          throw new Error(`Lien casse dans ${rel} -> ${target}`);
        }
      }
    }
  });

  runCheck("3. Cartographie references/processus.md presente et liee", () => {
    const procBytes = markdownAt("references/processus.md");
    let issue;
    if (!procBytes) {
      issue = "references/processus.md absent";
    } else if (!/```mermaid\r?\n/.test(procBytes.toString("utf8"))) {
      issue = "Bloc Mermaid absent dans references/processus.md";
    } else if (skillBytes && !skillText.includes("references/processus.md")) {
      issue = "SKILL.md ne reference pas references/processus.md";
    }
    if (issue && profile === "mon-standard") throw new Error(issue);
    return issue;
  });

  runCheck("4. Chemins privés, BOM et attribution dans le Markdown et les scripts", () => {
    for (const entry of copy.checkedTextFiles) {
      const rel = entry.relPosix;
      const buf = entry.bytes;
      if (buf.length >= 3 && buf[0] === 0xef && buf[1] === 0xbb && buf[2] === 0xbf) {
        throw new Error(`BOM UTF-8 detecte dans ${rel}`);
      }
      let encoding = "utf-8";
      if (buf[0] === 0xff && buf[1] === 0xfe) encoding = "utf-16le";
      if (buf[0] === 0xfe && buf[1] === 0xff) encoding = "utf-16be";
      const txt = new TextDecoder(encoding).decode(buf);
      if (driveHome.test(txt) || drivePersonal.test(txt) || unixHome.test(txt) || namedShare.test(txt)) {
        throw new Error(`Chemin prive detecte dans ${rel}`);
      }
      if (creditedName.test(txt) || sessionTrailer.test(txt) ||
          [...txt.matchAll(creditTrailer)].some(match => trailerName.test(match[1]))) {
        throw new Error(`Mention d'attribution assistant detectee dans ${rel}`);
      }
    }
  });

  return {
    skillRoot,
    skillMdChars: skillText.length,
    status: checks.some(c => !c.ok) ? "failed" : "passed",
    checks,
    warnings,
    sha256: copy?.hashes ?? {},
  };
}

function printTextReport({ checks, warnings, skillMdChars: skillLength, sha256: hashes }) {
  for (const c of checks) {
    if (c.warning) continue;
    if (c.ok) {
      console.log(`PASS: ${c.name}`);
    } else {
      console.error(`FAIL: ${c.name}\n  ${c.error}`);
    }
  }
  if (warnings.length > 0) {
    console.log("\nAvertissements :");
    for (const w of warnings) console.log(`  - ${w}`);
  }
  console.log(`\nSKILL.md : ${skillLength} caracteres`);
  console.log("Empreintes SHA-256 :");
  for (const [rel, h] of Object.entries(hashes)) {
    console.log(`  ${h}  ${rel}`);
  }
  const failed = checks.filter(c => !c.ok);
  const passed = checks.filter(c => c.ok && !c.warning).length;
  const warningCount = warnings.length ? `, ${warnings.length} avertissement(s)` : "";
  console.log(`\nResultat : ${passed} passe(s), ${failed.length} echec(s)${warningCount}.`);
}

function runCli() {
  let args;
  try {
    args = parseArgs({
      allowPositionals: true,
      options: { json: { type: "boolean" }, profile: { type: "string", default: "standard" } },
    });
    if (args.positionals.length !== 1) throw new Error("Un dossier de skill est requis.");
  } catch (error) {
    console.error(error.message);
    console.error("Usage : node scripts/check-skill-copy.mjs <dossier-skill> [--json] [--profile standard|mon-standard]");
    return 2;
  }
  let report;
  try {
    report = checkSkillCopy(args.positionals[0], args.values);
  } catch (error) {
    console.error(error.message);
    return 2;
  }
  if (args.values.json) console.log(JSON.stringify(report, null, 2));
  else printTextReport(report);
  return report.status === "passed" ? 0 : 1;
}

function isCliEntry() {
  if (typeof import.meta.main === "boolean") return import.meta.main;
  const entry = process.argv[1];
  return Boolean(entry && fs.existsSync(entry) &&
    path.relative(fs.realpathSync.native(entry), fs.realpathSync.native(fileURLToPath(import.meta.url))) === "");
}

if (isCliEntry()) process.exitCode = runCli();
