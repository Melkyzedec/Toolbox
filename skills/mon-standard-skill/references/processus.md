# Cartographie des Processus — `mon-standard-skill`

Ce document synthétise le routage de `SKILL.md` vers ses deux annexes (`references/conception-securite-dlp.md` et `references/distribution-validation.md`) et le cycle complet de création, mise à jour courante, sécurisation et distribution multi-outils d'une skill Windows.

---

## 1. Routage, Conception & Cycle en 3 Zones

```mermaid
flowchart TB
    START["Demande : creation, mise a jour courante,\nempaquetage ou synchronisation"]
    SPLIT{"Refonte lourde / changement\nde declenchement ou securite ?"}
    AUDITREF["Basculer vers skill-audit-refonte"]
    A1["Annexe 1 : references/conception-securite-dlp.md\nArchitecture + Frontmatter + DLP/Safety-Net (0 USD)\n+ MAJ obligatoire de references/processus.md"]
    GI["Guide utilisateur : skill guided-install\n(references/guide.md, 0 commande a taper,\njournal et desinstallation inverse)"]
    A2["Annexe 2 : references/distribution-validation.md\nDistribution + Validation\n(profil Max optionnel : 3 zones + synchro)"]

    subgraph Promo["Profil Max optionnel : copies reelles identiques (SHA-256)"]
        PERSO["<catalogue-personnel>/<nom>/\n(Source maitre)"]
        PUB["<zone-publication>/<nom>/\n+ Toolbox/skills/<nom>/ (si publique)"]
        AGY["Antigravity\nconfig/skills/<nom>/ (si cible)"]
        CLAUDE["Claude Code\nskills/<nom>/ (si cible)"]
        CODEX["Codex\n~/.agents/skills/<nom>/ + agents/openai.yaml\n(si demande et autorise)"]
        ZIP["Archive Claude Desktop\n<nom>-claude-desktop.zip\n(Chemins POSIX /, sans agents/, si demande)"]
    end

    CLEAN["Nettoyage Chantier\nSuppression de <zone-chantier>/<nom>/ (si chantier)"]

    START --> SPLIT
    SPLIT -- "Oui" --> AUDITREF
    SPLIT -- "Non (creation ou MAJ modifiant flux)" --> A1
    SPLIT -- "Non (synchro / .zip seuls)" --> A2
    A1 --> GI --> A2
    A2 --> PERSO
    PERSO --> PUB
    PERSO --> AGY
    PERSO --> CLAUDE
    PERSO --> CODEX
    PERSO --> ZIP
    Promo --> CLEAN
```

---

## 2. Porte de Validation Déterministe & Relais Documentation

```mermaid
flowchart LR
    GATE["check-release.ps1 -Fast (pwsh ou powershell)\nrequise pour publier (github-open-source-release) ;\nusage perso : controles locaux, porte notee non lancee\nLayout + DLP + SAST + Gitleaks\n-> status: passed (sinon non execute / a corriger)"]
    QV["Validateur Codex (quick_validate.py)\n(si Codex dans le perimetre)\n-> Skill is valid!"]
    HASH["Controle Parite & Proprete\n• Memes SHA-256 sur les cibles actives\n• UTF-8 sans BOM · LF\n• 0 __pycache__ / .pyc / README.md"]
    ISO["Isolation Stricte\n• agents/openai.yaml dans Codex seul\n• .zip POSIX sans agents/ (si genere)"]
    MERGE["Fusion open source (si PR cloud)\nSquash & merge sous identite noreply\n(0 trailer Co-authored-by tiers)"]
    DONE["Restitution FR & Relais Doc\n• Espace doc MAJ directe si acces\n• Sinon tache datee dans TASKS.md (profil Max)\n  avec fichiers exacts pour relais"]

    GATE --> QV --> HASH --> ISO --> MERGE --> DONE
```
