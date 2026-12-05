import assert from "node:assert/strict";
import { execFileSync } from "node:child_process";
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
  assert.match(all, /Trois sc[eé]narios|3 comparaisons/i, "3 scenarios temoin/candidat manquants");
  assert.match(all, /calibration/i, "Calibration decouverte vs chargement manquante");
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
  const guide = fs.readFileSync(path.join(SKILL_ROOT, "SKILL.md"), "utf-8");
  assert.ok(guide.split(/\r?\n/).some(line => line.includes("references/processus.md") && /carte humaine/i.test(line)),
    "Préciser l’usage humain de la cartographie à côté de son lien");
  const proc = fs.readFileSync(path.join(SKILL_ROOT, "references/processus.md"), "utf-8");
  assert.match(proc, /```mermaid\r?\nflowchart /i, "Diagramme Mermaid flowchart manquant dans processus.md");
});

check("7. Zero chemin prive (/ ou \\) ni credit d'auteur assistant dans toute la skill", () => {
  const checker = path.join(__dirname, "check-skill-copy.mjs");
  let output;
  try {
    output = execFileSync(process.execPath, [checker, SKILL_ROOT, "--json"], { encoding: "utf8", windowsHide: true });
  } catch (error) {
    if (error.status !== 1 || !error.stdout) throw error;
    output = error.stdout;
  }
  const { checks } = JSON.parse(output);
  const hygiene = checks.find(result => result.name.startsWith("4."));
  assert.ok(hygiene?.ok, hygiene?.error ?? "Inventaire incomplet, contrôle 4 indisponible");
});

check("8. Essais presentes comme un test de fumee qualitatif, sans ancien protocole chiffre", () => {
  const read = (rel) => fs.readFileSync(path.join(SKILL_ROOT, rel), "utf-8");
  const skill = read("SKILL.md");
  const e4 = read("references/etape-4-verdict-et-revue.md");
  const all = ALL_MD.map(read).join("\n");
  assert.match(skill, /test de fum[eé]e/i, "SKILL.md doit presenter les essais comme un test de fumee");
  assert.match(e4, /test de fum[eé]e qualitatif/i, "etape-4 doit qualifier le resultat de test de fumee qualitatif");
  assert.doesNotMatch(all, /refonte prouv[eé]e/i, "Vocabulaire 'refonte prouvee' encore present");
  assert.doesNotMatch(all, /\b10\/10\b|\b10 demandes\b|score de d[eé]clenchement/i, "Ancien seuil chiffre (10/10, 10 demandes, score) encore present");
});

check("9. Audit leger par defaut, catalogue complet actif et 3 a 5 demandes pieges", () => {
  const read = (rel) => fs.readFileSync(path.join(SKILL_ROOT, rel), "utf-8");
  const skill = read("SKILL.md");
  const e1 = read("references/etape-1-cadrage-et-recette.md");
  const e3 = read("references/etape-3-essais-isoles.md");
  assert.match(skill, /Audit l[eé]ger[^\n]{0,60}par d[eé]faut/i, "SKILL.md doit proposer l'Audit leger par defaut");
  assert.match(e1, /Audit l[eé]ger[^\n]{0,60}par d[eé]faut/i, "etape-1 doit proposer l'Audit leger par defaut");
  assert.match(e3, /catalogue complet/i, "etape-3 doit garder le catalogue complet actif pendant le test de declenchement");
  assert.match(e1, /3 [àa] 5 demandes pi[eè]ges/i, "etape-1 doit prevoir 3 a 5 demandes pieges");
});

check("10. Demandes de diagnostic separees des demandes de notation", () => {
  const read = (rel) => fs.readFileSync(path.join(SKILL_ROOT, rel), "utf-8");
  const e1 = read("references/etape-1-cadrage-et-recette.md");
  const e4 = read("references/etape-4-verdict-et-revue.md");
  assert.match(e1, /demandes de diagnostic/i, "etape-1 doit lister les demandes de diagnostic");
  assert.match(e1, /demandes de notation/i, "etape-1 doit lister a part les demandes de notation");
  const section4 = e4.split(/\r?\n/).find(line => /^4\. /.test(line)) ?? "";
  assert.match(section4, /diagnostic/i, "Section 4 du rapport : resultats de diagnostic manquants");
  assert.match(section4, /notation/i, "Section 4 du rapport : resultats de notation separes manquants");
});

check("11. Audit leger avec rapport court plutot que le gabarit complet", () => {
  const e4 = fs.readFileSync(path.join(SKILL_ROOT, "references/etape-4-verdict-et-revue.md"), "utf-8");
  assert.match(e4, /Audit l[eé]ger[^\n]{0,120}rapport court/i, "etape-4 doit prevoir un rapport court en Audit leger");
  assert.match(e4, /rapport court[^\n]{0,200}sections? 1[^\n]{0,40}3[^\n]{0,40}6[^\n]{0,40}7/i, "Le rapport court doit lister ses sections (1, 3, 6, 7)");
});

console.log(`\nResultat : ${passed} passe(s), ${failed} echec(s).`);
if (failed > 0) process.exit(1);
