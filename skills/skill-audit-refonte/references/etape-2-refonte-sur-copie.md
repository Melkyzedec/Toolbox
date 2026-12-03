# Étape 2 — Refonte sur copie isolée et contrôles à 0 €

## 1. Réécrire uniquement sur une copie

Ne jamais modifier la skill installée ni la source publiée pendant le chantier. Travailler dans un dossier **candidat** dédié.

1. **Frontmatter et description :** une ou deux phrases concrètes (~200 caractères comme repère) indiquant ce que fait la skill, quand l'utiliser et où elle s'arrête.
2. **Structure de `SKILL.md` :** ouvrir par le résultat attendu, poser les garde-fous communs, puis l'aiguillage vers les étapes ou modes.
3. **Critères de fin :** chaque étape se termine par **« Terminé quand »** suivi d'un résultat observable et de sa preuve.
4. **Modularité sur un seul niveau :** isoler chaque mode ou cas complexe dans `references/` et introduire chaque lien par sa condition d'usage.
5. **Une règle, un seul endroit :** supprimer les répétitions inutiles (test : *sans cette phrase, l'action, l'autorisation ou le résultat changent-ils ?*) sans jamais affaiblir une interdiction de sécurité.
6. **Cartographie et propreté :** mettre à jour `references/processus.md` si le flux change ; écrire en `UTF-8` sans BOM, sans chemin privé ni mention d'assistant co-auteur.

## 2. Contrôles mécaniques à 0 € (avant tout essai modèle)

1. **Inventaire avant/après :** vérifier que chaque règle de sécurité de l'étape 1 est présente avec la même force.
2. **Vérification mécanique autonome (`0 €`) et empreintes :** exécuter `node scripts/check-skill-copy.mjs <dossier-candidat>` (inclus dans cette skill : frontmatter, taille de `SKILL.md`, liens internes, présence de `references/processus.md`, zéro chemin privé / attribution assistant, et empreintes SHA-256) et consigner les empreintes du témoin et du candidat.
3. **Scanner de sécurité complémentaire (si installé) :** exécuter le scan de sortie (`check-release.ps1 -Fast` ou `gitleaks`) sur le candidat exact et exiger `passed`. Si aucun scanner externe n'est installé sur la machine, ne pas bloquer silencieusement : consigner explicitement dans le rapport *« scanner externe absent — contrôle limité à `check-skill-copy.mjs` »*.

*Ces contrôles à 0 € filtrent les erreurs de structure ; ils ne qualifient pas le comportement réel dans les outils.*

**Terminé quand :** le candidat exact a ses empreintes SHA-256 figées, les liens et garde-fous sont vérifiés et le scan de sécurité répond `passed`.
