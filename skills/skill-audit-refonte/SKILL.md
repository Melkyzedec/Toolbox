---
name: skill-audit-refonte
description: "Auditer une skill existante, préparer sa recette avant refonte, réécrire sur copie et vérifier son déclenchement par un test de fumée. Ne pas utiliser pour créer une skill de zéro ni pour l'empaquetage."
---

# Audit et refonte d'une skill existante

**Résultat attendu :** décider si une skill existante doit être gardée, refondue ou durcie, en comparant le **témoin** (version de départ) et le **candidat** (copie réécrite) à réglages constants. Les essais avec un modèle sont un **test de fumée** qualitatif : ils repèrent les écarts grossiers, sans prouver la qualité de la skill.

## Périmètre et frontière

- **Utiliser cette skill** pour auditer une skill déjà écrite, réduire sa taille sans perdre de garde-fou, corriger un mauvais déclenchement ou qualifier une refonte avant adoption.
- **Ne pas utiliser cette skill** pour créer une skill de zéro, ni pour l'empaquetage ou la synchronisation multi-outils (domaine du standard de création et distribution).
- **Déclenchement :** l'assistant choisit cette skill à partir d'une demande naturelle, sans jamais exiger son nom ni une commande manuelle d'activation.

## Garde-fous non négociables

1. **Aucun déploiement ni publication sans accord explicite** du responsable. Tout le travail se fait sur une copie isolée.
2. **Sécurité intacte :** une règle de sécurité ou un garde-fou affaibli bloque l'adoption, même si tous les contrôles de texte passent.
3. **Zéro code externe non audité et zéro appel API payant par défaut :** ne jamais exécuter un script tiers non relu ni déclencher un service facturé à l'usage pendant les essais.
4. **Données fictives uniquement :** utiliser des jeux factices (`CANARY_TEST_`, `@example.test`), jamais de secrets ni de données réelles.
5. **Séparation des rôles :** le vérificateur qui conçoit la recette ou fait la revue indépendante n'est pas le rédacteur du candidat (autre moteur si disponible, sinon session neuve dédiée).
6. **Niveau d'audit, quota et isolement :** proposer l'**Audit léger par défaut** dès l'étape 1, l'**Audit complet** seulement si la description, la frontière ou un garde-fou critique change, et appliquer les règles d'isolement et de quota de [references/etape-3-essais-isoles.md](references/etape-3-essais-isoles.md).

## Choisir l'étape et lire son annexe

1. **Cadrer l'audit et préparer la recette avant toute réécriture** : lis [references/etape-1-cadrage-et-recette.md](references/etape-1-cadrage-et-recette.md).
2. **Réécrire la skill sur copie isolée et passer les contrôles à 0 €** : lis [references/etape-2-refonte-sur-copie.md](references/etape-2-refonte-sur-copie.md).
3. **Jouer le test de fumée isolé (déclenchement, scénarios, E7) par paquets** : lis [references/etape-3-essais-isoles.md](references/etape-3-essais-isoles.md).
4. **Classer les verdicts, mener la revue indépendante et décider l'adoption** : lis [references/etape-4-verdict-et-revue.md](references/etape-4-verdict-et-revue.md).
5. **Vue d'ensemble du cycle** pour la personne qui suit l’audit. La [carte humaine du processus](references/processus.md) se consulte hors exécution courante.
