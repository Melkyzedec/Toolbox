# Toolbox — Agent Skills & Developer Tools

Catalogue open source de **skills** et d'outils réutilisables pour assistants de développement IA (**Claude Code**, **OpenAI Codex**, **Google Antigravity** et **Claude Desktop**).

## Skills disponibles

| Skill | Dossier | Description |
| :--- | :--- | :--- |
| **`github-open-source-release`** | [`skills/github-open-source-release/`](./skills/github-open-source-release/) | Prépare, vérifie et publie un dépôt ou une archive open source sur GitHub (cadrage licence/visibilité, constitution d'un candidat isolé, porte déterministe 4 étages PowerShell + DLP/SAST/Gitleaks en mode rapide `-Fast` ou complet avec `-GitRoot`, publication après accord explicite). |
| **`qa-hostile-tests`** | [`skills/qa-hostile-tests/`](./skills/qa-hostile-tests/) | Conçoit et exécute une batterie de tests hostiles boîte noire à `0 USD` (Pré-Dev TDD `Red -> Green` ou Mission 0 de reprise `Brownfield Gate`, cohérence d'état, sabotage d'entrées, pièges Windows, canaris DLP `CANARY_TEST_` et scan SAST). |
| **`test-benchmark-audit`** | [`skills/test-benchmark-audit/`](./skills/test-benchmark-audit/) | Audite de manière hostile les suites de tests, oracles, garde-fous sécurité/RGPD/DLP/SAST et benchmarks A/B LLM (Mode 1 Audit & `Brownfield Gate`, Mode 2 Correction par tranches TDD `Red -> Green`, Mode 3 Réception globale et porte `check-release.ps1`). |
| **`mon-standard-skill`** | [`skills/mon-standard-skill/`](./skills/mon-standard-skill/) | Standard modulaire d'architecture, de sécurité (`Skill-Scanner`, DLP, `Safety-Net`), de cycle de vie en 3 zones et de synchronisation multi-outils Windows (`UTF-8` sans BOM, SHA-256 vérifiés et archives `.zip` POSIX pour Claude Desktop). |
| **`skill-audit-refonte`** | [`skills/skill-audit-refonte/`](./skills/skill-audit-refonte/) | Audite une skill existante (Audit léger ou Audit complet), prépare sa recette avant refonte, réécrit sur copie isolée avec contrôles autonomes `0 €` (`check-skill-copy.mjs`), qualifie son déclenchement par essais isolés et produit un rapport standard en 7 sections. |
| **`kanban-tasks`** | [`skills/kanban-tasks/`](./skills/kanban-tasks/) | Gère un tableau Kanban Markdown local (1 fichier `.md` par carte, compatible Obsidian `KANBAN.md`), vues interactives Kanban/Horizons/Frise, dépendances, pièces jointes, réglages de libellés et serveur web local `127.0.0.1` (`serve --open`) sans dépendance externe (Python 3 stdlib, 30 tests automatisés). |
| **`audit-contexte`** | [`skills/audit-contexte/`](./skills/audit-contexte/) | Audit déterministe `0 token`, en lecture seule et sans dépendance (Node.js 18+), du contexte injecté automatiquement par Claude Code, OpenAI Codex et Antigravity : poids des règles et descriptions de skills, doublons de phrases (`R1`–`R3`), skills citées mais absentes (`K1b`), copies désynchronisées (`K3d`), descriptions YAML cassées (`K4`), MCP globaux (`M1`), en-têtes volatils cassant le prompt-cache (`F5`) et empreinte `input_digest` SHA-256 pour comparer un Avant / Après. |

---

## Installation rapide

Chaque skill située dans `skills/<nom-skill>/` suit le format standard (`SKILL.md` avec frontmatter YAML + dossiers `references/` ou `scripts/` éventuels).

### Tout installer en une commande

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

- **Copie directe des 7 skills dans votre projet (`.agents/skills/` pour Antigravity & OpenAI Codex) ou en global Claude Code (`~/.claude/skills/`) :**

```powershell
# Windows PowerShell — installer les 7 skills dans le projet courant (.agents/skills/)
$tmp = Join-Path ([IO.Path]::GetTempPath()) ("toolbox-" + [Guid]::NewGuid().ToString("N")); git clone --depth 1 https://github.com/Melkyzedec/Toolbox.git $tmp; New-Item -ItemType Directory -Path ".agents/skills" -Force | Out-Null; Copy-Item -Path "$tmp/skills/*" -Destination ".agents/skills" -Recurse -Force; Remove-Item -Path $tmp -Recurse -Force
```

```bash
# macOS / Linux (Bash) — installer les 7 skills dans le projet courant (.agents/skills/)
tmp="$(mktemp -d)" && git clone --depth 1 https://github.com/Melkyzedec/Toolbox.git "$tmp" && mkdir -p .agents/skills && cp -R "$tmp/skills/." .agents/skills/ && rm -rf "$tmp"
```

> Pour installer globalement dans **Claude Code** au lieu du projet courant, remplacez `.agents/skills` par `$HOME\.claude\skills` (PowerShell) ou `~/.claude/skills` (Bash). Pour une installation globale dans Antigravity ou OpenAI Codex, remplacez `.agents/skills` par `<dossier-config-antigravity>/skills` ou `<dossier-config-codex>/skills`.

### Prompt prêt à copier pour demander l'installation à un assistant

Copiez-collez ce prompt dans **Antigravity**, **Claude Code** ou **OpenAI Codex** :

```text
Installe les 7 skills open source du dépôt https://github.com/Melkyzedec/Toolbox (`audit-contexte`, `github-open-source-release`, `kanban-tasks`, `mon-standard-skill`, `qa-hostile-tests`, `skill-audit-refonte`, `test-benchmark-audit`) en choisissant la méthode native adaptée à ton environnement :
1. Si tu es Google Antigravity : vérifie/installe le plugin via `agy plugin install https://github.com/Melkyzedec/Toolbox` (ou copie `skills/*` dans `.agents/skills/` si le projet est local).
2. Si tu es Claude Code : installe le plugin via `claude plugin install toolbox --marketplace Melkyzedec/Toolbox` (v2.1.292+, ou en deux étapes avec `claude plugin marketplace add Melkyzedec/Toolbox` puis `claude plugin install toolbox@melkyzedec-toolbox` ; ou copie `skills/*` dans `~/.claude/skills/`).
3. Si tu es OpenAI Codex (ou pour un dépôt partagé) : clone en `--depth 1` dans un dossier temporaire nettoyé à la fin et copie `skills/*` dans `.agents/skills/` (ou le dossier skills configuré de l'outil).
Règles strictes : n'exécute aucun script téléchargé à la volée, n'écris pas de chemin machine personnel en dur, puis vérifie que les 7 `SKILL.md` sont présents et lance `python -B ./scripts/test_packaging.py -v` (si le dépôt local est conservé) pour confirmer que tout passe à 0 USD.
```

### Claude Desktop (Import `.zip`)

1. Téléchargez les archives individuelles `<nom-skill>-claude-desktop.zip` et `SHA256SUMS.txt` depuis la section **[Releases](https://github.com/Melkyzedec/Toolbox/releases)** du dépôt (ou générez-les localement avec `python -B ./scripts/package-skills.py --out ./dist/v1.3.0`).
2. Vérifiez l'empreinte SHA-256 avant import (`Get-FileHash <archive>.zip -Algorithm SHA256` sous PowerShell ou `sha256sum -c SHA256SUMS.txt`).
3. Dans **Claude Desktop**, activez *Code execution and file creation* (**Settings > Capabilities**), ouvrez **Customize > Skills > Add skill > Upload a skill** et importez chaque archive `.zip`.

### Premier essai rapide (`kanban-tasks`)
Aucune tâche préenregistrée ni donnée de démo n'est incluse dans le dépôt : vous démarrez avec un tableau vierge.

```powershell
python -B ./skills/kanban-tasks/scripts/kanban.py --dir ./mon-kanban init --title "Mon tableau"
python -B ./skills/kanban-tasks/scripts/kanban.py --dir ./mon-kanban serve --open
```

---

## Porte de sécurité déterministe (`check-release.ps1`)

Le script de vérification [`skills/github-open-source-release/scripts/check-release.ps1`](./skills/github-open-source-release/scripts/check-release.ps1) inspecte quatre étages avant toute livraison ou publication :
1. **`artifact-layout` :** structure des fichiers et de **toutes** les archives (artefact `.zip`, `.zip`, documents Office ou archives renommées rangés dans un dossier, imbriquées jusqu'à profondeur 3, lecture bornée à 500 Mio), blocage des symlinks/jonctions sortants, traversées `../`, doublons et fichiers privés (`.env*` hors `.env.example`, `.sqlite`, `.db`, `.pem`, `.key`, `.pfx`, `.kdbx`, `.tfstate`, `.ovpn`, `.kube/config`, `.docker/config.json`, etc.).
2. **`artifact-dlp` :** blocage déterministe des chemins machine privés Windows/Unix et des PII (IBAN, NIR, téléphones, e-mails personnels). Les fixtures de test restent possibles **par valeur** : un chemin ou un jeton qui contient lui-même `CANARY_TEST_`, une adresse sur un domaine réservé (`@example.test`, `.example`, `.invalid`). Le marqueur n'exempte jamais une ligne entière ; un IBAN, un NIR ou un numéro fictif se construit à l'exécution.
3. **`artifact-sast` (`Skill-Scanner`) :** détection des caractères Unicode invisibles ou Bidi (*Trojan Source*) et des patterns d'exécution distante ou obfusquée, sans aucune exemption hors des lignes marquées `CANARY_TEST_` sous `tests/fixtures/`.
4. **`artifact-secrets` & `git-secrets` :** détection Gitleaks sur l'arbre, les archives et l'historique Git complet (`--all --full-history`).
5. **Options complémentaires (activables par commutateur) :**
   - **`-CheckDependencies` :** lance `osv-scanner scan source --recursive` si `osv-scanner` est installé dans le `PATH` (retourne `dependencies: "skipped-not-installed"` sinon, sans bloquer hors installation).
   - **`-CheckTestDiff` :** invoque `scripts/check-test-diff.mjs` (Node.js stdlib) sur les diffs Git indexés et non indexés des fichiers de test pour bloquer tout marqueur de désactivation ajouté (`.skip`, `.only`, `xit`, `xdescribe`, `@unittest.skip`, `@pytest.mark.skip`, Pester `-Skip`) ainsi que toute suppression ou affaiblissement d'assertion existante.

### Prérequis
- **Windows PowerShell 5.1** ou **PowerShell 7+ (`pwsh`)**
- **[Git](https://git-scm.com/)** (pour l'inspection des fichiers suivis et de l'historique complet via `-GitRoot`)
- **[Gitleaks](https://github.com/gitleaks/gitleaks)** disponible dans le `PATH` (ou via la variable d'environnement `GITLEAKS_PATH`)
- **[GitHub CLI (`gh`)](https://cli.github.com/)** (pour la vérification du compte et la publication après validation)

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

```bash
python -B ./scripts/test_packaging.py -v
python -B ./skills/kanban-tasks/scripts/test_kanban.py -v
node --test ./tests/test-check-test-diff.mjs
node ./skills/audit-contexte/tests/audit-contexte.mjs
pwsh -NoProfile -File ./tests/test-check-release.ps1 -Gitleaks <chemin-de-gitleaks>
pwsh -NoProfile -File ./tests/test-mutation-check.ps1
```

`test-check-release.ps1` s'arrête avec le code `2` (« SKIP ») si Gitleaks est introuvable, et avec le code `1` si la variable `CI` est définie.

---

## Contribuer & Signaler un problème

Les retours, signalements de bugs et propositions d'améliorations se font via les **Issues** du dépôt GitHub : [https://github.com/Melkyzedec/Toolbox/issues](https://github.com/Melkyzedec/Toolbox/issues). Pour préserver la double licence commerciale, les Pull Requests externes non sollicitées ne sont pas acceptées — voir [CONTRIBUTING.md](./CONTRIBUTING.md).

## Licence / License

**Français :** Ce projet est distribué sous licence **GNU Affero General Public License v3.0 uniquement (`AGPL-3.0-only`)** — voir le fichier [LICENSE](./LICENSE) — Copyright (c) 2026 Melkyzedec. Il est libre et gratuit pour un usage personnel, interne ou open source compatible AGPL-3.0. Si vous souhaitez intégrer, modifier ou distribuer tout ou partie de ce projet (scripts ou skills) dans un produit ou service SaaS propriétaire/fermé sans ouvrir votre code source, une **licence commerciale** est disponible sur demande via [https://github.com/Melkyzedec](https://github.com/Melkyzedec).

**English:** This project is licensed under the **GNU Affero General Public License v3.0 only (`AGPL-3.0-only`)** — see the [LICENSE](./LICENSE) file for details — Copyright (c) 2026 Melkyzedec. It is free and open source for personal, internal, or AGPL-3.0-compatible open source use. If you wish to integrate, modify, or distribute any part of this project (scripts or skills) in a proprietary/closed-source product or SaaS without disclosing your source code, a **commercial license** is available upon request via [https://github.com/Melkyzedec](https://github.com/Melkyzedec).
