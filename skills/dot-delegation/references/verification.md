# Vérifier le résultat avant décision

## Boucle de vérification

1. **Récupérer** : ouvrir le rapport et les fichiers dans Drive ; recalculer SHA-256 du patch et le comparer à l'empreinte annoncée. Demander la base exacte et le périmètre si absents. Une empreinte valide ne prouve ni le contenu attendu ni sa sécurité.
2. **Rejouer** : utiliser un clone frais au même commit, dans un répertoire temporaire nettoyé même en cas d'échec. Examiner le patch avant de l'appliquer et rejouer les tests dans un environnement isolé. Comparer les résultats avant/après ; noter ce qui ne tourne pas localement. Pas de coût ni de code externe non contrôlé.
3. **Vérifier la PR** : contrôler dépôt, base, branche, statut brouillon, auteur, SHA et diff exact par rapport au correctif validé. Vérifier qu'aucune mention de génération ni de co-auteur n'a été ajoutée aux métadonnées. Consulter tous les checks pour le SHA courant ; relever job, conclusion, durée et lien. Une CI neutre, sautée ou annulée n'est pas verte.
4. **Compatibilité cumulée** : intégrer ensemble les modifications des PR Dependabot dans une copie locale temporaire, sans push ni fusion distante. Lancer la suite complète. En cas de conflit, expliquer ce qui n'a pas pu être vérifié. Des CI vertes séparément ne démontrent pas la combinaison.
5. **Décision et après** : la personne valide les opérations publiques, irréversibles, payantes ou les réglages. Après une fusion effectuée séparément avec accord, vérifier branches, commits, versions réellement fusionnées et CI de la branche principale.

## Vérifier un lot

1. **Lire le bilan** dans le fichier demandé, pas à l'écran. Comparer la liste des éléments traités, bloqués et écartés à la liste envoyée, et à l'export d'état du tableur s'il a été demandé. Un livrable recopié par l'orchestrateur doit être signalé dans le bilan.
2. **Contrôler chaque livrable par script**, en lecture seule, depuis la copie locale de Drive si elle existe. Cela inclut sa présence, sa structure attendue (titre, sections dans l'ordre, champs obligatoires comme une date normalisée) et l'absence de livrable pour un élément bloqué. Le script n'affiche rien de sensible.
3. **Lire un ou deux livrables au hasard** pour la qualité et la longueur, qui doit être proportionnée.
4. **Trier les anomalies** : distinguer les écarts bénins signalés par Dot (arrondi d'une seconde, dernier segment coupé, mot mal reconnu dans des sous-titres) des vrais défauts (livrable manquant, section absente, écrasement, doublon).
5. **Rendre une synthèse courte** à la personne : nombres, blocages avec motif, anomalies, puis le lot suivant proposé.

## Constats datés et sources

**Relevé des 16 et 17 décembre 2026** : série d'essais anonymisée, synthétisée dans le brief de conception (§4 à §8). Aucun résultat ci-dessous n'atteste le compte, le modèle ou les limites d'une autre personne.

- **Modèle** : les [notes de version OpenAI](https://help.openai.com/en/articles/6825453-chatgpt-release-notes) du 29 septembre 2026 associaient Dot à GPT-6 Astra au lancement. Au relevé, aucun sélecteur Dot ni attestation du modèle de réponse n'a été trouvé dans les interfaces consultées. Deux demandes de sous-agent natif avec un modèle Astra explicite ont été refusées sur l'offre testée. Ne généralise pas ce refus à toutes les offres ni à Work.
- **Quota** : sur plus de quinze essais directs (fil, cloud, navigateur, connecteurs, tâches planifiées), aucun recul affiché des fenêtres partagées de 5 h et 7 jours ; une écriture Drive a réussi alors que le compteur 5 h indiquait 0 %. Le brief distingue les tâches Work/Codex, comptabilisées dans le quota partagé, et signale une baisse sur un essai indépendant. Ne déduis ni le coût d'une opération de chiffres arrondis, ni une garantie d'usage illimité. Aucune limite propre chiffrée à Dot n'a été établie dans les essais.
- **Ordinateur cloud** : terminal Debian observé avec Git, Python 3.12, pip, Node 24 et FFmpeg ; installation en environnement virtuel et contrôle d'empreintes possibles dans les essais. Pas d'affichage disponible pour les tests Tk dans cet environnement ; utiliser la CI Windows autorisée pour ce cas.
- **Connecteurs** : les essais ont vérifié la lecture/écriture Drive, Sheets et Space, et les branches, commits, PR brouillon, mises à jour de branche et journaux GitHub lorsque les droits étaient effectifs. Les connecteurs de mail et d'agenda pouvaient demander une réauthentification ; ne les rebranche pas sans besoin.
- **Navigateur et médias** : en navigation invitée, GitHub, l'accueil invité de LinkedIn et Vinted étaient lisibles ; X répondait 403, Reddit refusait l'agent et Cardmarket affichait un blocage Cloudflare. Le panneau de transcription YouTube a pu servir à l'analyse, pas à la copie intégrale ; pas d'écoute vérifiée de YouTube, Instagram, MP3 ni de la pièce jointe d'essai.
- **Sous-agents, relevé des 18 et 19 décembre 2026** (même offre) :
  - **Lancement** : des sous-agents natifs Dot en GPT-6.2 Astra, demandés à l'écrit comme à la voix, ont produit des fiches conformes. Trois puis cinq en parallèle ont réduit nettement la durée d'un lot, avec environ 40 fiches courtes en une vingtaine de minutes.
  - **Quota** : la personne n'a vu aucun recul des compteurs Work/Codex.
  - **Modèle** : le modèle effectivement exécuté n'est pas attesté ; l'interface montre la demande, pas l'exécution. Un sous-agent GPT-6.3 Astra a été refusé sur cette offre.
  - **Comparaison des réglages sur une même vidéo** : les faits concordaient entre les niveaux de réflexion low, medium et high. Le niveau high était un peu plus précis, pour environ une minute de plus. Une demande « Ultra » a donné une fiche plus courte.
  - **Portée** : ces constats ne valent pas promesse pour une autre offre, un autre compte ou une date ultérieure.
- **Planification** : le brief (§5) rapporte un maximum de cinq tâches planifiées actives sur Plus d'après l'aide OpenAI relative aux tâches planifiées (consultée pour les essais). C'est un repère de l'offre, pas un plafond Dot distinct vérifié. L'heure réelle peut dériver ; vérifier le résultat du run et pas seulement l'état « actif ».

## Pièges

Les cas suivants viennent du même relevé des **16 et 17 décembre 2026**, brief §8. Traite-les comme pistes de diagnostic, pas comme règles universelles.

- **Cause constatée dans l'essai :** le **403** « Resource not accessible by integration » est apparu lorsque l'application GitHub était seulement **autorisée sur le compte**, mais **pas installée sur les dépôts**. **Correctif constaté :** après l'avoir installée avec **Only select repositories** sur les seuls dépôts choisis, la PR suivante a été créée sans erreur. Un 403 générique ne suffit pas à diagnostiquer un autre cas. En cas d'erreur d'autorisation : **une seule tentative**, consigner le message exact, vérifier l'état et s'arrêter, sans contournement. Un nouvel essai exige une correction constatée et un nouvel accord.
- La protection de branche peut manquer sur un dépôt privé selon l'offre GitHub ; ne suppose pas qu'une consigne empêche techniquement un push. Relis l'historique après le travail. Si la règle exige une branche à jour, attends la CI sur la nouvelle base ; les fusions autorisées se font une par une.
- Dependabot peut recréer une PR avant la fusion ; vérifier la version et le commit effectivement intégrés. Une CI bloquée doit avoir un `timeout-minutes`.
- Une collecte de sous-titres depuis un PC a rencontré un blocage après des requêtes répétées. Ne force pas l'accès ; si autorisé, préfère le panneau YouTube du navigateur cloud et signale l'absence de transcription.
- Le blocage d'une adresse IP par YouTube peut aussi toucher les métadonnées (« prouvez que vous n'êtes pas un robot »). Pour un relevé ponctuel, comme des dates de publication, demander à Dot une lecture des pages dans son navigateur cloud, en lecture seule.
- Un lot découpé en tranches égales peut être très déséquilibré : un sous-agent reçoit des heures de vidéo, un autre quelques minutes. Répartir par volume.
- L'ordre d'une liste exportée, comme des favoris, peut suivre des passes d'extraction successives plutôt qu'un ordre global. Vérifier ce qu'il représente avant de choisir « le début » ou « la fin ».
- **Relevé du 19 décembre 2026 (lot de cinq sous-agents) :** lister une grande branche de pages Space par pages de 100 a échoué ; la reprise par pages de 35 a réussi. Pour vérifier un doublon, regarder d'abord le tableur et le dossier Drive des livrables, et ne chercher dans Space que par petites pages (30).
- **Même relevé :** un sous-agent a produit ses pages Space mais n'a pas pu écrire ses copies dans Drive ; l'orchestrateur Dot les a recopiées depuis Space. Prévoir cette recopie à l'identique dans la consigne, la faire noter dans le bilan, et interdire à l'orchestrateur de rédiger. Les copies recopiées passent les mêmes contrôles par script.
- Une ancienne consigne de sous-délégation peut choisir une route différente. Relis les instructions et le panneau Appareils. Une ligne d'Activité ne prouve pas à elle seule une exécution Work : confronte les traces de lancement et les compteurs.

## À revérifier

À chaque utilisation, dater et sourcer la disponibilité selon l'offre et la région, les conditions d'usage, les limites et le comportement des compteurs. Relever les compteurs avant/après le premier essai, retrouver les menus et le mode d'accès, tester les seuls sites nécessaires. Ne transformer ni une valeur datée ni un indicateur inchangé en promesse.
