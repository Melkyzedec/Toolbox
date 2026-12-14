# Distribution, Empaquetage et Validation Déterministe

## 1. Distribution commune
1. **Encodage strict :** écris tous les fichiers en **`UTF-8` sans BOM** (vérifie l'absence de caractères corrompus après écriture sous Windows/PowerShell).
2. **Séparation stricte Codex vs Claude Desktop :**
   - Crée `agents/openai.yaml` (`interface.display_name`, `short_description` de `25–64` caractères, `default_prompt` citant `$<nom>`) **uniquement** dans la copie Codex (`~/.agents/skills/<nom>/agents/openai.yaml`).
   - **N'inclus jamais** `agents/openai.yaml` dans les copies Antigravity, Claude Code, `Toolbox/skills/` ni dans une archive Claude Desktop (risque de rejet d'import).
3. **Archive Claude Desktop (si export ou multi-outils demandé) :**
   - Génère l'archive `<nom>-claude-desktop.zip` via Python (`zipfile`) avec chemins **POSIX `/`**, contenant un **unique dossier racine `<nom>/`** (`SKILL.md` + `references/` / `scripts/` éventuels, sans `agents/`).

## 2. Profil Max (optionnel) : 3 zones, copies globales et relais
À appliquer seulement si l'utilisateur suit ce profil (catalogue personnel synchronisé entre plusieurs assistants Windows).

1. **Cycle de rangement en 3 zones (chantier → publication / catalogue personnel) :**
   - **Chantier :** toute création ou mise à jour démarre dans `<zone-chantier>/<nom>/`.
   - **Audit préalable des chemins (`0 USD`) :** avant tout déplacement, renommage ou promotion d'une skill entre zones, scanne les scripts, tests, jonctions et configurations pour mettre à jour les références sans rien casser.
   - **Cartographie puis Promotion :** en fin de chantier (et lors de toute mise à jour modifiant une étape, un mode ou un garde-fou), juste après la validation fonctionnelle / tests (`100 %` PASS) et **avant** la promotion en 3 zones, le scan `check-release.ps1 -Fast` et le calcul des `SHA-256`, génère ou mets à jour `<dossier-skill>/references/processus.md` (selon [conception-securite-dlp.md](conception-securite-dlp.md)). Déploie ensuite la skill dans `<catalogue-personnel>/<nom>/` (catalogue maître) et, si elle est publique, dans `<zone-publication>/<nom>/` (ainsi que `Toolbox/skills/<nom>/`), puis nettoie le sous-dossier terminé de `<zone-chantier>/`.
2. **Copies réelles synchronisées :** privilégie des copies réelles identiques (pas de symlinks Windows fragiles dans les dossiers globaux d'outils) entre les répertoires `skills/<nom>/` des assistants ciblés sous `%USERPROFILE%` :
   - **Antigravity :** dossier global de configuration Antigravity (`config/skills/<nom>/`)
   - **Claude Code :** dossier global Claude (`skills/<nom>/`)
   - **Codex :** `~/.agents/skills/<nom>/` (`%USERPROFILE%\.agents\skills\<nom>\`), dossier vérifié hors ligne dans Codex CLI 0.173.0, uniquement si la synchronisation Codex est demandée et autorisée par les règles de séance
3. **Fusion open source :** une branche issue d'un agent cloud se fusionne en **Squash & merge** sous l'identité `noreply` du mainteneur, sans trailer `Co-authored-by` tiers.
4. **Relais documentation / espace de suivi externe (si applicable) :** si l'assistant actif dispose d'un accès direct à l'espace de suivi documentaire de l'utilisateur (inventaire des skills, pages de processus), il met à jour directement les pages concernées ; sinon, il consigne une tâche datée dans le fichier de suivi du QG/projet (ex. `TASKS.md`) listant les skills et fichiers `references/processus.md` modifiés afin que l'assistant disposant de cet accès prenne le relais à la reprise.

## 3. Validation déterministe obligatoire & restitution non-dev
1. **Porte DLP / SAST / Secrets (`check-release.ps1 -Fast`), conditionnelle :** **requise** quand la skill est distribuée ou publiée (`.zip` partagé, zone de publication, dépôt public) ; pour un usage perso, fais plutôt les contrôles locaux (frontmatter, description sur une ligne, aucun secret lu, aucun chemin personnel en dur trouvé par une simple recherche, tests de la skill) et note la porte **non lancée**, sans bloquer. Quand elle est requise, exécute `pwsh -NoProfile -File "<dossier-github-open-source-release>/scripts/check-release.ps1" -ArtifactPath "<dossier-skill>" -Fast` (ou `powershell` sous Windows PowerShell 5.1) sur chaque skill modifiée (et sur le `.zip` Claude Desktop généré) — doit retourner `"status": "passed"` (aucune forme connue de chemin privé, de PII, d'Unicode invisible ou de secret).
2. **Validation de structure :** si Codex est dans le périmètre, exécute le validateur de skills fourni par Codex (`quick_validate.py`, non inclus ici ; attendu : `Skill is valid!`). Vérifie systématiquement la présence et la parité **SHA-256** de tous les fichiers communs (`SKILL.md`, `references/` dont `references/processus.md`, `scripts/`) entre les copies ciblées (et, dans le profil Max, entre le catalogue personnel, la zone de publication et les dossiers globaux des assistants), et vérifie la structure POSIX du `.zip` généré.
3. **Restitution claire en français :** termine en expliquant simplement à quoi sert la skill, comment la déclencher, les chemins synchronisés avec leurs empreintes SHA-256, et l'import `.zip` éventuel dans Claude Desktop.

**Terminé quand :** pour une distribution ou une publication, `check-release.ps1 -Fast` répond `"status": "passed"` (pour un usage perso, les contrôles locaux passent et la restitution dit que la porte de publication n'a pas été lancée), la parité SHA-256 est vérifiée sur toutes les cibles (et `agents/openai.yaml` isolé côté Codex), la restitution française est livrée et, dans le profil Max, le relais documentation est consigné.
