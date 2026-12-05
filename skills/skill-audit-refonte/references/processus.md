# Processus — Audit et refonte d'une skill (`skill-audit-refonte`)

```mermaid
flowchart TD
    A["Demande naturelle d'audit ou refonte de skill"] --> B["Étape 1 : Cadrage + inventaire règles + Audit léger par défaut ou Complet + recette"]
    B --> C["Étape 2 (session neuve) : Refonte sur copie + check-skill-copy + scan sécurité"]
    C --> D{"Scan sécurité passed ?"}
    D -- "Non" --> C
    D -- "Oui" --> E{"Niveau choisi ?"}
    E -- "Audit léger" --> I["Étape 4 : Essai ciblé éventuel + revue à froid (autre moteur ou session neuve)"]
    E -- "Audit complet" --> F["Étape 3 : Prévol isolement, catalogue complet actif + Paquet 1 (diagnostic + 2 pièges) → pause quota"]
    F --> G{"Paquet 1 conforme + quota OK ?"}
    G -- "Écart (max 2 tours)" --> C
    G -- "Oui" --> H["Paquet 2 (pièges restants + notation à part) + S1/S2/S3 + E7 éventuel"]
    H --> I
    I --> J{"Critères atteints + accord explicite ?"}
    J -- "Non" --> K["Retouche (max 2 tours) ou maintien en brouillon"]
    J -- "Oui" --> L["Déploiement local + synchronisation (GitHub sur accord séparé)"]
```
