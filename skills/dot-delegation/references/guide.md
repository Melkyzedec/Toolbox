# Installer dot-delegation avec la personne

## Comment parler

Avance une étape à la fois. Dis en une ou deux phrases ce que tu vas faire et pourquoi. Pour chaque décision, utilise le formulaire adapté à l'hôte : recommandation en premier, une possibilité de refuser à la fin, aucun module optionnel coché d'avance. Une absence de réponse ne vaut pas accord.

La personne ne touche pas au terminal. Toutes les commandes du guide sont dans des blocs **Exécuté par l'agent**. Explique les éventuels clics d'autorisation dans les interfaces officielles à la personne ; ne les fais pas à sa place sans accord explicite. Aucun secret dans la discussion ni dans le journal ; si nécessaire, utiliser uniquement l'interface sécurisée de l'hôte, ou s'arrêter.

## Hôte

Détecte l'hôte et les outils disponibles au début, sans deviner le nom d'un outil ni lancer une autre session.

- **Claude Code** : utilise `AskUserQuestion` si disponible ; exécute les commandes avec l'outil terminal de l'hôte.
- **Codex** : utilise le formulaire natif s'il est exposé. Sinon, affiche des choix numérotés, un seul formulaire à la fois ; exécute dans le shell autorisé.
- **Antigravity ou tout autre hôte** : utilise le formulaire et le terminal natifs s'ils sont disponibles ; sinon, choix numérotés et utilisation des outils autorisés. Sans outil pour une action nécessaire, indique le blocage ; ne demande pas à la personne d'exécuter la commande.

Dans tous les cas, montre en premier le choix recommandé, puis les autres, puis le refus. Si la personne refuse ou ne répond pas, n'exécute pas l'action qui dépend de ce choix.

## a. Récupérer les fichiers et reprendre sans doublon

1. **Avant toute recherche**, demande dans un formulaire les dossiers et ressources à ne jamais lire. Propose **Indiquer les zones interdites (recommandé)**, **Confirmer qu'il n'y en a pas**, ou **Ne pas poursuivre**. Ne recherche jamais ce qui est interdit, même pour vérifier son existence. Limite les lectures aux emplacements qu'elle approuve.
2. Confirme par formulaire l'hôte cible, la source et la destination. Si un dossier source est déjà fourni et approuvé, propose de le réutiliser ; sinon, recommande un clone dans un dossier neuf ou vide, ou l'archive officielle de la release si le clone échoue. Toujours proposer **Ne pas récupérer**. Vérifie la destination avant toute écriture ; pas d'écrasement. Vérifie l'empreinte publiée si elle est disponible. Ne relance pas une opération refusée.
3. Propose un journal **hors du dépôt**, dans un emplacement de configuration approuvé, ou un autre emplacement hors dépôt choisi, ou **Ne pas poursuivre l'installation**. Montre le chemin et le premier enregistrement avant d'écrire. Si un journal existe, le lire avant d'agir et reprendre à la dernière étape vérifiée, après avoir comparé ses entrées à l'état actuel.

**Exécuté par l'agent** (exemple pour un shell compatible ; adapter à l'hôte) :

```sh
GIT_TERMINAL_PROMPT=0 git -c credential.interactive=never clone --depth 1 -- "<source approuvée>" "<dossier neuf ou vide>"
```

**Journal léger.** Après chaque création ou modification réussie et dès sa vérification, note : ordre et date, module, action, cible, **état précédent** (absent, réglage antérieur ou copie de référence pour une restauration), nouvel état, preuve et action inverse. Cela couvre les fichiers copiés, l'espace temporaire, les outils ajoutés et les réglages ou accès ajustés. N'inscris pas de jeton ou de donnée client. Si l'état préalable ne peut pas être relevé de manière sûre ou si le journal ne peut pas être écrit, arrête les changements. Si une interruption laisse un doute, relis l'état avant de reprendre ; ne rejoue rien automatiquement.

## d. Choisir les modules et vérifier les outils

La table ci-dessous est **la seule source des besoins** : génère à partir d'elle les choix de modules, la liste d'outils à contrôler et les liens officiels à donner. Aucun outil autre que ceux exigés par les choix n'est à installer.

| Module | À quoi il sert | Besoins et pages officielles |
| :--- | :--- | :--- |
| Base : travail direct avec Dot | Préparer, envoyer avec accord et vérifier un premier travail en lecture seule. | Hôte capable de lire une skill ; Dot disponible dans [ChatGPT pour ordinateur](https://chatgpt.com/download/). Si la récupération passe par un clone : [Git](https://git-scm.com/downloads). |
| Échange Drive et suivi Sheets (optionnel) | Déposer un livrable privé et, si demandé, tenir son tableau. | Connexions autorisées [Drive](https://support.google.com/drive/) et, pour le tableau seulement, [Sheets](https://support.google.com/docs/). [Drive pour ordinateur](https://support.google.com/drive/answer/10838124) facultatif pour la reprise locale. |
| Développement et revue GitHub (optionnel) | Rejouer un patch et vérifier une PR en brouillon et sa CI. | [Git](https://git-scm.com/downloads), [GitHub CLI](https://cli.github.com/) pour la revue locale authentifiée, outils de test et pages officielles indiqués par le projet. Si Dot doit écrire : application GitHub « ChatGPT Codex Connector » installée sur les seuls dépôts nécessaires. Voir [gestion des applications GitHub installées](https://docs.github.com/en/apps/using-github-apps/reviewing-and-modifying-installed-github-apps). |

Propose par formulaire **Commencer par la base seule (recommandé)**, **Choisir la base et des modules optionnels** (rien de coché), ou **Ne rien installer**. Pour chaque choix, vérifie toi-même les versions et l'accès effectif. Pour Dot, distingue disponibilité et fonctionnement constaté ; offre et menus restent à revérifier (voir [constats datés](verification.md#constats-datés-et-sources)). Ne crée pas d'autorisation, d'écriture test, de tâche ou d'achat pour prouver un accès sans accord.

**Exécuté par l'agent** (uniquement les vérifications utiles au module) :

```sh
git --version
gh --version
```

Pour **chaque outil manquant**, présente séparément ces trois choix :
1. **L'installer pour moi (recommandé si le module reste souhaité)** : obtenir l'accord avant toute modification. Utiliser le gestionnaire officiel adapté à l'hôte, vérifier l'identifiant exact du paquet et noter l'état précédent. Revérifier la version par le chemin de l'exécutable si la session n'a pas encore actualisé le PATH. Pour une connexion ou une application, suivre le parcours officiel d'autorisation et vérifier de nouveau, sans demander d'identifiant confidentiel.
2. **Je le ferai moi-même** : donner la page officielle de la table et laisser ce besoin en attente. L'installation guidée ne demande toujours aucune commande à la personne.
3. **Ne pas utiliser ce module** : laisser l'outil absent et poursuivre uniquement les modules compatibles. Si l'outil est indispensable à la base, s'arrêter sans inventer de repli.

## e. Réutiliser ce que la personne a déjà

Demande quels emplacements d'assistants elle autorise à consulter. Fais d'abord une **simulation en lecture seule** : comparer fichiers, versions ou empreintes et vérifier les connexions existantes. Montre la liste des fichiers à copier, les réglages éventuels et leur état précédent avant de proposer **Réutiliser l'identique et compléter seulement ce qui manque (recommandé)**, **Choisir une destination neuve**, ou **Ne rien changer**.

Après l'accord, copie les fichiers manquants de la skill dans la destination prévue par l'hôte. N'écrase aucun fichier ni réglage ; en cas de différence, montrer le diff et demander un choix, ou conserver l'existant. Pour toute modification des instructions de Dot ou des accès, montrer le changement proposé et obtenir un accord explicite séparé. Par défaut : traitement direct, sans PC ni sous-délégation. Vérifie les fichiers et réglages après l'action, puis journalise-les. Ne publie rien.

## h. Résumer et proposer le premier essai

Rends trois lignes : **Installé ou réutilisé** (par module, avec preuve), **Manquant** (par module, avec le blocage et le prochain choix), **Premier essai concret**. Exemple : [gabarit A](prompts.md), inventaire Dot en lecture seule d'un seul connecteur déjà autorisé, avec accès constaté, limites non vérifiables et relevé avant/après des compteurs visibles.

Propose **Faire cet essai en lecture seule (recommandé)**, **Voir le prompt sans l'envoyer**, ou **Ne pas lancer d'essai**. La personne peut le faire elle-même ; n'envoie pas de prompt à sa place sans accord explicite. Aucun test payant, publication ni réglage pour cet essai.

## i. Désinstaller à partir du journal, en ordre inverse

Lis le journal et l'état actuel, puis montre **sans écrire** le plan inverse, dernière action réussie d'abord. Propose **Défaire les changements journalisés sans retirer les outils partagés (recommandé)**, **Choisir les éléments à retirer**, ou **Annuler la désinstallation**.

Après accord, rejoue l'inverse de chaque entrée : retirer seulement ce qui était absent et a été ajouté par cette installation, ou restaurer l'état précédent enregistré. Ne touche pas à une copie ou un réglage préexistant réutilisé. Si un fichier a changé depuis, ne le retire ni ne l'écrase : le signaler et demander un choix. Garder les logiciels par défaut ; pour leur retrait, obtenir un nouvel accord par formulaire après vérification des autres usages.

Vérifie chaque retour à l'état prévu avant de marquer l'entrée comme annulée. Conserve les entrées en attente et la trace des restaurations jusqu'à la confirmation finale. Sans journal fiable, ne désinstalle rien à l'aveugle. Résume ce qui a été retiré, restauré ou conservé.
