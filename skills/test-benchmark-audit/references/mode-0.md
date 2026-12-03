# Mode 0 : audit d'architecture à froid (lecture seule)

1. **Promesses contre code** (`fichier:ligne`) : confronte README et specs au code exécuté et aux chiffres existants ; repère code mort, modules jamais importés, doublons, garde-fous qui laissent passer en cas d'erreur.
2. **Tri** : chaque sous-système est classé garder, durcir ou simplifier, fusionner, ou supprimer, avec sa raison factuelle.
3. **Carte des imports** : pour chaque candidat à la suppression, liste chaque fichier de production, de test ou de benchmark qui l'importe, et fixe l'ordre de retrait.
4. **Plan en lots A, B, C** : urgences de sécurité en TDD, préparation de la mesure à 0 USD, puis simplification progressive (`.gitattributes` LF et manifeste régénéré si le projet en a un).

Terminé quand : chaque sous-système a son classement, chaque suppression sa carte d'imports, et le plan en lots A, B, C est écrit (un lot sans action est noté « rien »).
