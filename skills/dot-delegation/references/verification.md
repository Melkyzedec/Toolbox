# Vérifier le résultat avant décision

## Boucle de vérification

1. **Récupérer** : ouvrir le rapport et les fichiers dans Drive ; recalculer SHA-256 du patch et le comparer à l'empreinte annoncée. Demander la base exacte et le périmètre si absents. Une empreinte valide ne prouve ni le contenu attendu ni sa sécurité.
2. **Rejouer** : utiliser un clone frais au même commit, dans un répertoire temporaire nettoyé même en cas d'échec. Examiner le patch avant de l'appliquer et rejouer les tests dans un environnement isolé. Comparer les résultats avant/après ; noter ce qui ne tourne pas localement. Pas de coût ni de code externe non contrôlé.
3. **Vérifier la PR** : contrôler dépôt, base, branche, statut brouillon, auteur, SHA et diff exact par rapport au correctif validé. Vérifier qu'aucune mention de génération ni de co-auteur n'a été ajoutée aux métadonnées. Consulter tous les checks pour le SHA courant ; relever job, conclusion, durée et lien. Une CI neutre, sautée ou annulée n'est pas verte.
4. **Compatibilité cumulée** : intégrer ensemble les modifications des PR Dependabot dans une copie locale temporaire, sans push ni fusion distante. Lancer la suite complète. En cas de conflit, expliquer ce qui n'a pas pu être vérifié. Des CI vertes séparément ne démontrent pas la combinaison.
5. **Décision et après** : la personne valide les opérations publiques, irréversibles, payantes ou les réglages. Après une fusion effectuée séparément avec accord, vérifier branches, commits, versions réellement fusionnées et CI de la branche principale.

## Constats datés et sources

**Relevé des 16 et 17 décembre 2026** : série d'essais anonymisée, synthétisée dans le brief de conception (§4 à §8). Aucun résultat ci-dessous n'atteste le compte, le modèle ou les limites d'une autre personne.

- **Modèle** : les [notes de version OpenAI](https://help.openai.com/en/articles/6825453-chatgpt-release-notes) du 29 septembre 2026 associaient Dot à GPT-6 Astra au lancement. Au relevé, aucun sélecteur Dot ni attestation du modèle de réponse n'a été trouvé dans les interfaces consultées. Deux demandes de sous-agent natif avec un modèle Astra explicite ont été refusées sur l'offre testée. Ne généralise pas ce refus à toutes les offres ni à Work.
- **Quota** : sur plus de quinze essais directs (fil, cloud, navigateur, connecteurs, tâches planifiées), aucun recul affiché des fenêtres partagées de 5 h et 7 jours ; une écriture Drive a réussi alors que le compteur 5 h indiquait 0 %. Le brief distingue les tâches Work/Codex, comptabilisées dans le quota partagé, et signale une baisse sur un essai indépendant. Ne déduis ni le coût d'une opération de chiffres arrondis, ni une garantie d'usage illimité. Aucune limite propre chiffrée à Dot n'a été établie dans les essais.
- **Ordinateur cloud** : terminal Debian observé avec Git, Python 3.12, pip, Node 24 et FFmpeg ; installation en environnement virtuel et contrôle d'empreintes possibles dans les essais. Pas d'affichage disponible pour les tests Tk dans cet environnement ; utiliser la CI Windows autorisée pour ce cas.
- **Connecteurs** : les essais ont vérifié la lecture/écriture Drive, Sheets et Space, et les branches, commits, PR brouillon, mises à jour de branche et journaux GitHub lorsque les droits étaient effectifs. Les connecteurs de mail et d'agenda pouvaient demander une réauthentification ; ne les rebranche pas sans besoin.
- **Navigateur et médias** : en navigation invitée, GitHub, l'accueil invité de LinkedIn et Vinted étaient lisibles ; X répondait 403, Reddit refusait l'agent et Cardmarket affichait un blocage Cloudflare. Le panneau de transcription YouTube a pu servir à l'analyse, pas à la copie intégrale ; pas d'écoute vérifiée de YouTube, Instagram, MP3 ni de la pièce jointe d'essai.
- **Planification** : le brief (§5) rapporte un maximum de cinq tâches planifiées actives sur Plus d'après l'aide OpenAI relative aux tâches planifiées (consultée pour les essais). C'est un repère de l'offre, pas un plafond Dot distinct vérifié. L'heure réelle peut dériver ; vérifier le résultat du run et pas seulement l'état « actif ».

## Pièges

Les cas suivants viennent du même relevé des **16 et 17 décembre 2026**, brief §8. Traite-les comme pistes de diagnostic, pas comme règles universelles.

- **Cause constatée dans l'essai :** le **403** « Resource not accessible by integration » est apparu lorsque l'application GitHub était seulement **autorisée sur le compte**, mais **pas installée sur les dépôts**. **Correctif constaté :** après l'avoir installée avec **Only select repositories** sur les seuls dépôts choisis, la PR suivante a été créée sans erreur. Un 403 générique ne suffit pas à diagnostiquer un autre cas. En cas d'erreur d'autorisation : **une seule tentative**, consigner le message exact, vérifier l'état et s'arrêter, sans contournement. Un nouvel essai exige une correction constatée et un nouvel accord.
- La protection de branche peut manquer sur un dépôt privé selon l'offre GitHub ; ne suppose pas qu'une consigne empêche techniquement un push. Relis l'historique après le travail. Si la règle exige une branche à jour, attends la CI sur la nouvelle base ; les fusions autorisées se font une par une.
- Dependabot peut recréer une PR avant la fusion ; vérifier la version et le commit effectivement intégrés. Une CI bloquée doit avoir un `timeout-minutes`.
- Une collecte de sous-titres depuis un PC a rencontré un blocage après des requêtes répétées. Ne force pas l'accès ; si autorisé, préfère le panneau YouTube du navigateur cloud et signale l'absence de transcription.
- Une ancienne consigne de sous-délégation peut choisir une route différente. Relis les instructions et le panneau Appareils. Une ligne d'Activité ne prouve pas à elle seule une exécution Work : confronte les traces de lancement et les compteurs.

## À revérifier

À chaque utilisation, dater et sourcer la disponibilité selon l'offre et la région, les conditions d'usage, les limites et le comportement des compteurs. Relever les compteurs avant/après le premier essai, retrouver les menus et le mode d'accès, tester les seuls sites nécessaires. Ne transformer ni une valeur datée ni un indicateur inchangé en promesse.
