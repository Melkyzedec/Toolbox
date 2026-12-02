import crypto from "node:crypto";
import fs from "node:fs";
import path from "node:path";

const args = process.argv.slice(2);
const jsonMode = args.includes("--json");
const targetArg = args.find((a) => !a.startsWith("--"));

if (!targetArg) {
  console.error("Usage : node scripts/check-skill-copy.mjs <dossier-skill> [--json]");
  process.exit(2);
}

const skillRoot = path.resolve(targetArg);
if (!fs.existsSync(skillRoot) || !fs.statSync(skillRoot).isDirectory()) {
  console.error(`Dossier introuvable : ${skillRoot}`);
  process.exit(2);
}

function isSymlinkOrJunction(fullPath) {
  try {
    return fs.lstatSync(fullPath).isSymbolicLink();
  } catch {
    return false;
  }
}

function listFilesRecursive(dir, baseDir = dir) {
  const out = [];
  for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
    const full = path.join(dir, entry.name);
    if (entry.isSymbolicLink() || isSymlinkOrJunction(full)) {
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

function sha256File(filePath) {
  const hash = crypto.createHash("sha256");
  hash.update(fs.readFileSync(filePath));
  return hash.digest("hex");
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

const checks = [];
const warnings = [];

function runCheck(name, fn) {
  try {
    fn();
    checks.push({ name, ok: true });
  } catch (err) {
    checks.push({ name, ok: false, error: err.message });
  }
}

if (isSymlinkOrJunction(skillRoot)) {
  console.error(`Lien symbolique ou jonction interdit comme dossier racine : ${skillRoot}`);
  process.exit(2);
}

let allFiles = [];
let scanError = null;
try {
  allFiles = listFilesRecursive(skillRoot);
} catch (err) {
  scanError = err.message;
}
if (scanError) {
  checks.push({ name: "0. Integrite arborescence (zero lien symbolique/jonction)", ok: false, error: scanError });
}
const mdFiles = allFiles.filter((f) => f.relPosix.toLowerCase().endsWith(".md"));
const skillMdPath = path.join(skillRoot, "SKILL.md");

runCheck("1. SKILL.md present, UTF-8 sans BOM et frontmatter valide", () => {
  if (!fs.existsSync(skillMdPath)) {
    throw new Error(`SKILL.md absent dans ${skillRoot}`);
  }
  const buf = fs.readFileSync(skillMdPath);
  if (buf.length >= 3 && buf[0] === 0xef && buf[1] === 0xbb && buf[2] === 0xbf) {
    throw new Error("SKILL.md contient un BOM UTF-8");
  }
  const txt = buf.toString("utf-8");
  const fm = extractFrontmatter(txt);
  if (!fm) throw new Error("Frontmatter YAML absent ou mal ferme");
  if (!/^[a-z0-9-]+$/.test(fm.name) || fm.name.length > 64) {
    throw new Error(`name invalide : "${fm.name}"`);
  }
  const folderName = path.basename(skillRoot);
  if (fm.name !== folderName) {
    warnings.push(`name ("${fm.name}") differe du nom de dossier ("${folderName}")`);
  }
  if (!fm.description || fm.description.length > 1024 || /[<>]/.test(fm.description)) {
    throw new Error("description absente, > 1024 car. ou contient < / >");
  }
  if (txt.length > 6500) {
    warnings.push(`SKILL.md depasse le repere de 6 500 car. (${txt.length} car.)`);
  }
});

runCheck("2. Liens Markdown internes valides", () => {
  const linkRe = /\[[^\]]+\]\(([^)]+)\)/g;
  for (const entry of mdFiles) {
    const rel = entry.relPosix;
    const filePath = entry.fullPath;
    const dir = path.dirname(filePath);
    const txt = fs.readFileSync(filePath, "utf-8");
    for (const m of txt.matchAll(linkRe)) {
      const target = m[1].split("#")[0].trim();
      if (!target || /^(?:https?|mailto):/i.test(target)) continue;
      const resolved = path.resolve(dir, target);
      if (!resolved.startsWith(skillRoot + path.sep) && resolved !== skillRoot) {
        throw new Error(`Lien hors du dossier skill dans ${rel} -> ${target}`);
      }
      if (!fs.existsSync(resolved)) {
        throw new Error(`Lien casse dans ${rel} -> ${target}`);
      }
    }
  }
});

runCheck("3. Cartographie references/processus.md presente et liee", () => {
  const procPath = path.join(skillRoot, "references", "processus.md");
  if (!fs.existsSync(procPath)) {
    throw new Error("references/processus.md absent");
  }
  if (isSymlinkOrJunction(path.join(skillRoot, "references")) || isSymlinkOrJunction(procPath)) {
    throw new Error("Lien symbolique ou jonction interdit sur references/processus.md");
  }
  const procTxt = fs.readFileSync(procPath, "utf-8");
  if (!/```mermaid\r?\n/.test(procTxt)) {
    throw new Error("Bloc Mermaid absent dans references/processus.md");
  }
  if (fs.existsSync(skillMdPath) && !isSymlinkOrJunction(skillMdPath)) {
    const skillTxt = fs.readFileSync(skillMdPath, "utf-8");
    if (!skillTxt.includes("references/processus.md")) {
      throw new Error("SKILL.md ne reference pas references/processus.md");
    }
  }
});

runCheck("4. Zero chemin prive, zero BOM et zero mention d'attribution assistant dans les .md", () => {
  const privRe = /(?:[A-Z]:[\\/](?:Users|CURSOR)[\\/]|\/(?:Users|home)\/[A-Za-z0-9._-]+\/)/i;
  const attrRe = new RegExp(
    "(?:^|\\s)(?:Co-Authored[-]By:|Assisted[-]by:|Generated[ ](?:with|by)|Developed[ ]by|Coded[ ]by|Cod[eé][ ]par\\s+(?:Claude|Gemini|Codex))",
    "i",
  );
  for (const entry of mdFiles) {
    const rel = entry.relPosix;
    const full = entry.fullPath;
    const buf = fs.readFileSync(full);
    if (buf.length >= 3 && buf[0] === 0xef && buf[1] === 0xbb && buf[2] === 0xbf) {
      throw new Error(`BOM UTF-8 detecte dans ${rel}`);
    }
    const txt = buf.toString("utf-8");
    if (privRe.test(txt)) {
      throw new Error(`Chemin prive detecte dans ${rel}`);
    }
    if (attrRe.test(txt)) {
      throw new Error(`Mention d'attribution assistant detectee dans ${rel}`);
    }
  }
});

const hashes = Object.create(null);
for (const entry of allFiles) {
  hashes[entry.relPosix] = sha256File(entry.fullPath);
}

const failed = checks.filter((c) => !c.ok);
const skillLength = fs.existsSync(skillMdPath) ? fs.readFileSync(skillMdPath, "utf-8").length : 0;

if (jsonMode) {
  console.log(
    JSON.stringify(
      {
        skillRoot,
        skillMdChars: skillLength,
        status: failed.length === 0 ? "passed" : "failed",
        checks,
        warnings,
        sha256: hashes,
      },
      null,
      2,
    ),
  );
} else {
  for (const c of checks) {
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
  console.log(`\nResultat : ${checks.length - failed.length} passe(s), ${failed.length} echec(s).`);
}

if (failed.length > 0) process.exit(1);
