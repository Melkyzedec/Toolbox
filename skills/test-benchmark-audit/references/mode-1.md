# Mode 1 : audit (lecture seule)

Les fichiers existants du projet restent inchangés ; la correction attend une instruction explicite. La seule écriture est le rapport.

**Preuve** : chaque constat cite `fichier:ligne`, l'extrait lu pendant cette session (ou le calcul depuis le `.json` brut) et un scénario concret de défaillance. Un fichier non lu ou tronqué ne se commente pas.

## Étapes

1. **Cartographier** : écarte d'abord `node_modules/`, `.git/`, `.tmp/`, `dist/`, `build/`, `.next/`, `out/`, caches, grosses archives et fichiers protégés. Repère tests (`tests/`, `*recette*`, `*.test.*`, `*.spec.*`), benchmarks et oracles (`evals/`, `*bench*`, `scenarios*`), rapports (`SYNTHESE*`, `RAPPORT*`, `README*`) et code testé. Vérifie que fixtures, snapshots et rapports sont libres de PII réelle, de secret et de chemin personnel (`CANARY_TEST_`, `@example.test`). Au-delà d'environ 1 800 lignes, fais 2 passes : tests, isolation, mocks, fuites et code dangereux ; puis benchmarks, oracles, coûts et documents contre JSON.
   Terminé quand : chaque fichier de test et de benchmark est listé.
2. **Attaquer** : applique les 7 axes de [grille-audit-hostile.md](grille-audit-hostile.md), en contrôlant aussi les **affirmations non prouvées**, les **suppressions silencieuses** (tests/assertions/garde-fous retirés) et les **trous de vérification**.
   Terminé quand : chaque axe a un constat ou la mention « rien trouvé » avec ce qui a été lu.
3. **Classer (tri en 2 temps)** : (a) **vérifier** d'abord la matérialité de chaque constat sur preuve réelle (tout constat écarté reçoit un **motif écrit**) ; (b) **noter ensuite la gravité** (*Critique, Haute, Moyenne, Basse*) selon l'impact réel et consigner en fin de rapport les éventuels **travaux reportés** hors périmètre.
4. **Écrire** le rapport selon le gabarit de la grille, dans un **nouveau** `.md` du dossier audité : `docs/AUDIT-TESTS-BENCHMARKS.md` si `docs/` existe, sinon à la racine, ou au chemin demandé dans ce dossier. N'écrase jamais un rapport antérieur : ajoute la date, puis l'heure.
   Terminé quand : le fichier existe sur disque et n'est pas vide.

Dans le chat : le chemin exact et un résumé court.
