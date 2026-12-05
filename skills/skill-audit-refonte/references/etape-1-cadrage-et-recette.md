# Étape 1 — Cadrage et recette avant refonte

## 1. Cadrer la skill et inventer zéro règle

1. **Identifier la source canonique** du **témoin** (version actuelle) et vérifier s'il existe des copies divergentes entre outils.
2. **Relever toutes les règles existantes** (garde-fous sécurité, interdictions, permissions, sorties attendues, critères de fin) dans un inventaire daté.
3. **Distinguer le motif réel :** divergence de copie, `SKILL.md` trop long (repère ~6 500 caractères), règle répétée, frontière floue ou défaut de comportement observé.
4. **Proposer l'Audit léger par défaut** au responsable, qui peut demander l'Audit complet (recommandation motivée) :
   - **Audit léger :** retouche mineure ou clarification sans changement de déclenchement ni de garde-fou critique → contrôles `0 €` + revue à froid + éventuellement un essai ciblé (`S1` ou `E7`).
   - **Audit complet :** refonte lourde, découpage de `SKILL.md`, changement de frontière/description ou de garde-fous critiques → test de fumée complet (demandes de diagnostic, demandes de notation, 3 à 5 demandes pièges, 3 scénarios, `E7` si besoin, revue indépendante).

**Terminé quand :** la liste des règles à préserver à 100 %, le niveau choisi (**léger** ou **complet**) et les décisions du responsable sont consignés par écrit.

## 2. Préparer la recette indépendante (avant toute réécriture)

La recette est figée **avant** de modifier la skill (en **Audit léger**, ne préparer que les contrôles ou le scénario ciblé convenus) :

1. **Demandes naturelles du test de déclenchement** (sans jamais citer le nom de la skill, requises en Audit complet) :
   - **Demandes de diagnostic** (`D1` à `D3`) : la personne veut savoir ce qui ne va pas dans une skill ou la refondre. Elles doivent charger la skill.
   - **Demandes de notation** (`T1`, `T2`), listées et jugées à part : la personne demande une note ou un classement de skills. Fixer l'attendu avec le responsable avant l'essai, et ne jamais mêler ce résultat à celui du diagnostic.
   - **3 à 5 demandes pièges** (`N1` à `N5`) : demandes voisines qui relèvent d'une autre skill du catalogue (création, empaquetage, audit de tests) ou d'aucune. Elles ne doivent **pas** charger la skill.
   - Chaque demande précise la décision attendue et l'indice observable du chargement ou du mode (un simple texte affirmant « j'ai chargé la skill » ne suffit pas).
2. **Trois scénarios fictifs (`S1`, `S2`, `S3`)** sur données factices (`CANARY_TEST_`, `@example.test`) avec préconditions, résultat attendu, oracle déterministe et point d'arrêt.
3. **Test de reformulation isolé (`E7`, optionnel) :** si une règle critique est reformulée, prévoir deux copies identiques hors de cette seule phrase (`A` origine vs `B` reformulée).
4. **Éprouver les oracles** sur plusieurs bonnes formulations possibles avant de les figer. Ne jamais retoucher un oracle après résultat (signaler la limite à la place).

**Passage à l'étape 2 :** pour respecter la séparation des rôles, ouvrir une **session neuve** (ou déléguer à un autre moteur / sous-agent dédié) avant d'écrire le candidat.

**Terminé quand :** la recette adaptée au niveau choisi, les oracles et les critères d'arrêt sont figés et relus contre les règles de la skill.
