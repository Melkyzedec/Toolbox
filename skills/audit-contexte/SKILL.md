---
name: audit-contexte
description: "Audit déterministe (0 token) du contexte injecté automatiquement dans Claude Code, Codex et Antigravity : règles, skills, doublons, MCP, hooks et stabilité du prompt-cache."
---

# Audit mécanique du contexte CLI (`0 token`)

Inventorie en lecture seule les fichiers de contexte de **Claude Code**, **Codex** et **Antigravity** et estime leur poids sans appel modèle. La section *Limites connues* précise les conventions vérifiées et les éléments hors mesure.

## Quand utiliser cette skill

- Pour mesurer le poids fixe du contexte (caractères et estimation en tokens) dans un dépôt et dans les configurations globales (`~/.claude`, `~/.codex`, `~/.gemini`).
- Pour repérer les règles globales hors-sujet, plugins actifs partout, serveurs MCP actifs globalement, descriptions YAML cassées (`K4`), phrases dupliquées (`R1`–`R3`), skills citées mais absentes (`K1b`), copies désynchronisées (`K3d`) ou en-têtes volatils qui cassent le prompt-cache (`F5`).
- Pour comparer objectivement un **Avant / Après** après un nettoyage de configuration grâce à l’empreinte `input_digest` SHA-256.

## Procédure d’exécution

1. **Lancer le script installé.** Ouvrez un terminal à la racine du projet à auditer. Si la skill est installée dans le dossier `.agents/skills/` de ce projet, lancez la commande suivante.

   ```sh
   node "./.agents/skills/audit-contexte/scripts/audit-contexte.mjs" --workspace "."
   ```

   Pour une installation globale ou par plugin, remplacez `<dossier-de-la-skill>` par le chemin absolu du dossier qui contient **ce** `SKILL.md`. Gardez les guillemets si le chemin contient des espaces. Le point après `--workspace` désigne le projet ouvert dans le terminal.

   ```sh
   node "<dossier-de-la-skill>/scripts/audit-contexte.mjs" --workspace "."
   ```

   Options utiles :
   - `--help` : affiche les options et leurs valeurs par défaut.
   - `--workspace <chemin>` : dossier projet cible (par défaut : répertoire courant).
   - `--home <chemin>` : répertoire utilisateur cible (par défaut : `os.homedir()`).
   - `--format json` : sortie JSON structurée (avec `checksEvaluated` et `inputDigest`).
   - `--profile personnel` : active les filtres M1 et K3c sur certains noms de serveurs MCP et de skills. Le profil par défaut, `standard`, conserve leur inventaire.
   - `--out <fichier>` : enregistre le rapport Markdown ou JSON sur disque.

2. **Lire le rapport avec esprit critique :**
   - Les constats sont des **pistes indicatives** à vérifier avant toute coupe.
   - Le tableau *Contrôles évalués* liste tous les checks exécutés, y compris ceux à `0` anomalie.
   - Ne jamais supprimer ou modifier un fichier de configuration globale sans accord explicite de l’utilisateur.

3. **Vérifier les gains après nettoyage :**
   - Relancer exactement la même commande après modification et comparer le total par outil + le nouvel `input_digest`.

## Garde-fous sécurité

- **Lecture seule stricte :** le script ne modifie aucune configuration.
- **Zéro secret :** les fichiers sensibles (`.env*`, `*.pem`, `*.key`, `vault*.sqlite`, `.credentials.json`, `auth.json`, `mcp_oauth_tokens.json`, `.ssh/`) sont ignorés avant toute lecture.
- **Zéro dépendance externe :** fonctionne uniquement avec Node.js natif (v18+).

## Documentation humaine

- Carte de fonctionnement : [references/processus.md](references/processus.md) *(carte humaine uniquement — ne jamais charger en exécution courante)*.
