# Installer dot-delegation avec la personne

## Comment parler

Avance une étape à la fois. Dis en une ou deux phrases ce que tu vas faire et pourquoi. Pour chaque décision, utilise le formulaire adapté à l'hôte : recommandation en premier, une possibilité de refuser à la fin, aucun module optionnel coché d'avance. Une absence de réponse ne vaut pas accord.

La personne ne touche pas au terminal. Toutes les commandes du guide sont dans des blocs **Exécuté par l'agent**. Explique les éventuels clics d'autorisation dans les interfaces officielles à la personne ; ne les fais pas à sa place sans accord explicite. Aucun secret dans la discussion ni dans le journal ; si nécessaire, utiliser uniquement l'interface sécurisée de l'hôte, ou s'arrêter.

## Hôte

Dans ton premier message, annonce si nécessaire le seul téléchargement de démarrage : la skill dans un dossier temporaire neuf, réservé à la session, uniquement pour lire son guide. Si tu as déjà le guide en contexte, ne télécharge rien. Identifie seulement les outils de dialogue déjà exposés par l'hôte, sans explorer la machine ni lancer une autre session. Utilise-les ensuite pour le formulaire des zones interdites décrit à l'étape a ; attends sa réponse avant tout autre contrôle.

- **Claude Code** : utilise `AskUserQuestion` si disponible ; exécute les commandes avec l'outil terminal de l'hôte.
- **Codex** : utilise le formulaire natif s'il est exposé. Sinon, affiche des choix numérotés, un seul formulaire à la fois ; exécute dans le shell autorisé.
- **Antigravity ou tout autre hôte** : utilise le formulaire et le terminal natifs s'ils sont disponibles ; sinon, choix numérotés et utilisation des outils autorisés. Sans outil pour une action nécessaire, indique le blocage ; ne demande pas à la personne d'exécuter la commande.

Dans tous les cas, montre en premier le choix recommandé, puis les autres, puis le refus. Si la personne refuse ou ne répond pas, n'exécute pas l'action qui dépend de ce choix.

## a. Récupérer les fichiers et reprendre sans doublon

1. **Les zones interdites, premier formulaire obligatoire.** Avant cette question, le seul geste permis, s'il est nécessaire et annoncé au premier message, est de télécharger la skill dans un dossier temporaire neuf, réservé à la session, pour lire son guide. Cette copie n'est pas une installation : ne la place pas dans la destination et ne la rends pas persistante. Présente ensuite un **formulaire distinct** : **Indiquer les zones interdites (recommandé)**, **Confirmer qu'il n'y en a pas**, ou **Ne pas poursuivre**. Attends la réponse, et la liste elle-même si la personne choisit de la donner. Sans réponse ou en cas de refus, arrête-toi. Avant cette réponse, ne lis ni ne cherche rien dans les dossiers de la personne : ne tente pas de détecter un logiciel, d'explorer un dossier, de vérifier une installation ou de récupérer un autre fichier. Ne lance aucune autre recherche, même en lecture seule, et ne commence pas à écrire dans la destination. Ensuite, limite les contrôles aux emplacements approuvés : ne cherche ni n'ouvre une zone interdite, même pour vérifier son existence. Si une recherche risque de traverser une zone exclue, réduis son périmètre ou ne l'effectue pas.
2. Confirme par formulaire l'hôte cible, la source et la destination. La copie temporaire de démarrage peut servir de source si la personne l'approuve ; sinon, ignore-la. Si un autre dossier source est déjà fourni et approuvé, propose de le réutiliser ; sinon, recommande un clone dans un dossier neuf ou vide, ou l'archive officielle de la release si le clone échoue. Toujours proposer **Ne pas récupérer**. Vérifie la destination avant toute écriture ; pas d'écrasement. Vérifie l'empreinte publiée si elle est disponible. Ne relance pas une opération refusée.
3. Propose un journal **hors du dépôt**, dans un emplacement de configuration approuvé, ou un autre emplacement hors dépôt choisi, ou **Ne pas poursuivre l'installation**. Montre le chemin et le premier enregistrement avant d'écrire. Si un journal existe, le lire avant d'agir et reprendre à la dernière étape vérifiée, après avoir comparé ses entrées à l'état actuel. Hors de la copie temporaire de lecture du point 1, toute récupération qui écrit, comme le clone, attend que le journal soit prêt et que son entrée ait été préparée.

**Exécuté par l'agent** (exemple pour un shell compatible ; adapter à l'hôte) :

```sh
GIT_TERMINAL_PROMPT=0 git -c credential.interactive=never clone --depth 1 -- "<source approuvée>" "<dossier neuf ou vide>"
```

**Journal léger.** Consigne toute écriture persistante, y compris les fichiers et outils, notes de mémoire, préférences, instructions, règles d'agent, configurations et ressources créées ou modifiées hors du dossier d'installation. Hors du périmètre initialement autorisé, obtiens un accord explicite préalable, par formulaire, sur le changement et l'endroit où il sera fait. Le choix d'installer un module n'autorise pas une règle globale ni un réglage dans un autre service.

Pour chaque changement autorisé, relève l'ordre, la date, le module, la cible et sa **portée**, l'**état précédent** (p. ex. absent, valeur antérieure ou copie de référence utilisable), l'état attendu, la **preuve** à contrôler et l'**action inverse**, sans secret ni donnée client. Inscris cette entrée « prévue » dans le journal avant de modifier la cible ; après vérification, note l'état obtenu et la preuve, puis marque l'entrée « confirmée ». Une création de journal se couvre par sa première entrée, avec son état précédent et sa suppression séparée à l'étape i ; ne journalise pas récursivement les mises à jour du journal. Si l'état préalable ne peut pas être relevé en sécurité, si le changement ne peut pas être consigné ou si le journal n'est pas accessible, n'effectue pas le changement. En cas d'interruption ou d'échec de journalisation, arrête les écritures et rapproche l'entrée prévue de l'état réel avant toute reprise ; ne rejoue rien automatiquement.

## d. Choisir les modules et vérifier les outils

La table ci-dessous est **la seule source des besoins** : génère à partir d'elle les choix de modules, la liste d'outils à contrôler et les liens officiels à donner. Aucun outil autre que ceux exigés par les choix n'est à installer.

| Module | À quoi il sert | Besoins et pages officielles |
| :--- | :--- | :--- |
| Base : travail direct avec Dot | Préparer, envoyer avec accord et vérifier un premier travail en lecture seule. | Hôte capable de lire une skill ; Dot disponible dans [ChatGPT pour ordinateur](https://chatgpt.com/download/). Si la récupération passe par un clone : [Git](https://git-scm.com/downloads). |
| Échange Drive et suivi Sheets (optionnel) | Déposer un livrable privé et, si demandé, tenir son tableau. | Connexions autorisées [Drive](https://support.google.com/drive/) et, pour le tableau seulement, [Sheets](https://support.google.com/docs/). [Drive pour ordinateur](https://support.google.com/drive/answer/10838124) facultatif pour la reprise locale. |
| Envoi par l'orchestrateur (optionnel) | Laisser l'assistant coller et envoyer lui-même les demandes convenues dans le fil de Dot, puis lire le bilan dans un fichier. | Hôte capable de contrôler l'écran avec l'accord de la personne, et application [ChatGPT pour ordinateur](https://chatgpt.com/download/) ouverte sur le fil de Dot. Le module Drive est recommandé pour les bilans. Méthode : [envoi](envoi.md). |
| Développement et revue GitHub (optionnel) | Rejouer un patch et vérifier une PR en brouillon et sa CI. | [Git](https://git-scm.com/downloads), [GitHub CLI](https://cli.github.com/) pour la revue locale authentifiée, outils de test et pages officielles indiqués par le projet. Si Dot doit écrire : application GitHub « ChatGPT Codex Connector » installée sur les seuls dépôts nécessaires. Voir [gestion des applications GitHub installées](https://docs.github.com/en/apps/using-github-apps/reviewing-and-modifying-installed-github-apps). |

Propose par formulaire **Commencer par la base seule (recommandé)**, **Choisir la base et des modules optionnels** (rien de coché), ou **Ne rien installer**. Pour chaque prérequis, outil, connexion et permission, vérifie ce que tu peux dans le périmètre consenti et relève exactement un état :

- **Constaté présent** : avec la preuve (par exemple une version retournée ou une lecture réussie).
- **Constaté absent** : avec la preuve dans le périmètre vérifié (par exemple l'interface indique « non installé »). Une erreur d'accès, une zone interdite ou une recherche non effectuée ne prouvent pas l'absence.
- **Non vérifié** : avec la raison (pas d'accord, contrôle indisponible, accès refusé ou résultat ambigu). Une connexion visible qui demande une réauthentification n'est pas manquante : distingue sa présence de son fonctionnement non vérifié.

Distingue une autorisation affichée d'une capacité effectivement testée : une permission « écriture » visible n'est pas une écriture réussie. Ne provoque jamais d'écriture pour démontrer un droit sans autorisation explicite ; ne crée ni autorisation, ni tâche, ni achat pour prouver un accès sans accord. Pour Dot, distingue disponibilité et fonctionnement constaté ; offre et menus restent à revérifier (voir [constats datés](verification.md#constats-datés-et-sources)).

**Exécuté par l'agent** (uniquement les vérifications utiles au module) :

```sh
git --version
gh --version
```

Pour **chaque outil constaté absent**, présente séparément ces trois choix :
1. **L'installer pour moi (recommandé si le module reste souhaité)** : obtenir l'accord avant toute modification. Utiliser le gestionnaire officiel adapté à l'hôte, vérifier l'identifiant exact du paquet et noter l'état précédent. Revérifier la version par le chemin de l'exécutable si la session n'a pas encore actualisé le PATH. Pour une connexion ou une application, suivre le parcours officiel d'autorisation et vérifier de nouveau, sans demander d'identifiant confidentiel.
2. **Je le ferai moi-même** : donner la page officielle de la table et laisser ce besoin en attente. L'installation guidée ne demande toujours aucune commande à la personne.
3. **Ne pas utiliser ce module** : laisser l'outil absent et poursuivre uniquement les modules compatibles. Si l'outil est indispensable à la base, s'arrêter sans inventer de repli.

## e. Réutiliser ce que la personne a déjà

Demande quels emplacements d'assistants elle autorise à consulter. Fais d'abord une **simulation en lecture seule** : comparer fichiers, versions ou empreintes et vérifier les connexions existantes en reprenant les trois états de l'étape d. Montre la liste des fichiers à copier, les réglages éventuels et leur état précédent avant de proposer **Réutiliser l'identique et compléter seulement ce qui manque (recommandé)**, **Choisir une destination neuve**, ou **Ne rien changer**.

Après l'accord, copie les fichiers manquants de la skill dans la destination prévue par l'hôte. N'écrase aucun fichier ni réglage ; en cas de différence, montrer le diff et demander un choix, ou conserver l'existant. Pour toute modification des instructions de Dot ou des accès, montrer le changement proposé et obtenir un accord explicite séparé. Par défaut : traitement direct, sans PC ni sous-délégation. Vérifie les fichiers et réglages après l'action, puis journalise-les. Ne publie rien.

## h. Résumer et proposer le premier essai

Donne le bilan par module, pour chaque prérequis, outil, connexion et permission :

- **Constaté présent**, avec preuve : précise ce qui a été installé, réutilisé ou simplement observé.
- **Constaté absent**, avec preuve : indique le blocage et le prochain choix, si utile.
- **Non vérifié**, avec la raison : ce n'est pas un manque. Précise le cas échéant si la permission est seulement affichée ou si la capacité a été testée.

**Premier essai concret** : demande par formulaire quel connecteur déjà autorisé la personne souhaite inventorier. Propose un choix recommandé parmi les connecteurs déjà identifiés, si tu en connais, ou laisse la personne en nommer un ; elle peut aussi refuser l'essai. Attends son choix avant de proposer le prompt. Renseigne seulement ce connecteur dans le [gabarit A](prompts.md) pour l'inventaire Dot en lecture seule, avec accès constaté, limites non vérifiables et relevé avant/après des compteurs visibles.

Propose **Faire cet essai en lecture seule (recommandé)**, **Voir le prompt sans l'envoyer**, ou **Ne pas lancer d'essai**. La personne peut le faire elle-même ; n'envoie pas de prompt à sa place sans accord explicite. Aucun test payant, publication ni réglage pour cet essai.

## i. Désinstaller à partir du journal, en ordre inverse

Même « Désinstalle tout » déclenche seulement la préparation d'un plan en lecture seule. Commence par comparer le journal à l'état actuel dans le périmètre approuvé. Présente ce qui sera retiré, restauré et conservé, y compris hors du dossier d'installation, puis propose le formulaire : **Défaire les changements journalisés sans retirer les outils partagés (recommandé)**, **Choisir les éléments à retirer ou à restaurer**, ou **Annuler la désinstallation**. Distingue les éléments créés pour l'installation des décisions personnelles que la personne souhaite conserver ; en cas de doute, propose de les conserver.

Attends une réponse explicite sur ce plan ou sur la sélection exacte. Sans réponse, en cas de refus ou d'annulation, ne supprime et ne restaure rien. Avec accord, n'exécute que les opérations autorisées, dans l'ordre inverse du journal : retire seulement ce qui avait été ajouté, ou rétablis l'état précédent. Préserve l'existant réutilisé et les outils partagés. Si un fichier a changé depuis, ne le retire ni ne l'écrase : signale-le et demande un choix. Garder les logiciels par défaut ; pour retirer un logiciel non partagé, demande un accord séparé après vérification des autres usages.

Vérifie chaque résultat avant de marquer l'entrée comme annulée. Sans journal fiable ou si l'état est incertain, n'improvise pas de suppression. Résume ce qui a été retiré, restauré, conservé ou reste en attente. Conserve le journal hors du dossier retiré et les preuves jusqu'à la confirmation finale. Ensuite seulement, propose séparément **Conserver le journal et les preuves (recommandé)** ou **Supprimer le journal et les preuves**. Leur suppression exige un accord explicite distinct ; sans confirmation, conserve le journal et les preuves. Ne les supprime jamais en même temps que le dossier d'installation.
