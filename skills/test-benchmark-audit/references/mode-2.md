# Mode 2 : corriger par tranches

## Tranches

Plus de 3 failles, ou une seule Critique ou Haute : **une tranche par tour**, puis **STOP** jusqu'au feu vert.

1. Critiques.
2. Hautes.
3. Moyennes et Basses, puis contrôle global.

3 petites failles Moyennes ou Basses au plus : une seule tranche.

## Pour chaque faille

1. Relis le code visé. Faux positif ou déjà couvert : laisse-le et signale-le. Une règle locale qui interdit de lire un fichier à réparer : demande sa levée sur ce fichier ; les règles de sécurité et Safety-Net restent.
2. **RED** : pour le moteur (sécurité, fuites, code dangereux, calcul, retour arrière, lecture de formats), durcis d'abord le test hostile (`CANARY_TEST_`, `@example.test`) et vois-le échouer sur le bug actuel.
3. **GREEN** : corrige, vois-le passer. Les assertions gardent leur force et tous les cas tournent : jamais d'assertion assouplie, de cas sauté ni de mock qui masque la faille.

## Clore la tranche

Relance **toutes** les suites concernées après la dernière modification (vraie CLI en sous-processus et scripts PowerShell compris). Ajoute au rapport `## 5. Suivi des corrections` : un statut par identifiant (`Corrigé`, `Faux positif`, `À faire`). Dans le chat : fichiers modifiés et sorties exactes observées. Après la dernière tranche, propose ou enchaîne le Mode 3.

Terminé quand : chaque faille de la tranche a un statut et les suites ont tourné après la dernière modification.
