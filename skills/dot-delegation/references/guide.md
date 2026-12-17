# Démarrage guidé

La personne ne tape aucune commande. Elle choisit les accès, clique dans les interfaces et valide les opérations sensibles. L'orchestrateur installe ou vérifie seulement ce qui manque, et tient un journal privé des changements (quoi, état avant/après, date, preuve et annulation possible). Ne mets aucun identifiant sensible dans ce journal.

## 1. Récupérer la skill

Demande à l'orchestrateur de récupérer le dossier complet de la skill depuis le catalogue approuvé et de le placer dans l'assistant et le périmètre choisis. S'il existe déjà, compare les fichiers ; ne remplace rien sans accord. Vérifie que le point d'entrée et les quatre références sont présents. Aucun script d'installation n'est nécessaire dans la skill.

## 2. Vérifier ce qui est déjà disponible

Seule table des besoins. Sources des indications relatives à Dot : **brief anonymisé, §2 à §5, relevé du 17 décembre 2026** ; les informations de produit ne sont pas des garanties de disponibilité. Voir aussi les [constats et limites](verification.md#constats-datés-et-sources).

| Besoin | Quand | Vérifier ce qui existe ; sinon |
| :--- | :--- | :--- |
| Dot dans ChatGPT pour ordinateur | Tous les usages | Si le fil Dot est déjà visible, ne change pas d'offre. Offre, région et âge à vérifier. Au 17 décembre 2026, le brief rapporte l'ouverture à Plus depuis le 2 décembre pour les personnes majeures dans les régions prises en charge ; voir les [notes de version OpenAI](https://help.openai.com/en/articles/6825453-chatgpt-release-notes). |
| Drive et, si nécessaire, Sheets | Dépôt ou suivi des résultats | Réutilise les connexions existantes. Vérifie lecture et le droit d'écriture sur une destination d'essai autorisée ; pas d'écriture avec le gabarit A. |
| GitHub avec « ChatGPT Codex Connector » | Développement avec PR | Vérifie que l'application est **installée**, et non seulement autorisée. La personne choisit « Only select repositories » et ne sélectionne que les dépôts audités nécessaires. |
| Outils de l'orchestrateur | Rejeu de code et lecture de CI | Vérifie Git, la CLI GitHub authentifiée et les outils de test existants. L'orchestrateur les utilise ; ne fais jamais taper une commande à la personne et ne demande jamais ses secrets dans le fil. |
| Google Drive pour ordinateur, en diffusion | Option pour le rejeu local | Réutilise-le s'il existe ; sinon l'orchestrateur récupère les livrables dans Drive. Ne donne pas à Dot l'accès au PC. |
| Espace ChatGPT privé | Option pour ranger les travaux | Utilise un espace privé autorisé ; accueil, journal, tâches, automatisations et mémoire sont facultatifs. Ne crée ni page ni espace par défaut. |

## 3. Régler et contrôler (seulement avec accord)

Les noms des menus ci-dessous sont ceux relevés au **17 décembre 2026** (brief anonymisé, §3). Relis les instructions existantes en entier : elles peuvent avoir évolué. Dans le profil, cherche **Personnalisation → Instructions personnalisées → Dot → Modifier**. Ne remplace pas d'autres consignes. Avec l'accord de la personne, enregistre le texte adapté puis rouvre-le.

```text
Réponds en français. Travaille directement dans ce fil avec ton ordinateur cloud, tes connecteurs
et ton navigateur, même pour les travaux longs. Pas d'agent, de sous-agent, de tâche indépendante,
de tâche Work ou Codex sans demande explicite pour ce tour. Si le mode direct ne suffit pas,
arrête-toi et demande. Ni accès à mon ordinateur ni achat.
Sur GitHub : uniquement les branches et PR en brouillon explicitement autorisées. Pas de push
sur la branche principale, de fusion, de changement de réglages ou de secrets. Aucune mention
d'IA ni de co-auteur dans les commits ou la PR.
Sérialise les écritures. Vérifie l'état avant toute relance ; après un refus d'autorisation,
arrête-toi sans contourner. Sépare constat, hypothèse et information non vérifiable.
Dépose un rapport court dans Drive seulement à ma demande.
```

Dans **Appareils**, vérifie que le PC indique **Aucun accès**. Si un accès existe, la personne choisit **Révoquer l'accès** (pas **Supprimer**), puis rouvre le panneau. Une consigne écrite n'est pas un verrou technique.

## 4. Premier usage, un essai à la fois

Fais envoyer le [gabarit A](prompts.md), relève les compteurs avant/après et relis les preuves. Si le travail direct est confirmé, passe à C puis D sur un dépôt de test approuvé. Ne lance ni lot ni planification avant d'avoir vérifié un essai représentatif. Le résultat acceptable peut être « indisponible » ou « non vérifiable ». N'annonce pas d'usage illimité.

## 5. Désinstaller en ordre inverse

Reprends le journal avec la personne ; ne retire que les changements réalisés pour ce flux, avec son accord. Arrête d'abord ses éventuels suivis planifiés ; garde les rapports ou livre-les avant de retirer un accès. Restaure les instructions précédentes si la personne le demande, **sans réactiver l'accès au PC par défaut**. Retire ensuite les accès GitHub/Drive ou options ajoutés uniquement pour ce flux, sans toucher à une connexion partagée par d'autres usages. Enfin, désinstalle la copie de cette skill et vérifie que les autres restent disponibles. La personne ne tape aucune commande.
