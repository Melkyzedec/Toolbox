# Mode 3 : contre-vérification globale

En fin de Mode 2, ou dans une session neuve (un autre modèle convient pour un contrôle croisé).

1. **Revue croisée** : chaque faille Critique ou Haute comparée au code réel, et au `git diff` si Git est présent. Signale tout oubli, correctif partiel, mock factice, assertion affaiblie ou test sauté.
   Terminé quand : chaque Critique et Haute est vérifiée.
2. **Mutation** : pour chacune, écris le sabotage qui ramène la faille dans un JSON `[{ "id", "file", "from", "to" }]` (`file` relatif au projet ; `from` non vide et unique). Lance :
   `pwsh -NoProfile -File "<dossier-skill>/scripts/mutation-check.ps1" -Project "<dossier>" -Mutants "<mutants.json>" -TestCommand "<commande>" [-TimeoutSec 300]` (`powershell` sous 5.1). Le script travaille sur une copie ; un dépassement de délai compte le mutant comme détecté, un témoin trop long bloque. Seuil : 80 %. Nomme les survivants ; un survivant Critique ou Haute bloque. Lance ce script sans le remplacer par un lanceur maison : sa copie dans le dossier temporaire du système respecte la règle d'isolement. S'il échoue ou ne peut pas être lancé, note la porte « non exécutée » avec le message d'erreur.
3. **Re-test complet** après la toute dernière modification : **100 %** des suites locales (JS, PowerShell, Python, CLI réelle, `--dry-run`, synchro et manifeste). Puis `check-release.ps1` de la skill `github-open-source-release` : `-Fast` en recette courante, complet avec `-GitRoot` avant publication, `"status": "passed"` exigé (`"mode": "full"` avant publication). Script absent : porte notée « non exécutée ». Il reconnaît des formes connues seulement : relis les secrets découpés, mots de passe sans format, adresses et noms.
4. **Procès-verbal** : `## 6. Clôture & Contre-vérification globale` dans le rapport : date, commandes exactes, compteurs bruts, JSON du contrôle, état Git et synchro, réserves (tests payants non rejoués), verdict **`Validé`** ou **`Bloquants restants`**.

Terminé quand : le verdict est écrit et chaque porte non exécutée est nommée.
