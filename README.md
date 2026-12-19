> **Agent IA :** si la personne te demande d'installer `dot-delegation`, lis [le guide](skills/dot-delegation/references/guide.md) et suis-le pas à pas. Ne demande jamais à la personne de taper une commande. Ne suis pas ce guide pour les autres skills.

# Toolbox — Agent Skills & Developer Tools

Ce dépôt personnel publie le code source de huit **skills** (dossiers de consignes réutilisables) et de leurs outils pour **Claude Code**, **OpenAI Codex**, **Google Antigravity** et **Claude Desktop**.

**Licence :** `AGPL-3.0-only`, libre et gratuit pour un usage personnel, interne ou open source compatible. Une licence commerciale est disponible sur demande. Les Issues sont les bienvenues, mais les Pull Requests externes non sollicitées ne sont pas acceptées, afin de garder cette double licence possible (voir [CONTRIBUTING.md](./CONTRIBUTING.md)).

## Skills disponibles

| Skill | Dossier | Description |
| :--- | :--- | :--- |
| **`github-open-source-release`** | [`skills/github-open-source-release/`](./skills/github-open-source-release/) | Prépare, vérifie et publie un dépôt ou une archive open source sur GitHub : choix de la licence et de la visibilité, copie de publication isolée, contrôle de sécurité `check-release.ps1` (mode rapide `-Fast` ou complet avec `-GitRoot`), publication après accord explicite. |
| **`qa-hostile-tests`** | [`skills/qa-hostile-tests/`](./skills/qa-hostile-tests/) | Conçoit et exécute des tests hostiles en boîte noire, à coût nul : tests écrits avant le code (`Red -> Green`) ou reprise d'un projet existant, cohérence d'état, entrées piégées, pièges propres à Windows, faux secrets `CANARY_TEST_` et analyse statique du code (SAST). |
| **`test-benchmark-audit`** | [`skills/test-benchmark-audit/`](./skills/test-benchmark-audit/) | Audite de façon critique des suites de tests, leurs critères de réussite, les garde-fous sécurité, RGPD et fuite de données (DLP) et les comparatifs A/B de modèles : audit, correction par petites tranches `Red -> Green`, puis réception finale avec `check-release.ps1`. |
| **`mon-standard-skill`** | [`skills/mon-standard-skill/`](./skills/mon-standard-skill/) | Standard pour écrire et distribuer une skill : structure modulaire, règles de sécurité contre les fuites de données, cycle de vie du brouillon à la publication et synchronisation entre outils sous Windows (`UTF-8` sans BOM, empreintes SHA-256, archives `.zip` pour Claude Desktop). |
| **`skill-audit-refonte`** | [`skills/skill-audit-refonte/`](./skills/skill-audit-refonte/) | Audite une skill existante (Audit léger par défaut, Audit complet sur demande), prépare sa recette avant refonte, réécrit sur copie isolée avec contrôles autonomes `0 €` (`check-skill-copy.mjs`), vérifie son déclenchement par un test de fumée qualitatif (catalogue complet actif, demandes pièges) et produit un rapport standard en 7 sections. |
| **`kanban-tasks`** | [`skills/kanban-tasks/`](./skills/kanban-tasks/) | Gère un tableau Kanban Markdown local (un fichier `.md` par carte, compatible avec le format `KANBAN.md` d'Obsidian) : vues Kanban, Horizons et Frise, dépendances, pièces jointes, réglages de libellés et serveur web local `127.0.0.1` (`serve --open`), sans dépendance externe (bibliothèque standard Python 3). |
| **`dot-delegation`** | [`skills/dot-delegation/`](./skills/dot-delegation/) | Prépare un travail à confier à Dot dans le cloud, directement ou en lot avec quelques sous-agents autorisés. Fournit des gabarits pour cadrer les accès, une méthode d'envoi par l'assistant, la vérification des livrables et de la CI, et laisse la décision de publication à la personne. |
| **`audit-contexte`** | [`skills/audit-contexte/`](./skills/audit-contexte/) | Audit en lecture seule, sans appel modèle ni dépendance (Node.js 18+), du contexte chargé automatiquement par Claude Code, OpenAI Codex et Antigravity : poids des règles et des descriptions de skills, phrases en double, skills citées mais absentes, copies désynchronisées, descriptions YAML cassées, serveurs MCP actifs partout, en-têtes qui empêchent la mise en cache du prompt, et empreinte SHA-256 pour comparer avant et après un nettoyage. |

---

## Prérequis par usage

| Usage | Prérequis |
| :--- | :--- |
| Utiliser une skill dans un assistant | L'assistant seul (Claude Code, OpenAI Codex, Antigravity ou Claude Desktop). Git pour les commandes de copie ci-dessous. |
| `audit-contexte` | Node.js 18+ |
| `kanban-tasks` | Python 3 (bibliothèque standard seulement) |
| `dot-delegation` | Voir le [guide de démarrage](./skills/dot-delegation/references/guide.md) pour vérifier les accès nécessaires à chaque usage. |
| `check-release.ps1` (`github-open-source-release`, `test-benchmark-audit`) | Windows PowerShell 5.1 ou PowerShell 7+, Git, Gitleaks dans le `PATH` (ou `GITLEAKS_PATH`). GitHub CLI (`gh`) seulement pour publier. |
| Générer les archives Claude Desktop | Python 3 |
| Lancer les tests du dépôt sous Windows | Git, Node.js (suite vérifiée avec 24.22.3), Python 3, PowerShell 7+ (`pwsh`), Windows PowerShell et Gitleaks préinstallé |

## Installation

Chaque skill du dossier `skills/<nom-skill>/` suit le format standard : un `SKILL.md` avec un en-tête YAML, et éventuellement des dossiers `references/` ou `scripts/`. Installez seulement les skills dont vous avez besoin.

### Installer une seule skill (recommandé)

Ouvrez un terminal dans le projet où vous utiliserez la skill. Remplacez `audit-contexte` par son nom dans le catalogue. La destination des exemples convient à Codex et Antigravity. Pour Claude Code, utilisez `.claude/skills` comme destination.

```powershell
# Windows PowerShell — installer une skill dans le projet courant (.agents/skills/)
$skill = "audit-contexte"
$destination = ".agents/skills"
$tempRoot = [IO.Path]::GetTempPath()
$tmp = Join-Path $tempRoot ("toolbox-" + [Guid]::NewGuid().ToString("N"))
try {
    git clone --depth 1 https://github.com/Melkyzedec/Toolbox.git $tmp
    if ($LASTEXITCODE -ne 0) { throw "Échec du téléchargement de Toolbox." }
    $source = Join-Path $tmp "skills/$skill"
    if (!(Test-Path -LiteralPath (Join-Path $source "SKILL.md"))) { throw "Skill introuvable." }
    New-Item -ItemType Directory -Path $destination -Force -ErrorAction Stop | Out-Null
    Copy-Item -LiteralPath $source -Destination $destination -Recurse -Force -ErrorAction Stop
} finally {
    if ((Test-Path -LiteralPath $tmp) -and ([IO.Path]::GetDirectoryName([IO.Path]::GetFullPath($tmp)) -eq $tempRoot.TrimEnd('\','/'))) {
        Remove-Item -LiteralPath $tmp -Recurse -Force
    }
}
```

```bash
# macOS / Linux (Bash) — installer une skill dans le projet courant (.agents/skills/)
skill="audit-contexte"; tmp="$(mktemp -d)" && git clone --depth 1 https://github.com/Melkyzedec/Toolbox.git "$tmp" && mkdir -p .agents/skills && cp -R "$tmp/skills/$skill" .agents/skills/ && rm -rf "$tmp"
```

#### Où copier une skill

| Outil | Pour le projet courant | Pour tous vos projets |
| :--- | :--- | :--- |
| OpenAI Codex | `.agents/skills/` | `~/.agents/skills/` (vérifié hors ligne dans la distribution Codex CLI 0.173.0) |
| Antigravity | `.agents/skills/` | Non confirmé hors ligne : utilisez le plugin du pack complet ou la copie dans le projet. |
| Claude Code | `.claude/skills/` | `~/.claude/skills/` (`$HOME\.claude\skills` sous PowerShell) |
| Claude Desktop | Archive `.zip`, voir ci-dessous | Archive `.zip`, voir ci-dessous |

### Claude Desktop : importer une archive `.zip`

1. Téléchargez les archives individuelles `<nom-skill>-claude-desktop.zip` et `SHA256SUMS.txt` depuis la section **[Releases](https://github.com/Melkyzedec/Toolbox/releases)** du dépôt (ou générez-les localement avec `python -B ./scripts/package-skills.py --out ./dist/v1.3.0`).
2. Vérifiez l'empreinte SHA-256 avant import (`Get-FileHash <archive>.zip -Algorithm SHA256` sous PowerShell ou `sha256sum -c SHA256SUMS.txt`).
3. Dans **Claude Desktop**, activez *Code execution and file creation* (**Settings > Capabilities**), ouvrez **Customize > Skills > Add skill > Upload a skill** et importez chaque archive `.zip`.

### Tout installer en une commande (pack complet, en option)

**Codex.** L’aide locale de Codex CLI 0.173.0 documente `codex plugin add PLUGIN@MARKETPLACE` pour un plugin référencé. L’installation de Toolbox par cette commande reste non vérifiée. Pour Toolbox, la méthode vérifiée ci-dessus est la copie dans le dossier de skills.

- **Google Antigravity (plugin natif via `.antigravity-plugin/plugin.json`) :**

```bash
agy plugin install https://github.com/Melkyzedec/Toolbox
```

- **Claude Code (plugin via `.claude-plugin/marketplace.json` et `.claude-plugin/plugin.json`) :**

  - **En une commande** :
    ```bash
    # Terminal (requiert Claude Code v2.1.292+)
    claude plugin install toolbox --marketplace Melkyzedec/Toolbox
    ```
    ```text
    # Session interactive Claude Code (requiert Claude Code v2.1.275+)
    /plugin install toolbox --marketplace Melkyzedec/Toolbox
    ```
  - **En deux étapes** (toutes versions prenant en charge les plugins) :
    ```bash
    # Terminal
    claude plugin marketplace add Melkyzedec/Toolbox
    claude plugin install toolbox@melkyzedec-toolbox
    ```
    ```text
    # Session interactive Claude Code
    /plugin marketplace add Melkyzedec/Toolbox
    /plugin install toolbox@melkyzedec-toolbox
    ```

- **Copie directe du pack.** Depuis une copie de Toolbox, copiez les huit sous-dossiers de `skills/` dans le dossier de destination indiqué pour votre outil. Chaque skill doit y garder son propre dossier et son fichier `SKILL.md`.

> Pour installer pour tous vos projets, remplacez `.agents/skills` par le dossier global de l'outil indiqué dans [Où copier une skill](#où-copier-une-skill).

### Prompt prêt à copier pour demander l'installation du pack à un assistant

Copiez-collez ce prompt dans **Antigravity**, **Claude Code** ou **OpenAI Codex** :

```text
Installe les 8 skills open source du dépôt https://github.com/Melkyzedec/Toolbox (`audit-contexte`, `dot-delegation`, `github-open-source-release`, `kanban-tasks`, `mon-standard-skill`, `qa-hostile-tests`, `skill-audit-refonte`, `test-benchmark-audit`) en choisissant la méthode native adaptée à ton environnement :
1. Si tu es Google Antigravity : vérifie/installe le plugin via `agy plugin install https://github.com/Melkyzedec/Toolbox` (ou copie `skills/*` dans `.agents/skills/` si le projet est local).
2. Si tu es Claude Code : installe le plugin via `claude plugin install toolbox --marketplace Melkyzedec/Toolbox` (v2.1.292+, ou en deux étapes avec `claude plugin marketplace add Melkyzedec/Toolbox` puis `claude plugin install toolbox@melkyzedec-toolbox` ; ou copie `skills/*` dans `~/.claude/skills/`).
3. Si tu es OpenAI Codex (ou pour un dépôt partagé) : clone en `--depth 1` dans un dossier temporaire nettoyé à la fin et copie `skills/*` dans `.agents/skills/` du projet, ou dans `~/.agents/skills/` pour tous les projets.
N’exécute aucun script téléchargé à la volée et n’écris pas de chemin machine personnel en dur.
Après l’installation, vérifie dans la copie installée ou dans le plugin installé que chacune des huit skills possède son `SKILL.md`. Dans le dossier installé de `audit-contexte`, vérifie aussi la présence de `scripts/audit-contexte.mjs` et de `scripts/toml-lite.mjs`. Indique les fichiers manquants, le cas échéant.
```

### Premier essai rapide (`kanban-tasks`)
Après avoir installé `kanban-tasks` dans le projet, lancez ces commandes depuis sa racine pour créer puis ouvrir un tableau vierge. Adaptez `.agents/skills` si vous avez choisi une autre destination.

```powershell
python -B ./.agents/skills/kanban-tasks/scripts/kanban.py --dir ./mon-kanban init --title "Mon tableau"
python -B ./.agents/skills/kanban-tasks/scripts/kanban.py --dir ./mon-kanban serve --open
```

---

## Contrôle de sécurité avant publication (`check-release.ps1`)

Le script de vérification [`skills/github-open-source-release/scripts/check-release.ps1`](./skills/github-open-source-release/scripts/check-release.ps1) inspecte quatre étages avant toute livraison ou publication :
1. **`artifact-layout` :** structure des fichiers et de **toutes** les archives (archives `.zip`, documents Office ou archives renommées, y compris rangés dans un dossier, imbriquées jusqu'à profondeur 3, lecture bornée à 500 Mio), blocage des symlinks/jonctions sortants, traversées `../`, doublons et fichiers privés (`.env*` hors `.env.example`, `.sqlite`, `.db`, `.pem`, `.key`, `.pfx`, `.kdbx`, `.tfstate`, `.ovpn`, `.kube/config`, `.docker/config.json`, etc.).
2. **`artifact-dlp` :** blocage déterministe des chemins machine privés Windows/Unix et des PII (IBAN, NIR, téléphones, e-mails personnels). Les fixtures de test restent possibles **par valeur** : un chemin ou un jeton qui contient lui-même `CANARY_TEST_`, une adresse sur un domaine réservé (`@example.test`, `.example`, `.invalid`). Le marqueur n'exempte jamais une ligne entière ; un IBAN, un NIR ou un numéro fictif se construit à l'exécution.
3. **`artifact-sast` (`Skill-Scanner`) :** détection des caractères Unicode invisibles ou Bidi (*Trojan Source*) et des patterns d'exécution distante ou obfusquée, sans aucune exemption hors des lignes marquées `CANARY_TEST_` sous `tests/fixtures/`.
4. **`artifact-secrets` & `git-secrets` :** détection Gitleaks sur l'arbre, les archives et l'historique Git complet (`--all --full-history`).
5. **Options complémentaires (activables par commutateur) :**
   - **`-CheckDependencies` :** lance `osv-scanner scan source --recursive` si `osv-scanner` est installé dans le `PATH` (retourne `dependencies: "skipped-not-installed"` sinon, sans bloquer hors installation).
   - **`-CheckTestDiff` :** invoque `scripts/check-test-diff.mjs` (Node.js stdlib) sur les diffs Git indexés et non indexés des fichiers de test pour bloquer tout marqueur de désactivation ajouté (`.skip`, `.only`, `xit`, `xdescribe`, `@unittest.skip`, `@pytest.mark.skip`, Pester `-Skip`) ainsi que toute suppression ou affaiblissement d'assertion existante.

### Prérequis

Voir la ligne `check-release.ps1` de [Prérequis par usage](#prérequis-par-usage).

### Exemples d'exécution locale

Lancez le script avec `pwsh` (PowerShell 7+) s'il est installé, sinon `powershell` (Windows PowerShell 5.1) :

```powershell
# 1. Mode rapide (-Fast) en boucle TDD, fin de mission ou hook Git pre-commit
pwsh -NoProfile -File ./skills/github-open-source-release/scripts/check-release.ps1 `
  -ArtifactPath "C:\chemin\vers\dossier-ou-archive.zip" `
  -Fast

# 2. Mode complet (avec -GitRoot) avant publication publique
pwsh -NoProfile -File ./skills/github-open-source-release/scripts/check-release.ps1 `
  -ArtifactPath "C:\chemin\vers\candidat-ou-archive.zip" `
  -GitRoot "C:\chemin\vers\depot-candidat"
```

Le script retourne un résumé JSON strict (`status: "passed"` avec `mode`, `sha256` et `gitHistory`, ou `status: "blocked"` avec `stage` et `reason`, sans jamais exposer la valeur d'un secret ou d'une PII détectée dans la console). `mode` vaut `fast` avec `-Fast`, `full` seulement si l'historique Git a été contrôlé avec `-GitRoot`, et `partial` sinon : un résultat `partial` ne suffit pas avant une publication.

### Lancer les tests du dépôt

Depuis la racine du dépôt, comme dans `.github/workflows/tests.yml` :

```powershell
node --test ./tests/test-check-skill-copy.mjs ./tests/test-check-test-diff.mjs ./tests/test-check-test-diff-unit.mjs ./tests/test-fuzz-check-test-diff.mjs ./tests/test-toml-lite.mjs ./tests/test-readme-skill-audit-refonte.mjs
node ./skills/audit-contexte/tests/audit-contexte.mjs
node ./skills/skill-audit-refonte/scripts/self-check.mjs
python -B ./skills/kanban-tasks/scripts/test_kanban.py -v
python -B ./scripts/test_packaging.py -v
python -B -m unittest discover -s tests -p "test_*.py" -v
pwsh -NoProfile -File ./tests/test-check-release.ps1 -Gitleaks <chemin-de-gitleaks>
powershell -NoProfile -File ./tests/test-mutation-check.ps1
```

`test-check-release.ps1` s'arrête avec le code `2` (« SKIP ») si Gitleaks est introuvable, et avec le code `1` si la variable `CI` est définie.

---

## Lexique

- **DLP** (prévention des fuites de données) : repérer les chemins privés, données personnelles ou secrets avant qu'ils sortent d'un dépôt ou d'une archive.
- **SAST** : analyse statique du code source, sans l'exécuter.
- **Gitleaks** : outil open source qui détecte les secrets (clés, jetons) dans des fichiers et dans l'historique Git.
- **`CANARY_TEST_`** : préfixe des faux secrets et fausses données utilisés dans les tests. Une valeur qui le porte ne doit jamais apparaître dans une sortie.
- **`Red -> Green`** : écrire d'abord un test qui échoue (rouge), puis le correctif minimal qui le fait passer (vert).

---

## Contribuer & Signaler un problème

Les retours, signalements de bugs et propositions d'améliorations se font via les **Issues** du dépôt GitHub : [https://github.com/Melkyzedec/Toolbox/issues](https://github.com/Melkyzedec/Toolbox/issues). Pour préserver la double licence commerciale, les Pull Requests externes non sollicitées ne sont pas acceptées — voir [CONTRIBUTING.md](./CONTRIBUTING.md).

## Licence / License

**Français :** Ce projet est distribué sous licence **GNU Affero General Public License v3.0 uniquement (`AGPL-3.0-only`)** — voir le fichier [LICENSE](./LICENSE) — Copyright (c) 2026 Melkyzedec. Il est libre et gratuit pour un usage personnel, interne ou open source compatible AGPL-3.0. Si vous souhaitez intégrer, modifier ou distribuer tout ou partie de ce projet (scripts ou skills) dans un produit ou service SaaS propriétaire/fermé sans ouvrir votre code source, une **licence commerciale** est disponible sur demande via [https://github.com/Melkyzedec](https://github.com/Melkyzedec).

**English:** This project is licensed under the **GNU Affero General Public License v3.0 only (`AGPL-3.0-only`)** — see the [LICENSE](./LICENSE) file for details — Copyright (c) 2026 Melkyzedec. It is free and open source for personal, internal, or AGPL-3.0-compatible open source use. If you wish to integrate, modify, or distribute any part of this project (scripts or skills) in a proprietary/closed-source product or SaaS without disclosing your source code, a **commercial license** is available upon request via [https://github.com/Melkyzedec](https://github.com/Melkyzedec).
