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

Repères : [démarrage](guide.md), [gabarits](prompts.md), [vérification](verification.md).
