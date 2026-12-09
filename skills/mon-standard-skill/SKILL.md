---
name: mon-standard-skill
description: Standard personnel optionnel (complémentaire aux guides natifs de création de skills) pour concevoir, durcir, valider et distribuer une skill sur Windows entre Antigravity, Codex, Claude Code et Claude Desktop. Utiliser quand ce standard est demandé ou adopté par le projet pour créer, empaqueter (.zip) ou synchroniser une skill. Ne pas utiliser pour l'audit ou la refonte qualifiée d'une skill existante (domaine de skill-audit-refonte).
---

# Standard Personnel de Création & Distribution de Skills (Windows Multi-Outils)

**Résultat attendu :** livrer une skill réutilisable propre, sécurisée (`0 USD`), cartographiée et synchronisée à l'identique (SHA-256 vérifiés) entre les assistants Windows ciblés et, si demandé, empaquetée pour Claude Desktop.

Ce standard optionnel complète les guides natifs d'Antigravity et de Codex (non inclus ici) sans les dupliquer. Applique-le quand l'utilisateur le demande ou quand le projet l'adopte (par exemple dans `AGENTS.md`), pour une création, une **mise à jour courante** (retouche ponctuelle sans changement de déclenchement ni de garde-fou critique), empaquetage ou synchronisation de skill. Pour l'audit ou la **refonte qualifiée** d'une skill existante (découpage, changement de frontière/description ou de règle sécurité), utiliser `skill-audit-refonte`.

## 0. Prérequis
- **Le contrôle de publication est optionnel.** `scripts/check-release.ps1`, fourni par la skill **`github-open-source-release`** (dossier `<dossier-github-open-source-release>`), n'est requis que si la personne distribue ou publie : archive `.zip` partagée, zone de publication ou dépôt public. Une archive Claude Desktop de cette skill seule ne contient pas ce script. Ce standard fonctionne sans elle.
- **Sans `github-open-source-release`, ne bloque pas.** Fais les contrôles locaux sans script : frontmatter valide, description sur une ligne, aucun secret lu, aucun chemin personnel en dur (simple recherche dans les fichiers de la skill), tests de la skill. Dans la restitution finale, dis que le contrôle de publication n'a pas été lancé et qu'il faut `github-open-source-release` avant de publier.
- PowerShell (`pwsh` 7+ s'il est installé, sinon `powershell` 5.1) et Gitleaks (dans le `PATH` ou pointé par `GITLEAKS_PATH`) ne sont nécessaires que pour ce contrôle de publication. Si l'un manque alors qu'il est requis, signale le contrôle comme **non exécuté** (statut « à corriger ») : ne le déclare jamais réussi.

## Garde-fous non négociables
1. **Bouclier `Safety-Net` (`0 USD`) :** toute exécution de test ou d'outillage tourne en répertoire temporaire nettoyé en `finally`, sans appel LLM/API payant par défaut, ni écriture destructive ou `git push` sans accord explicite.
2. **Zéro secret réel ni code externe non audité :** interdis la lecture de secrets (consigne doublée d'un verrou d'outil, ex. hook `PreToolUse` sur `.env*` hors `.env.example`, `*.pem`, `*.key`, `*vault*.sqlite`, `<dossier-données-clients>/`, `.ssh/`) et l'intégration de code externe non audité (`Zero Untrusted External Code`).
3. **Hygiène DLP & encodage :** aucun chemin machine privé, aucun caractère Unicode invisible/Bidi (*Trojan Source*), aucun fichier parasite (changelog, doublon de `SKILL.md`), un `README.md` n'étant admis que pour un outil autonome utilisable sans assistant ; tous les fichiers en **`UTF-8` sans BOM**.
4. **Séparation stricte Codex :** `agents/openai.yaml` existe **uniquement** dans la copie Codex, jamais dans Antigravity, Claude Code, `Toolbox/skills/` ni dans un `.zip` Claude Desktop.
5. **Stabilité prompt-cache (F5) :** aucune date dynamique, compteur mouvant ni métadonnée volatile dans les 15 premières lignes d'une règle ou skill chargée en permanence, afin de préserver le cache de préfixe.

## Lire l'annexe correspondant à l'étape (1 puis 2 pour une création complète)
1. **Concevoir, sécuriser (DLP / `Skill-Scanner`) et cartographier la skill** *(obligatoire aussi lors d'une mise à jour modifiant une étape, un mode ou un garde-fou)* : lis [references/conception-securite-dlp.md](references/conception-securite-dlp.md).
2. **Guide de démarrage utilisateur (`guided-install`, obligatoire en fin de conception) :** applique la skill `guided-install` (format léger pour une skill : `references/guide.md`, table source unique des besoins, zéro commande à taper par la personne, journal et désinstallation dans l'ordre inverse).
3. **Distribuer, empaqueter (`.zip`) et valider (`0 USD`), avec le profil Max optionnel (zones et copies globales)** : lis [references/distribution-validation.md](references/distribution-validation.md).
4. **Vue d'ensemble du cycle** *(carte humaine uniquement — ne jamais charger en exécution courante)* : consulte [references/processus.md](references/processus.md).
