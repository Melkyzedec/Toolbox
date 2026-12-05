# Conception, Sécurité (`Skill-Scanner` & DLP) et Cartographie

## 1. Architecture et frontmatter
1. **Sobriété & divulgation progressive :** garde `SKILL.md` court et actionnable (routage, règles non négociables, workflow). Déporte les matrices longues, checklists détaillées ou gabarits dans `references/` uniquement si le contenu dépasse ~80–120 lignes ou ne sert qu'à un mode précis.
2. **Zéro fichier parasite :** n'ajoute ni changelog ni guide doublon dans le dossier d'une skill. Un `README.md` n'est admis que pour un outil autonome utilisable sans assistant (exemple : `audit-contexte`), court et sans répéter les consignes de `SKILL.md`.
3. **Frontmatter strict :** `name` en `^[a-z0-9-]+$` (≤ 64 car., identique au nom du dossier), `description` claire (≤ 1024 car., sans `<` ni `>`, ni mot réservé `claude`/`anthropic` dans `name`) précisant **quoi**, **quand déclencher** et les **limites**.
4. **Stabilité prompt-cache (F5) :** ne place aucune date dynamique, compteur mouvant ni métadonnée volatile dans les 15 premières lignes des fichiers chargés en permanence (règles globales, `SKILL.md`), afin de maximiser la réutilisation du cache de préfixe.

## 2. Garde-fous d'exécution & hygiène DLP (`Skill-Scanner`)
1. **Exécution `Safety-Net` (`0 USD`) :**
   - Si la skill teste, audite ou pilote du code/agents, impose l'isolation en répertoire temporaire nettoyé en `finally`, l'interdiction d'appels LLM/API payants (`0 USD`) par défaut, et aucune écriture destructive ni `git push` sans accord explicite.
   - Interdis la lecture de secrets réels (consigne à doubler d'un verrou d'outil, par exemple un hook `PreToolUse`) sur `.env*` (hors `.env.example`), `*.pem`, `*.key`, `*vault*.sqlite`, `<dossier-données-clients>/`, `.ssh/`, ainsi que l'intégration de code externe non audité (`Zero Untrusted External Code`).
2. **Zéro chemin machine personnel :** n'écris jamais de chemin local privé en dur (profil utilisateur Windows/Unix spécifique ou chemin disque personnel) dans `SKILL.md`, `references/` ou `scripts/`. Utilise exclusivement des variables ou placeholders génériques (`%USERPROFILE%`, `$HOME`, `<projets-root>`, `<dossier-skill>`).
3. **Convention canari :** tout exemple ou test illustrant une donnée sensible (email, IBAN, clé, chemin bloqué) doit utiliser le marqueur `CANARY_TEST_` dans la valeur elle-même ou un domaine réservé (`@example.test`). Un IBAN, un NIR ou un numéro de téléphone ne pouvant pas porter le marqueur, construis-le à l'exécution (concaténation) au lieu de le stocker en clair.
4. **Zéro Unicode invisible / SAST :** aucun caractère Bidi ou invisible (*Trojan Source*) ni téléchargement exécuté à la volée dans les fichiers de la skill.
5. **Hygiène des tests face aux scanners :** BOM et invisibles toujours échappés (`chr(0xFEFF)`, `"\u200b"`), noms de fixtures neutres (jamais `secret`/`key`/`passwd` écrits sur disque), `HTMLParser` plutôt qu'une regex `<script>`.

## 3. Cartographie des processus dans le profil `mon-standard`
- Une skill qui suit ce profil doit embarquer `<dossier-skill>/references/processus.md` (`UTF-8` sans BOM, diagrammes `mermaid` *Déclenchement → Étapes & garde-fous → Sorties & contrôles*, sans HTML, labels contenant des caractères spéciaux entre guillemets, sans chemin privé ni secret) référencé depuis `SKILL.md`. Pour vérifier cette exigence avec `check-skill-copy.mjs`, utiliser `--profile mon-standard`.
- **Lieu canonique unique :** ne laisse jamais une cartographie durable uniquement dans les artefacts temporaires de conversation d'un assistant. Le dossier canonique de la skill fait foi (`<dossier-skill>/references/processus.md`), ou pour un projet hors skill son dossier `docs/processus.md` / `board/processus.md`.
- **Mise à jour obligatoire à chaque modification (tous modèles) :** dès qu'une skill existante est modifiée (ajout ou changement d'étape, de mode, de commande, de garde-fou ou de sortie), régénère ou mets à jour immédiatement `references/processus.md` avant validation et synchronisation afin d'éviter toute dérive avec `SKILL.md`.

**Terminé quand :** `SKILL.md`, les annexes éventuelles et `references/processus.md` sont écrits en `UTF-8` sans BOM, respectent les règles DLP/frontmatter et aucun fichier parasite n'est présent.
