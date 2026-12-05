# Étape 2 — Refonte sur copie isolée et contrôles à 0 €

## 1. Réécrire uniquement sur une copie

Ne jamais modifier la skill installée ni la source publiée pendant le chantier. Travailler dans un dossier **candidat** dédié.

1. **Frontmatter et description :** une ou deux phrases concrètes (~200 caractères comme repère) indiquant ce que fait la skill, quand l'utiliser et où elle s'arrête.
2. **Structure de `SKILL.md` :** ouvrir par le résultat attendu, poser les garde-fous communs, puis l'aiguillage vers les étapes ou modes.
3. **Critères de fin :** chaque étape se termine par **« Terminé quand »** suivi d'un résultat observable et de sa preuve.
4. **Modularité sur un seul niveau :** isoler chaque mode ou cas complexe dans `references/` et introduire chaque lien par sa condition d'usage.
5. **Une règle, un seul endroit :** supprimer les répétitions inutiles (test : *sans cette phrase, l'action, l'autorisation ou le résultat changent-ils ?*) sans jamais affaiblir une interdiction de sécurité.
6. Si la skill comporte une carte dans `references/processus.md`, la mettre à jour lorsque le flux change. Écrire en `UTF-8` sans BOM, sans chemin privé ni mention d'assistant co-auteur.

## 2. Contrôles mécaniques à 0 € (avant tout essai modèle)

1. **Inventaire avant/après :** vérifier que chaque règle de sécurité de l'étape 1 est présente avec la même force.
2. Exécuter `node scripts/check-skill-copy.mjs <dossier-candidat>` pour contrôler les métadonnées et la taille de `SKILL.md`, les liens internes, les chemins privés et les mentions d'attribution. Consigner les empreintes SHA-256 du témoin et du candidat. Par défaut, une carte absente, sans diagramme Mermaid ou sans renvoi depuis `SKILL.md` produit un avertissement. Ajouter `--profile mon-standard` pour rendre ces exigences bloquantes. Un lien interne cassé fait échouer le contrôle dans les deux profils.
3. **Scanner de sécurité complémentaire (si installé) :** exécuter le scan de sortie (`check-release.ps1 -Fast` ou `gitleaks`) sur le candidat exact et exiger `passed`. Si aucun scanner externe n'est installé sur la machine, ne pas bloquer silencieusement : consigner explicitement dans le rapport *« scanner externe absent — contrôle limité à `check-skill-copy.mjs` »*.

*Ces contrôles à 0 € filtrent les erreurs de structure ; ils ne qualifient pas le comportement réel dans les outils.*

**Terminé quand :** le candidat exact a ses empreintes SHA-256 figées, les liens et garde-fous sont vérifiés et le scan de sécurité répond `passed`.
