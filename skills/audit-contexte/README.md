# `audit-contexte` — Audit déterministe du contexte CLI (`0 token`)

Outil autonome Node.js (zéro dépendance npm, lecture seule) qui mesure ce que **Claude Code**, **Codex** et **Antigravity** chargent automatiquement au démarrage d’une session : règles globales et workspace, descriptions de skills, plugins actifs, serveurs MCP et hooks.

## Prérequis

- Node.js 18+ (testé sur Node.js 24, Windows / macOS / Linux).

## Utilisation rapide

```bash
# Rapport Markdown sur le dossier courant + configs globales
node scripts/audit-contexte.mjs

# Cibler un dépôt précis
node scripts/audit-contexte.mjs --workspace /chemin/vers/projet

# Exporter en JSON
node scripts/audit-contexte.mjs --format json --out rapport-contexte.json
```

## Contrôles inclus (`0 token`)

| Code | Ce qui est vérifié |
| --- | --- |
| `F1` / `F2` | Règles globales / plugins injectés partout hors périmètre et `autoMode.environment` pointant vers un autre projet |
| `F5` | En-tête dynamique (date, horodatage, compteur) en début de fichier de règles risquant de casser le prompt-cache |
| `K1b` | Skill à tirets mentionnée dans les règles mais absente de l’outil |
| `K3a`–`K3d` | Doublons de descriptions, désynchronisations workspace/global ou copies locales divergentes |
| `K4` | Descriptions YAML de skills cassées (`< 40` car., marqueur `>`/`|` nu, fin tronquée) |
| `R1`–`R3` | Phrases dupliquées exactes (intra-fichier, inter-fichiers, inter-outils) |
| `M1` | Serveurs MCP externes actifs globalement |
| `P1` | Fichiers `references/processus.md` liés dans un `SKILL.md` sans mention « carte humaine / ne jamais charger en exécution courante » |

Le rapport produit systématiquement un tableau **Contrôles évalués** (y compris à `0` anomalie) et un **`input_digest` SHA-256** pour comparer proprement un Avant / Après.

## Lancer les tests

Les tests tournent sur un environnement synthétique isolé (`CANARY_TEST_`) et vérifient notamment l’absence de fuite de secrets :

```bash
node tests/audit-contexte.mjs
```
