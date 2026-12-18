# Cartographie humaine : confier, vérifier, décider

Carte pour le lecteur ; seules les références utiles sont nécessaires à l'exécution.

```mermaid
flowchart TD
    START["Personne : définit le besoin et la cible"]
    PREP["Orchestrateur : vérifie les accès et prépare le gabarit"]
    OK{"Envoi et périmètre autorisés ?"}
    DOT["Dot : travaille directement en cloud, sans sous-délégation"]
    FAIL["Arrêt : preuve manquante ou refus, consigner sans contourner"]
    OUT["Livrable : rapport Drive ou réponse en lecture seule"]
    CHECK["Orchestrateur : relit, contrôle SHA-256, rejoue en clone frais et vérifie la CI"]
    DECIDE{"Personne : accepte, demande une reprise ou refuse"}
    AFTER["Si fusion autorisée et réalisée : vérifier commit, versions et CI principale"]
    START --> PREP --> OK
    OK -->|"Non"| FAIL
    OK -->|"Oui"| DOT
    DOT -->|"Blocage"| FAIL
    DOT -->|"Résultat et preuves"| OUT
    OUT --> CHECK --> DECIDE
    DECIDE -->|"Reprise autorisée"| PREP
    DECIDE -->|"Fusion séparée"| AFTER
```

| Transition | Contrôle humain |
| :--- | :--- |
| Préparer → envoyer | Accord explicite avant tout envoi de prompt ou changement de réglage par l'orchestrateur ; seules écritures nécessaires, point d'arrêt. |
| Exécuter → remettre | Aucun secret ou accès au PC ; preuves, résultats manquants et limites déclarés. |
| Remettre → décider | Rejeu indépendant ; checks liés au bon commit ; combinaison testée pour plusieurs PR. |
| Décider → vérifier | Pas de fusion par Dot ; relire ce qui a effectivement été intégré. |

## Démarrage et retour arrière

```mermaid
flowchart TD
    BOOT["Si nécessaire : annoncer et télécharger dans un dossier temporaire neuf, uniquement pour lire le guide"]
    ZONE["Premier formulaire distinct des zones interdites, avant toute autre recherche ou écriture dans la destination"]
    ZOK{"Réponse explicite et périmètre défini ?"}
    CHECKS["Contrôles autorisés : présent, absent ou non vérifié"]
    SCOPE{"Écriture autorisée et entrée prévue au journal ?"}
    TRACK["Écrire, vérifier et consigner la preuve dans le journal hors dépôt"]
    REQUEST["Désinstalle tout : plan inverse en lecture seule"]
    AGREE{"Plan ou sélection confirmé ?"}
    UNDO["Rejouer les seules entrées autorisées à l'envers et vérifier"]
    KEEP["Garder le journal et les preuves : retrait proposé séparément après confirmation finale"]
    STOP["Arrêt sans écriture non autorisée"]
    BOOT --> ZONE --> ZOK
    ZOK -->|"Oui"| CHECKS --> SCOPE
    ZOK -->|"Non ou sans réponse"| STOP
    SCOPE -->|"Oui"| TRACK
    SCOPE -->|"Non"| STOP
    TRACK -->|"Sur demande"| REQUEST --> AGREE
    AGREE -->|"Accord"| UNDO --> KEEP
    AGREE -->|"Refus ou sans réponse"| STOP
```

Repères : [démarrage](guide.md), [gabarits](prompts.md), [vérification](verification.md).
