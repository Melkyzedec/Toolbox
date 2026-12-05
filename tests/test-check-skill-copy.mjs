import assert from "node:assert/strict";
import { spawnSync } from "node:child_process";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import test from "node:test";
import { fileURLToPath, pathToFileURL } from "node:url";

const checker = fileURLToPath(new URL("../skills/skill-audit-refonte/scripts/check-skill-copy.mjs", import.meta.url));

function fixture(t) {
  const base = fs.mkdtempSync(path.join(os.tmpdir(), "CANARY_TEST_skill_copy_"));
  t.after(() => fs.rmSync(base, { recursive: true, force: true }));
  const root = path.join(base, "demo");
  fs.mkdirSync(root);
  return { base, root };
}

function fillCopy(root) {
  fs.mkdirSync(path.join(root, "references"));
  fs.writeFileSync(path.join(root, "SKILL.md"),
    '---\nname: demo\ndescription: "CANARY_TEST_description"\n---\n[Carte](references/processus.md)\n');
  fs.writeFileSync(path.join(root, "references", "processus.md"),
    "```mermaid\nflowchart LR\n  A --> B\n```\n");
  fs.writeFileSync(path.join(root, "note.txt"), "CANARY_TEST_note");
}

function run(root, flags = ["--json"], nodeArgs = []) {
  const cli = spawnSync(process.execPath, [...nodeArgs, checker, root, ...flags],
    { encoding: "utf8", windowsHide: true, timeout: 15000 });
  if (cli.error) throw cli.error;
  return cli;
}

test("import silencieux du contrôleur avec les arguments d’un autre programme", () => {
  const source = "await import(" + JSON.stringify(pathToFileURL(checker).href) + ");";
  const child = spawnSync(process.execPath, ["--input-type=module", "--eval", source, "--", "CANARY_TEST_programme", "--CANARY_TEST_option"],
    { encoding: "utf8", windowsHide: true, timeout: 15000 });
  if (child.error) throw child.error;
  assert.equal(child.status, 0, child.stderr);
  assert.equal(child.stdout, "");
  assert.equal(child.stderr, "");
});

test("la fonction exportée renvoie le rapport de la CLI et isole les appels successifs", async t => {
  const { checkSkillCopy } = await import(pathToFileURL(checker).href);
  const { root } = fixture(t);
  fillCopy(root);
  fs.writeFileSync(path.join(root, "references", "processus.md"), "CANARY_TEST_carte");
  const strict = checkSkillCopy(root, { profile: "mon-standard" });
  assert.equal(strict.status, "failed");
  assert.deepEqual(JSON.parse(JSON.stringify(strict)), JSON.parse(run(root, ["--json", "--profile", "mon-standard"]).stdout));
  const normal = checkSkillCopy(root);
  assert.deepEqual(JSON.parse(JSON.stringify(normal)), JSON.parse(run(root).stdout));
  assert.equal(normal.status, "passed");
  assert.equal(strict.checks.filter(c => !c.ok).length, 1);
  assert.throws(() => checkSkillCopy(path.join(root, "CANARY_TEST_absent")), /introuvable/i);
  assert.throws(() => checkSkillCopy(root, { profile: "CANARY_TEST_inconnu" }), /profil/i);
});

function failedReport(cli) {
  assert.equal(cli.status, 1);
  assert.ok(cli.stdout.trim(), "Un échec de vérification doit fournir le rapport JSON demandé");
  const report = JSON.parse(cli.stdout);
  assert.equal(report.status, "failed");
  assert.ok(report.checks.some(c => !c.ok));
  return report;
}

function markdownCase(t, body, description = "CANARY_TEST_description") {
  const { root } = fixture(t);
  fillCopy(root);
  fs.writeFileSync(path.join(root, "SKILL.md"),
    "---\nname: demo\ndescription: >\n  " + description + "\n---\n[Carte](references/processus.md)\n\n" + body + "\n");
  return run(root);
}

const mapLink = "[Carte](references/processus.md)";
test("lot13 : la casse du dossier racine suit les règles du système pour les liens internes", t => {
  const cli = markdownCase(t, "[CANARY_TEST_lien](../DEMO/note.txt)");
  if (process.platform === "win32") assert.equal(cli.status, 0, cli.stderr);
  else assert.match(failedReport(cli).checks.find(c => !c.ok).error, /hors du dossier/i);
});

test("lot13 : un dossier voisin de même préfixe reste hors de la copie", t => {
  const { base, root } = fixture(t);
  fillCopy(root);
  const sibling = path.join(base, "demo-CANARY_TEST_voisin");
  fs.mkdirSync(sibling);
  fs.writeFileSync(path.join(sibling, "note.txt"), "CANARY_TEST_note");
  fs.appendFileSync(path.join(root, "SKILL.md"), "[CANARY_TEST_lien](../demo-CANARY_TEST_voisin/note.txt)\n");
  assert.match(failedReport(run(root)).checks.find(c => !c.ok).error, /hors du dossier/i);
});
const mapDiagram = "```mermaid\nflowchart LR\n  A --> B\n```\n";

function mapFixture(t, body, diagram) {
  const { root } = fixture(t);
  fs.writeFileSync(path.join(root, "SKILL.md"),
    '---\nname: demo\ndescription: "CANARY_TEST_description"\n---\n' + body + "\n");
  if (diagram !== null) {
    fs.mkdirSync(path.join(root, "references"));
    fs.writeFileSync(path.join(root, "references", "processus.md"), diagram);
  }
  return root;
}

for (const [label, body, diagram, reason] of [
  ["carte absente", "CANARY_TEST_corps", null, /processus\.md absent/i],
  ["diagramme absent", mapLink, "CANARY_TEST_carte", /Mermaid absent/i],
  ["carte sans renvoi", "CANARY_TEST_corps", mapDiagram, /SKILL\.md ne reference pas/i],
]) {
  test("cartographie : " + label + " selon le profil", t => {
    const root = mapFixture(t, body, diagram);
    const normal = run(root);
    assert.equal(normal.status, 0);
    const report = JSON.parse(normal.stdout);
    assert.equal(report.status, "passed");
    assert.ok(report.warnings.some(w => reason.test(w)));
    const text = run(root, []);
    assert.equal(text.status, 0);
    assert.match(text.stdout, reason);
    assert.doesNotMatch(text.stdout, /^PASS: 3\./m);
    const strict = failedReport(run(root, ["--profile", "mon-standard", "--json"]));
    assert.match(strict.checks.find(c => !c.ok && c.name.startsWith("3.")).error, reason);
  });
}

test("cartographie : un lien publié vers une carte absente reste cassé", t => {
  const root = mapFixture(t, mapLink, null);
  const report = failedReport(run(root));
  assert.deepEqual(report.checks.filter(c => !c.ok).map(c => c.name.slice(0, 2)), ["2."]);
  assert.match(report.checks.find(c => !c.ok).error, /Lien casse/);
  assert.ok(report.warnings.some(w => w.includes("processus.md")));
});

test("cartographie : carte complète, profil strict avant le dossier", t => {
  const root = mapFixture(t, mapLink, mapDiagram);
  const cli = spawnSync(process.execPath, [checker, "--profile", "mon-standard", root, "--json"],
    { encoding: "utf8", windowsHide: true });
  assert.equal(cli.status, 0, cli.stderr);
  assert.deepEqual(JSON.parse(cli.stdout).warnings, []);
});

for (const args of [["--profile"], ["--profile", "CANARY_TEST_inconnu"]]) {
  test("cartographie : profil invalide " + args.join(" "), t => {
    const root = mapFixture(t, mapLink, mapDiagram);
    const cli = run(root, args);
    assert.equal(cli.status, 2);
    assert.match(cli.stderr, /--profile/);
  });
}

for (const [label, body, description] of [
  ["flèche et comparaisons dans la description", "", "CANARY_TEST_Red -> Green avec 2 < 3 et 5 > 4"],
  ["lien cité dans du code en ligne", "Exemple : `[cité](CANARY_TEST_absent.md)`, puis [réel](note.txt)."],
  ["code en ligne sur deux lignes", "Exemple : ``du `code`\n[cité](CANARY_TEST_absent.md)``."],
  ["bloc de quatre accents contenant trois accents", "````md\n```\n[cité](CANARY_TEST_absent.md)\n````"],
  ["bloc délimité par des tildes", "~~~md\n[cité](CANARY_TEST_absent.md)\n~~~"],
  ["bloc de code indenté", "Exemple :\n\n    [cité](CANARY_TEST_absent.md)"],
  ["bloc de code dans une citation", "> ~~~md\n> [cité](CANARY_TEST_absent.md)\n> ~~~"],
  ["liens avec titres", '[A](note.txt "Titre (local)") et [B](note.txt \'Titre\') et [C](note.txt (Titre))'],
  ["destination entre chevrons avec titre", '[A](<references/processus.md> "Titre")'],
]) {
  test("Markdown accepté : " + label, t => {
    const cli = markdownCase(t, body, description);
    assert.equal(cli.status, 0, cli.stdout + cli.stderr);
    assert.equal(JSON.parse(cli.stdout).status, "passed");
  });
}

for (const [label, body] of [
  ["après une clôture de code", "```md\n[cité](CANARY_TEST_cite.md)\n```\n[réel](CANARY_TEST_absent.md)"],
  ["avec un libellé en code et un titre", '[`réel`](CANARY_TEST_absent.md "Titre")'],
  ["après un accent isolé", "Accent isolé ` puis [réel](CANARY_TEST_absent.md)."],
  ["dans un paragraphe de liste indenté", "- Élément\n\n    [réel](CANARY_TEST_absent.md)"],
  ["après la fin d’une citation", "> ~~~md\n> [cité](CANARY_TEST_cite.md)\n\n[réel](CANARY_TEST_absent.md)"],
]) {
  test("lien cassé détecté " + label, t => {
    const report = failedReport(markdownCase(t, body));
    const failure = report.checks.find(c => c.name.startsWith("2."));
    assert.equal(failure.ok, false);
    assert.match(failure.error, /Lien casse .* -> CANARY_TEST_absent\.md$/);
  });
}

test("balise HTML refusée dans la description", t => {
  const report = failedReport(markdownCase(t, "", 'CANARY_TEST_balise <span title="texte">exemple</span>'));
  assert.ok(report.checks.some(c => c.name.startsWith("1.") && !c.ok));
});

test("copie vide : signaler zéro fichier, sans contrôle réussi par défaut", t => {
  const { root } = fixture(t);
  const report = failedReport(run(root));
  assert.ok(report.checks.every(c => !c.ok));
  assert.match(report.checks.map(c => c.error).join(" "), /aucun fichier/i);
  assert.deepEqual(report.sha256, {});
  const text = run(root, []);
  assert.equal(text.status, 1);
  assert.match(text.stderr, /aucun fichier/i);
  assert.doesNotMatch(text.stdout, /^PASS:/m);
});

test("copie sans Markdown : aucun contrôle Markdown ne passe à vide", t => {
  const { root } = fixture(t);
  fs.writeFileSync(path.join(root, "note.txt"), "CANARY_TEST_note");
  const report = failedReport(run(root));
  assert.ok(!report.checks.some(c => /^[24]\./.test(c.name) && c.ok));
});

test("parcours interrompu par une jonction : aucun contrôle sur une liste incomplète", t => {
  const { root, base } = fixture(t);
  fillCopy(root);
  const other = path.join(base, "CANARY_TEST_autre");
  fs.mkdirSync(other);
  fs.symlinkSync(other, path.join(root, "lien"), process.platform === "win32" ? "junction" : "dir");
  const report = failedReport(run(root));
  assert.match(report.checks.find(c => !c.ok).error, /lien|jonction/i);
  assert.ok(report.checks.every(c => !c.ok));
});

for (const rel of ["SKILL.md", "note.txt"]) {
  test("copie partiellement illisible : rapport d'échec pour " + rel, t => {
    const { root, base } = fixture(t);
    fillCopy(root);
    // Simuler le refus du système sans changer les permissions du poste.
    const preload = path.join(base, "CANARY_TEST_refus.cjs");
    fs.writeFileSync(preload, [
      'const fs = require("node:fs");',
      'const read = fs.readFileSync;',
      'fs.readFileSync = function (file, ...args) {',
      '  if (file === ' + JSON.stringify(path.join(root, rel)) + ') {',
      '    throw Object.assign(new Error("CANARY_TEST_detail_interne"), {code: "EACCES"});',
      '  }',
      '  return read.call(fs, file, ...args);',
      '};',
    ].join("\n"));
    const nodeArgs = ["--require", preload];
    const report = failedReport(run(root, ["--json"], nodeArgs));
    assert.ok(report.checks.some(c => !c.ok && c.error.includes(rel)));
    assert.ok(!Object.hasOwn(report.sha256, rel));
    const text = run(root, [], nodeArgs);
    assert.equal(text.status, 1);
    assert.match(text.stderr, /FAIL:/);
    assert.ok(text.stderr.includes(rel));
  });
}

test("copie valide : vérifier les quatre contrôles et les trois empreintes", t => {
  const { root } = fixture(t);
  fillCopy(root);
  const cli = run(root);
  assert.equal(cli.status, 0, cli.stderr);
  const report = JSON.parse(cli.stdout);
  assert.equal(report.status, "passed");
  assert.ok(report.checks.every(c => c.ok));
  for (const id of ["1.", "2.", "3.", "4."]) assert.ok(report.checks.some(c => c.name.startsWith(id)));
  assert.deepEqual(Object.keys(report.sha256).sort(), ["SKILL.md", "note.txt", "references/processus.md"]);
  for (const digest of Object.values(report.sha256)) assert.match(digest, /^[0-9a-f]{64}$/);
});

const canaryUser = "CANARY_TEST_personne";
const assistant = "Gemini";
const credit = (phrase, name = assistant) => phrase + " " + name;
const windowsHome = ["Q:", "Users", canaryUser, "note"].join("\\");
const unixHome = ["", "home", canaryUser, "note"].join("/");

for (const [label, file, content, error] of [
  ["profil Windows dans un script PowerShell", "outil.ps1", windowsHome, /chemin priv/i],
  ["profil Windows échappé dans du JavaScript", "outil.mjs", JSON.stringify(windowsHome), /chemin priv/i],
  ["profil Unix dans du Python", "outil.py", unixHome, /chemin priv/i],
  ["dossier personnel sur un autre lecteur", "note.md", ["Q:", "CANARY_TEST_espace", "Documents", "note"].join("/"), /chemin priv/i],
  ["script sans extension avec interpréteur", "outil", "#!/bin/sh\n# " + unixHome, /chemin priv/i],
  ["BOM UTF-8 dans un script", "outil.cjs", "\uFEFF// CANARY_TEST_bom", /BOM/],
  ["aide en anglais", "note.md", credit("With help from"), /attribution/i],
  ["crédit en français", "outil.py", "# " + credit("Co-écrit avec"), /attribution/i],
  ["nom de session", "note.md", ["Claude", "Session"].join("-") + ": CANARY_TEST_session", /attribution/i],
  ["crédit dans une ligne d’attribution Git", "outil.sh", "# " + credit(["Assisted", "by:"].join("-")), /attribution/i],
  ["partage Windows nommé", "outil.py", ["", "", "CANARY_TEST_serveur", "CANARY_TEST_partage", "note"].join("\\"), /chemin priv/i],
  ["script Windows encodé en UTF-16", "outil.ps1", Buffer.from("\uFEFF# " + windowsHome, "utf16le"), /chemin priv/i],
  ["profil Windows dans un fichier de commandes", "outil.cmd", windowsHome, /chemin priv/i],
  ["contribution d’un assistant dans une ligne signée", "note.md",
    ["Co-Authored", "By: CANARY_TEST_nom (" + assistant + ")"].join("-"), /attribution/i],
]) {
  test("contrôle 4 refuse " + label, t => {
    const { root } = fixture(t);
    fillCopy(root);
    fs.writeFileSync(path.join(root, file), content);
    const report = failedReport(run(root));
    const check = report.checks.find(c => c.name.startsWith("4."));
    assert.equal(check.ok, false);
    assert.match(check.error, error);
    assert.ok(check.error.includes(file));
    assert.ok(!check.error.includes(canaryUser));
  });
}

for (const [label, content] of [
  ["processus automatique et outil cité", credit("Generated by", "CANARY_TEST_build") + ". Compatible avec " + assistant + "."],
  ["auteur synthétique", credit(["Co-Authored", "By:"].join("-"), "CANARY_TEST_personne <canary@example.test>")],
  ["chemins portables et URL", "$HOME/Documents/CANARY_TEST_note et https://example.test/home/CANARY_TEST_doc/"],
  ["chemin de programme Windows échappé", JSON.stringify(["Q:", "Windows", "System32"].join("\\"))],
]) {
  test("contrôle 4 accepte " + label, t => {
    const cli = markdownCase(t, content);
    assert.equal(cli.status, 0, cli.stdout + cli.stderr);
  });
}

test("l'autocontrôle applique la même règle aux scripts ajoutés à la skill", t => {
  const { root } = fixture(t);
  fs.cpSync(path.dirname(path.dirname(checker)), root, { recursive: true });
  fs.writeFileSync(path.join(root, "scripts", "CANARY_TEST_note.py"), "# " + unixHome);
  const cli = spawnSync(process.execPath, [path.join(root, "scripts", "self-check.mjs")],
    { encoding: "utf8", windowsHide: true });
  if (cli.error) throw cli.error;
  assert.equal(cli.status, 1);
  assert.match(cli.stderr, /FAIL: 7\./);
  assert.ok(cli.stderr.includes("CANARY_TEST_note.py"));
  assert.ok(!cli.stderr.includes(canaryUser));
});
