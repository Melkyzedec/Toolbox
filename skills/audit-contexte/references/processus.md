# Processus — `audit-contexte`

> **Carte humaine uniquement — ne jamais charger en exécution courante.**

```mermaid
flowchart LR
  A["Configs globales\n(~/.claude, ~/.codex, ~/.gemini)"] --> C["audit-contexte.mjs\n(0 token, lecture seule,\nfiltre anti-secrets)"]
  B["Workspace projet\n(AGENTS.md, skills/, .agents/, .codex/, .claude/)"] --> C
  C --> D["Contrôles déterministes\n(F1-F2, F5, K1b, K3, K4, R1-R3, M1, P1)"]
  D --> E["Rapport Markdown ou JSON\n+ tableau contrôles évalués\n+ input_digest SHA-256"]
  E --> F["Décision humaine\n(coupes éventuelles)"]
  F --> G["Re-mesure Avant / Après"]
```
