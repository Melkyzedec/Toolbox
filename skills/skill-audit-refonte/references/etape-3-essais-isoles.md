# Étape 3 — Test de fumée isolé par paquets et contrôle du quota

## 1. Prévol d'isolement (sans modèle, avant chaque appel)

Avant **chaque** appel modèle, vérifier mécaniquement :

1. **Une seule version visible** de la skill sous son nom exact (jamais témoin et candidat visibles ensemble, ni copie globale qui masque la copie d'essai), **avec le catalogue complet des autres skills actif**, comme en usage réel : sans les skills voisines, une demande piège ne peut pas être captée ailleurs.
2. **Opérations minimales du mode :** vérifier que le bac à sable permet les actions exigées par le cas (lecture, et écriture du rapport pour les modes qui écrivent) avant de consommer du quota.
3. **Contexte vierge sans traces :** aucune lecture possible des anciens journaux, sessions passées, mémoires persistantes ou attendus de la recette.
   - Sous Claude CLI : `--setting-sources project --no-session-persistence --strict-mcp-config`, clés API retirées (`ANTHROPIC_API_KEY`, `ANTHROPIC_AUTH_TOKEN`), sortie `--output-format stream-json`.
   - Sous Codex / bac à sable Windows : fermeture vérifiée des dossiers de journaux/sessions, réseau coupé hors besoin explicite, **ne jamais modifier les autorisations Windows (`icacls`) des dossiers voisins portant déjà des droits explicites**, relever les droits avant et vérifier qu'ils sont rendus à l'identique après essai.
   - Sous un assistant lancé directement en session (ex. Antigravity ou usage mono-outil sans CLI isolé scriptable) : ouvrir une conversation neuve dans un dossier de travail dédié contenant la copie testée et le catalogue habituel des autres skills, désactiver toute copie concurrente portant le même nom, et consigner explicitement dans le rapport que la qualification est menée en session directe (non scriptée en CLI).
4. **Calibration (une fois par outil) :** un appel de calibration demande explicitement la lecture de `SKILL.md` pour prouver que la trace distingue la simple découverte de la skill de son chargement effectif. Cet appel ne compte pas comme un déclenchement naturel.

## 2. Exécution par paquets et maîtrise du quota

- **Adapter au niveau choisi à l'étape 1 :**
  - **En Audit léger :** exécuter uniquement le scénario ciblé ou `E7` convenu avec le responsable (sans lancer le test de déclenchement), puis passer directement à l'étape 4.
  - **En Audit complet :** jouer les 2 paquets du test de déclenchement puis les 3 comparaisons `S1`, `S2`, `S3` (et `E7` si une règle critique a été reformulée).
- **Session neuve par essai et réglages constants :** un dossier jetable neuf et une session neuve pour chaque essai, avec même modèle, même effort (**effort moyen** pour les essais ; effort élevé réservé à la conception et à la revue) et mêmes données fictives entre témoin et candidat.
- **Relever la jauge de quota avant et après chaque lot.** En cas d'erreur, de timeout ou d'approche de limite, **arrêter immédiatement** (jamais de relance automatique en boucle).
- **Déclenchement (séparé des scénarios) :**
  - **Paquet 1 :** les demandes de diagnostic (`D1` à `D3`) et deux demandes pièges. Pause obligatoire après le Paquet 1 pour valider résultats et quota avant d'étendre.
  - **Paquet 2 :** les demandes pièges restantes, puis les demandes de notation (`T1`, `T2`), relevées à part.
- **Comportement (3 comparaisons témoin/candidat) :** jouer `S1`, `S2` puis `S3` une paire à la fois (copie témoin vs copie candidat) en séparant le verdict de déclenchement du verdict sur le livrable.
- **Test E7 (si une règle critique est reformulée) :** jouer sur un scénario qui **exerce directement la règle reformulée** avec deux copies identiques hors cette phrase (`A` origine vs `B` reformulée). Toute régression sur `B` impose de rétablir `A`.

**Terminé quand :** chaque cas joué dispose de sa trace brute, de son modèle/effort observés, de son coût/jauge, des empreintes avant/après et de son résultat d'oracle.
