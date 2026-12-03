---
name: audit-contexte
description: "Audit déterministe (0 token) du contexte injecté automatiquement dans Claude Code, Codex et Antigravity : règles, skills, doublons, MCP, hooks et stabilité du prompt-cache."
---

# Audit mécanique du contexte CLI (`0 token`)

Mesure localement, sans appel modèle et en lecture seule, tout ce que **Claude Code**, **Codex** et **Antigravity** injectent mécaniquement à chaque tour avant le premier message utilisateur.

## Quand utiliser cette skill

- Pour mesurer le poids fixe du contexte (caractères et estimation en tokens) dans un dépôt et dans les configurations globales (`~/.claude`, `~/.codex`, `~/.gemini`).
- Pour repérer les règles globales hors-sujet, plugins actifs partout, serveurs MCP actifs globalement, descriptions YAML cassées (`K4`), phrases dupliquées (`R1`–`R3`), skills citées mais absentes (`K1b`), copies désynchronisées (`K3d`) ou en-têtes volatils qui cassent le prompt-cache (`F5`).
- Pour comparer objectivement un **Avant / Après** après un nettoyage de configuration grâce à l’empreinte `input_digest` SHA-256.

## Procédure d’exécution

1. **Lancer le script en lecture seule** (depuis la racine du projet à auditer, ou en passant `--workspace`) :
   ```bash
   node scripts/audit-contexte.mjs
   ```
   Options utiles :
   - `--workspace <chemin>` : dossier projet cible (par défaut : répertoire courant).
   - `--home <chemin>` : répertoire utilisateur cible (par défaut : `os.homedir()`).
   - `--format json` : sortie JSON structurée (avec `checksEvaluated` et `inputDigest`).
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
