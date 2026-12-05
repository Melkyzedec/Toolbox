# `audit-contexte` — Audit déterministe du contexte CLI (`0 token`)

Outil autonome Node.js (zéro dépendance npm, lecture seule) qui inventorie les règles, descriptions de skills, plugins, serveurs MCP et hooks configurés pour **Claude Code**, **Codex** et **Antigravity**. Le rapport estime leur poids sur disque et détaille les conventions vérifiées dans *Limites connues*.

## Prérequis

- Node.js 18+ (testé sur Node.js 24, Windows / macOS / Linux).

## Utilisation rapide

Ouvrez un terminal dans le projet à auditer et utilisez la commande correspondant à l’emplacement de la skill. [Commandes pour une copie dans le projet ou une installation globale ou par plugin](SKILL.md#procédure-dexécution).

La commande affiche le rapport Markdown. Pour écrire le rapport JSON dans le projet courant, ajoutez `--format json --out "rapport-contexte.json"`. Pour auditer un autre projet, passez son chemin absolu à `--workspace`.

## Contrôles inclus (`0 token`)

| Code | Ce qui est vérifié |
| --- | --- |
| `F1` / `F2` | Règles présentes dans les plugins globaux et chemin absolu extérieur au projet dans `autoMode.environment`. F2 compare les chemins Windows et POSIX au dossier audité, sans lire les cibles ni afficher les chemins détectés. |
| `F5` | En-tête dynamique (date, horodatage, compteur) en début de fichier de règles risquant de casser le prompt-cache |
| `K1b` | Skill à tirets mentionnée dans les règles mais absente de l’outil |
| `K3a`–`K3d` | Doublons de descriptions, désynchronisations workspace/global ou copies locales divergentes |
| `K4` | Descriptions YAML de skills cassées (`< 40` car., marqueur `>`/`|` nu, fin tronquée) |
| `R1`–`R3` | Phrases dupliquées exactes (intra-fichier, inter-fichiers, inter-outils) |
| `M1` / `K3c` | Avec `--profile personnel`, M1 signale certains noms de serveurs MCP globaux et K3c certains noms de skills globales Codex. Ces deux filtres sont désactivés dans le profil par défaut (`standard`). |
| `P1` | Fichiers `references/processus.md` liés dans un `SKILL.md` sans mention « carte humaine / ne jamais charger en exécution courante » |

Le rapport produit systématiquement un tableau **Contrôles évalués** (y compris à `0` anomalie) et un **`input_digest` SHA-256** pour comparer proprement un Avant / Après.

## Lancer les tests

Les tests tournent sur un environnement synthétique isolé (`CANARY_TEST_`) et vérifient notamment l’absence de fuite de secrets :

```bash
node tests/audit-contexte.mjs
```
