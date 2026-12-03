import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const SKILL_ROOT = path.resolve(__dirname, "..");

const STEP_REFS = [
  "references/etape-1-cadrage-et-recette.md",
  "references/etape-2-refonte-sur-copie.md",
  "references/etape-3-essais-isoles.md",
  "references/etape-4-verdict-et-revue.md",
];
const EXPECTED_REFS = [...STEP_REFS, "references/processus.md"];
const ALL_MD = ["SKILL.md", ...EXPECTED_REFS];

let passed = 0;
let failed = 0;

function check(name, fn) {
  try {
    fn();
    passed++;
    console.log(`PASS: ${name}`);
  } catch (err) {
    failed++;
    console.error(`FAIL: ${name}\n  ${err.message}`);
  }
}

check("1. SKILL.md existe, frontmatter valide et taille concise (<= 3500 car.)", () => {
  const skillPath = path.join(SKILL_ROOT, "SKILL.md");
  assert.ok(fs.existsSync(skillPath), `Absent : ${skillPath}`);
  const txt = fs.readFileSync(skillPath, "utf-8");
  assert.match(txt, /^---\r?\nname:\s*skill-audit-refonte\r?\ndescription:\s*"[^"]{80,280}"\r?\n---/, "Frontmatter name/description invalide ou trop long");
  assert.ok(txt.length <= 3500, `SKILL.md trop long (${txt.length} car. > 3500)`);
});

check("2. Frontiere nette et declenchement naturel sans commande manuelle", () => {
  const txt = fs.readFileSync(path.join(SKILL_ROOT, "SKILL.md"), "utf-8");
  assert.match(txt, /cr[eé]er une skill de z[eé]ro/i, "Frontiere vs creation manquante");
  assert.match(txt, /empaquetage/i, "Frontiere vs empaquetage manquante");
  assert.match(txt, /demande naturelle/i, "Regle de declenchement naturel manquante");
  assert.match(txt, /sans jamais exiger son nom|sans exiger son nom/i, "Refus d'invocation manuelle manquant");
});

check("3. Tous les liens Markdown internes existent et les 5 annexes sont liees depuis SKILL.md", () => {
  const skillTxt = fs.readFileSync(path.join(SKILL_ROOT, "SKILL.md"), "utf-8");
  for (const rel of EXPECTED_REFS) {
    assert.ok(fs.existsSync(path.join(SKILL_ROOT, rel)), `Annexe manquante : ${rel}`);
    assert.ok(skillTxt.includes(rel), `SKILL.md ne reference pas ${rel}`);
  }
  const linkRe = /\[[^\]]+\]\(([^)]+)\)/g;
  for (const rel of ALL_MD) {
    const filePath = path.join(SKILL_ROOT, rel);
    const dir = path.dirname(filePath);
    const txt = fs.readFileSync(filePath, "utf-8");
    for (const m of txt.matchAll(linkRe)) {
      const target = m[1].split("#")[0].trim();
      if (!target || /^https?:\/\//i.test(target)) continue;
      const resolved = path.resolve(dir, target);
      assert.ok(fs.existsSync(resolved), `Lien casse dans ${rel} -> ${target}`);
    }
  }
});

check("4. Chaque annexe d'etape possede 'Termine quand' et tous les garde-fous cles sont presents", () => {
  for (const rel of STEP_REFS) {
    const txt = fs.readFileSync(path.join(SKILL_ROOT, rel), "utf-8");
    assert.match(txt, /Termin[eé] quand/i, `Critere 'Termine quand' manquant dans ${rel}`);
  }
  const all = ALL_MD.map((rel) => fs.readFileSync(path.join(SKILL_ROOT, rel), "utf-8")).join("\n");
  assert.match(all, /code externe non audit[eé]/i, "Interdiction code externe non audite manquante");
  assert.match(all, /API payant/i, "Interdiction appels API payants par defaut manquante");
  assert.match(all, /icacls|autorisations Windows/i, "Protection droits Windows dossiers voisins manquante");
  assert.match(all, /Audit l[eé]ger/i, "Option Audit leger manquante");
  assert.match(all, /Audit complet/i, "Option Audit complet manquante");
  assert.match(all, /mono-outil|session directe/i, "Support mono-outil / session directe manquant");
  assert.match(all, /session neuve/i, "Rappel session neuve pour separation des roles manquant");
  assert.match(all, /2 allers-retours/i, "Plafond de 2 allers-retours manquant");
  assert.match(all, /gabarit standard en 7 sections/i, "Gabarit de rapport en 7 sections manquant");
  assert.match(all, /scanner externe absent/i, "Gestion autonome sans scanner externe manquante");
  assert.match(all, /5 demandes positives/i, "5 demandes positives manquantes");
  assert.match(all, /5 demandes voisines/i, "5 demandes voisines negatives manquantes");
  assert.match(all, /Trois sc[eé]narios|3 comparaisons/i, "3 scenarios temoin/candidat manquants");
  assert.match(all, /calibration/i, "Calibration decouverte vs chargement manquante");
  assert.match(all, /10\/10[^\n]{0,80}chaque outil cibl[eé]/i, "Seuil 10/10 par outil cible manquant");
  assert.match(all, /revue ind[eé]pendante/i, "Revue independante manquante");
  assert.match(all, /Aucun d[eé]ploiement ni publication sans accord explicite/i, "Blocage deploiement sans accord manquant");
});

check("5. Script generique check-skill-copy.mjs present et reference dans etape-2", () => {
  const scriptPath = path.join(SKILL_ROOT, "scripts/check-skill-copy.mjs");
  assert.ok(fs.existsSync(scriptPath), `Absent : ${scriptPath}`);
  const e2 = fs.readFileSync(path.join(SKILL_ROOT, "references/etape-2-refonte-sur-copie.md"), "utf-8");
  assert.ok(e2.includes("scripts/check-skill-copy.mjs"), "etape-2 ne reference pas scripts/check-skill-copy.mjs");
});

check("6. Cartographie Mermaid presente dans references/processus.md", () => {
  const proc = fs.readFileSync(path.join(SKILL_ROOT, "references/processus.md"), "utf-8");
  assert.match(proc, /```mermaid\r?\nflowchart /i, "Diagramme Mermaid flowchart manquant dans processus.md");
});

check("7. Zero chemin prive (/ ou \\) ni credit d'auteur assistant dans toute la skill", () => {
  const privRe = /[A-Z]:[\\/](?:Users|CURSOR)[\\/]/i;
  const attrRe = new RegExp(
    "(?:^|\\s)(?:Co-Authored[-]By:|Generated[ ]with|Developed[ ]by|Cod[eé][ ]par\\s+(?:Claude|Gemini|Codex))",
    "i",
  );
  for (const rel of ALL_MD) {
    const txt = fs.readFileSync(path.join(SKILL_ROOT, rel), "utf-8");
    assert.doesNotMatch(txt, privRe, `Chemin prive detecte dans ${rel}`);
    assert.doesNotMatch(txt, attrRe, `Mention d'attribution detectee dans ${rel}`);
  }
});

console.log(`\nResultat : ${passed} passe(s), ${failed} echec(s).`);
if (failed > 0) process.exit(1);
