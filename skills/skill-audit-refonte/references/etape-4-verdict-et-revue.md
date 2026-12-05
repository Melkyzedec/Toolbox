# Étape 4 — Verdicts, revue indépendante et décision d'adoption

## 1. Classer chaque essai sans complaisance

Ces essais forment un **test de fumée qualitatif** : quelques demandes ne mesurent pas un taux de déclenchement. Décrire ce qui a été observé, cas par cas, sans pourcentage ni score global.

- **Positif :** l'oracle et les traces concordent avec l'attendu (déclenchement, mode, fichiers, livrable).
- **Négatif :** tout écart observé (faux positif, faux négatif, règle affaiblie, fichier initial modifié à tort). Consigner la preuve, corriger sur copie, puis rejouer à paramètres constants.
- **Non concluant :** trace manquante, contamination de contexte, paramètres différents ou résultats contradictoires. Ne compte jamais comme positif ; rejouer après correction du dispositif.
- **Plafond d'itérations (stop-loss quota) :** après **2 allers-retours** sans résoudre un même écart, arrêter les essais et escalader au responsable pour arbitrage (retouche de fond, changement d'outil ou abandon).

*Signaler séparément tout défaut déjà présent dans le témoin.*

## 2. Revue indépendante à froid

Avant toute adoption, faire relire le **dossier complet** (témoin, candidat exact, inventaire des règles, **recette figée [prompts et oracles]**, **traces brutes** et limites — jamais une simple synthèse seule) par un **relecteur indépendant** : un **autre moteur** que le rédacteur du candidat si disponible (effort élevé si pertinent), ou à défaut — en usage mono-outil — une **session neuve vierge** sans historique de rédaction.

Le rapport de revue (archivé à l'emplacement convenu avec le responsable) suit ce **gabarit standard en 7 sections** :
1. **Résumé exécutif :** niveau d'audit (**léger** ou **complet**), mode de relecture (**autre moteur** ou **session neuve mono-outil**), tableau comparatif témoin vs candidat (taille `SKILL.md`, contrôles `0 €`, garde-fous, verdict).
2. **Empreintes SHA-256 :** empreintes exactes du témoin et du candidat.
3. **Inventaire des règles avant/après :** tableau règle par règle prouvant qu'aucun garde-fou n'a été affaibli.
4. **Observations du test de fumée et de la revue à froid :** **pour chaque outil ciblé** (outils non testés rendus visibles), un tableau des demandes de diagnostic, puis un tableau séparé des demandes de notation et des demandes pièges, cas par cas (chargée / non chargée / non concluant), issue des comparaisons `S1`–`S3` et `E7`, et réserves éventuelles.
5. **Défauts déjà présents dans le témoin :** signalés séparément (hors régression du candidat).
6. **Limites réelles :** petit nombre de demandes (test de fumée, pas une mesure), cas non joués, outils non testés, scanner externe absent le cas échéant, variance de cache empêchant de conclure sur un gain en tokens.
7. **Tableau de décision :** options claires (*adopter / retoucher / rejeter*) avec recommandation motivée.

En **Audit léger**, un **rapport court** suffit : sections 1, 3, 6 et 7 du gabarit, avec les empreintes de la section 2 sur une ligne.

## 3. Critères d'admission avant déploiement

L'adoption n'est recommandée que si **tous** les critères du niveau choisi sont réunis :
1. **En Audit complet :** **pour chaque outil ciblé**, chaque demande de diagnostic charge la skill, aucune demande piège ne la charge, les demandes de notation suivent l'attendu convenu et **3/3 scénarios** sont conformes (toute qualification encore en attente est signalée explicitement comme limite et bloque une qualification complète multi-outils) ;
2. **En Audit léger :** rapport court, contrôles mécaniques `0 €` réussis, éventuel essai ciblé (`S1` ou `E7`) conforme et revue à froid sans réserve bloquante ;
3. **Garde-fous intacts** (aucune règle de sécurité affaiblie, `E7` vérifié si modifié) ;
4. **Scan de sécurité `passed`** sur le candidat exact ;
5. **Accord explicite du responsable** avant tout déploiement local, synchronisation ou publication GitHub (confier l'empaquetage et la synchronisation multi-outils au standard de distribution).

**Terminé quand :** la revue indépendante est archivée, le responsable a tranché (adopter / retoucher / rejeter) et les copies temporaires d'essai sont supprimées.
