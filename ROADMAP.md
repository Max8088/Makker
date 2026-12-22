# Makker — Roadmap

Backlog et décisions. Mis à jour par Claude à la fin de chaque tâche.
Tailles : **petit** (moins d'une demi-journée), **moyen** (1 à 2 jours), **gros** (plusieurs jours).

_Dernière mise à jour : 22/12/2026_

## État des lieux (10/12/2026)

- Le code écrit en local fin août (partenaires, messages privés, notifications) est maintenant
  dans `main`.
- Les tables de ces écrans existent déjà en base. Le build iOS 1.0.1 du 26/08 a été fait depuis
  la copie locale : il contient peut-être déjà ces écrans (à vérifier sur l'iPhone).
- Base : 12 tables (`profiles`, `sorties`, `participations`, `messages`, `direct_messages`,
  `direct_reads`, `conversation_reads`, `notifications`, `partnerships`, `push_tokens`,
  `blocked_users`, `reports`) et 2 espaces de stockage (`avatars`, `ride-media`).
  15 profils et 54 sorties.
- Le schéma de la base est maintenant versionné dans `supabase/migrations/` (structure initiale
  du 10/12/2026).
- Sécurité : base protégée le 10/12/2026 (RLS sur les 12 tables, stockage, fonctions de
  notification). Testée sur iPhone par Maxime le 10/12/2026 (TestFlight 1.1.0, build 8).
- La page `get-app/` du QR code des flyers est en ligne depuis le 10/12/2026.
- Le ping anti-pause de la base est désactivé par GitHub depuis fin octobre (inactivité).
- Expo : le projet est en SDK 58 (`main`). La version 1.1.0 (build 8) est testée sur iPhone et
  dans TestFlight, pas encore publiée sur l'App Store. L'app demande désormais iOS 16.4 au minimum.
- EAS Update est à moitié préparé dans le code local (`expo-updates`, canaux), jamais livré.

## Urgent (hors priorités)

| Tâche | Taille |
|---|---|
| ~~Mettre en ligne la page `get-app/`~~ (fait le 10/12/2026) ; scanner un flyer pour vérifier | ~~petit~~ |
| Réactiver le ping anti-pause de la base | petit |
| **Avant d'annoncer l'app** : supprimer les sorties de test à venir (9, jusqu'au 30/12/2026). Maxime s'en occupe | petit |

## En cours : finir Makker, puis les idées venues de Rovent (14/12/2026)

Une branche par phase, une PR par sujet, captures avant/après. Toute modification de la base :
migration écrite d'abord, appliquée après l'accord de Maxime.

### Phase 1 : corrections avant la soumission (branche `claude/avant-soumission`)

| Tâche | Taille |
|---|---|
| ~~Barre d'état lisible partout (texte clair, apparence sombre, léger fondu sombre sous l'heure sur les photos) ; clavier, sélecteurs de date et alertes sombres~~ (fait le 14/12/2026) | ~~petit~~ |
| ~~Titres sur 2 lignes au plus, puis « … » (carte, messages, sorties)~~ (fait le 14/12/2026) | ~~petit~~ |
| ~~Carte : le logo Google reste visible au-dessus des affiches et de la barre (obligation de Google)~~ (fait le 14/12/2026) | ~~petit~~ |
| ~~Messages : « Lance la discussion » au lieu de « Aucun message »~~ (fait le 14/12/2026) | ~~petit~~ |
| ~~Profil : les chiffres ne comptent que les sorties passées où l'on a vraiment été (ni à venir, ni générées)~~ (fait le 14/12/2026) | ~~petit~~ |
| ~~Carte : replier les affiches d'un glissement vers le bas, les rouvrir avec une petite flèche~~ (fait le 14/12/2026) | ~~petit~~ |
| ~~Réglages : « Noter Makker sur l'App Store » et « Donner mon avis » (table `feedback`)~~ (fait le 14/12/2026) | ~~petit~~ |
| ~~Sortie à la une : badge « Dans 5 jours » à partir de 2 jours~~ (fait le 14/12/2026) | ~~petit~~ |
| ~~Exigences d'Apple : vérifier et montrer Signaler, Bloquer, Supprimer mon compte, CGU~~ (fait le 14/12/2026) | ~~petit~~ |
| ~~Captures App Store au format demandé, avec une phrase courte, et texte « Nouveautés »~~ (fait le 14/12/2026) | ~~moyen~~ |
| ~~Build TestFlight~~ (1.2.0 build 12, testé par Maxime le 14/12/2026) ; Maxime soumet à Apple | petit |
| ~~Appliquer la migration `20261214000100_avis.sql` (table `feedback`)~~ (appliquée par Maxime le 14/12/2026) | ~~petit~~ |
| ~~Remplacer la capture App Store de la carte par une vraie capture d'iPhone~~ (fait le 22/12/2026) | ~~petit~~ |
| Carte : au premier cadrage, laisser de la place sous les épingles du bas (elles peuvent se cacher derrière la flèche et « Autour de moi ») | petit |

### Phase 2 : fonctions inspirées de Rovent, dans cet ordre

| Tâche | Taille |
|---|---|
| ~~Sorties répétées (une fois, chaque semaine, toutes les 2 semaines) : une sortie par date, reliées en série, créées 8 semaines à l'avance puis prolongées ; annuler une date ou la série~~ (fait le 14/12/2026, PR 24 ; tâche de nuit `makker-prolonger-series` : 8 passages réussis au 22/12/2026) | ~~gros~~ |
| ~~Calcul automatique : 2 valeurs parmi durée, distance et allure, la 3e se calcule (km/h pour le vélo, min/km à pied)~~ (fait le 14/12/2026, PR 25) | ~~petit~~ |
| ~~Point de rendez-vous et tracé réservés aux inscrits, protégés côté serveur (table lisible seulement par les inscrits et l'organisateur) ; avant l'inscription, quartier et cercle de 500 m~~ (fait le 14/12/2026, PR 26 ; migrations appliquées et vérifiées le 14/12/2026) | ~~moyen~~ |
| Liste d'attente : quand une place se libère, le premier est inscrit et prévenu | moyen |
| Matériel (facultatif) et rappel la veille vers 18 h (tâche planifiée Supabase + Edge Function) | moyen |
| Badge « Organisateur vérifié » pour les clubs et magasins (activé depuis l'Admin) | petit |

### Phase 3 : apparence claire, sombre ou automatique

| Tâche | Taille |
|---|---|
| ~~Planche de la version claire (Sorties + Carte)~~ (planche 9, validée par Maxime le 14/12/2026) | ~~petit~~ |
| Au codage : sur les photos en haut d'écran, garder l'heure claire en apparence claire (le fondu est sombre) | petit |
| Réglage « Apparence » (Clair / Sombre / Automatique), apparence automatique, carte claire assortie | moyen |

### À ne pas reprendre de Rovent

Pas de posts, de stories ni de fil social. Pas de points, de classement ni de badges de jeu.
Pas de bannière promotionnelle répétée. Pas de couleur par sport ni par niveau. Pas d'anglais
dans l'interface.

## 1. Sécurité des données

| Tâche | Taille |
|---|---|
| ~~Règles d'accès (RLS), stockage et fonctions : écrites, testées et appliquées en production~~ (fait le 10/12/2026) | ~~gros~~ |
| Renouveler la clé secrète des notifications (Maxime la régénère dans Supabase, Claude met à jour le Vault) | petit |
| ~~Tester l'app avec les nouvelles règles~~ (fait par Maxime le 10/12/2026) | ~~petit~~ |
| Tester avec un 2e compte : message reçu en direct et notification | petit |
| Médias des messages privés : passer dans un espace de stockage privé (liens signés) | moyen |
| Messages « système » du chat : les créer côté base (trigger) plutôt que dans l'app | petit |
| Protection contre les mots de passe déjà fuités (réglage Auth, à vérifier selon le plan Supabase) | petit |

## 2. Remise à niveau technique

| Tâche | Taille |
|---|---|
| ~~Relire et merger la PR de sauvegarde du code local~~ (fait le 10/12/2026, avec les PR sécurité et Expo 58) | ~~petit~~ |
| ~~Versionner le schéma actuel de la base dans `supabase/migrations/`~~ (fait) | ~~moyen~~ |
| Ajouter les clés étrangères manquantes (supprimer une sortie laisse ses messages en base) | petit |
| ~~Exclure `supabase/functions/` de la vérification TypeScript de l'app~~ (fait) | ~~petit~~ |
| ~~Monter Expo du SDK 54 au SDK 58, un SDK à la fois~~ (fait et testé sur iPhone le 10/12/2026) | ~~gros~~ |
| ~~Sortir le projet de OneDrive~~ (fait : le projet est dans `C:\Users\maxim\Projets\makker`) | ~~petit~~ |
| ~~Build de développement pour l'iPhone de Maxime~~ (fait le 10/12/2026) | ~~moyen~~ |

## 3. Refonte de l'identité visuelle

| Tâche | Taille |
|---|---|
| ~~Choisir la direction de design~~ (Maxime : direction 3 « L'affiche », version hybride, le 10/12/2026) | ~~petit~~ |
| ~~Valider les six planches de la direction 3~~ (validées le 10/12/2026) | ~~petit~~ |
| ~~Étape 1. Système : thème, polices, icônes, barre d'onglets~~ (testée par Maxime le 10/12/2026) | ~~moyen~~ |
| ~~Étape 2. Sorties et fiche, avec les états et l'écran vide~~ (testée par Maxime le 10/12/2026) | ~~moyen~~ |
| ~~Espace de stockage `banque-photos`~~ (créé et rempli par Maxime le 11/12/2026, 16 photos) | ~~petit~~ |
| ~~Étape 3. Créer en 3 étapes, écran « Voici ton affiche », QR code, WhatsApp~~ (testée par Maxime le 10/12/2026) | ~~gros~~ |
| Étape 3 bis. Partage de l'affiche en story Instagram (demande un nouveau build), « Changer la photo » (demande une colonne en base), page web par sortie | moyen |
| ~~Étape 4. Messages~~ (testée par Maxime le 10/12/2026) | ~~moyen~~ |
| ~~Étape 5. Profil : le mien, celui des autres, réglages, notifications~~ (testée par Maxime le 10/12/2026) | ~~moyen~~ |
| ~~Étape 5 bis. Messages privés sans système de partenaires : migration `20261210000500_messages_prives.sql`~~ (appliquée par Maxime le 10/12/2026) | ~~petit~~ |
| Étape 5 ter. Fiabilité : l'organisateur confirme qui était là après la sortie (rien ne s'affiche avant) | moyen |
| ~~Étape 6. Carte : nouvel écran~~ (testée par Maxime le 10/12/2026) | ~~moyen~~ |
| ~~Étape 6 bis. Plan Google Maps aux couleurs de Makker~~ (clé créée par Maxime le 13/12/2026, rangée sur Expo, branchée dans `app.config.js`) | ~~petit~~ |
| ~~Étape 7. Connexion, inscription en 3 étapes et premiers pas~~ (testée par Maxime le 11/12/2026) | ~~moyen~~ |
| ~~Trois bugs de connexion~~ (testés par Maxime le 11/12/2026) | ~~petit~~ |
| ~~Modèles d'e-mail en français~~ (collés par Maxime le 11/12/2026) | ~~petit~~ |
| ~~Migration `20261211000100_sports_et_alertes.sql`~~ (appliquée par Maxime le 11/12/2026, alerte testée le 13/12/2026) | ~~petit~~ |
| Pages d'administration : encore à l'ancien style (visibles par Maxime seulement) | moyen |
| Plus tard : le tracé du parcours (GPX) sur la carte et la fiche | gros |

## 4. Lancement Android

| Tâche | Taille |
|---|---|
| Compte Google Play Console (Maxime) | petit |
| Premier build Android et contrôle sur émulateur | moyen |
| Remplacer l'icône Android provisoire (grille d'exemple d'Expo) | petit |
| Clé Google Maps pour la carte Android | petit |
| Première mise en ligne manuelle dans la Play Console | moyen |
| Brancher la page `get-app/` sur le Play Store | petit |

## 5. Automatisation des livraisons

| Tâche | Taille |
|---|---|
| Finir EAS Update (déjà préparé dans le code) et faire une première mise à jour test | moyen |
| EAS Workflows : build et envoi à TestFlight automatiques | moyen |

## 6. Nouvelles fonctionnalités

| Tâche | Taille |
|---|---|
| Notification quand on reçoit un message privé (migration `20261210000600_notification_messages_prives.sql` appliquée par Maxime le 10/12/2026, PR à valider) | moyen |

## Décisions

- 10/12/2026 : les sorties de test restent en base pendant la refonte, pour vérifier les écrans.
  Maxime les retire quand les premiers utilisateurs arrivent.
- 10/12/2026 : refonte dans l'ordre système, Sorties et fiche, Créer, Messages, Profil, Carte.
  Les PR vont dans `claude/refonte-design`, pas dans `main` : `main` reste publiable à tout
  moment. Une seule PR finale ira de `claude/refonte-design` vers `main`.
- 10/12/2026 : pas de système d'amis en V1. Le profil public propose « Envoyer un message ».
  La fiabilité ne s'affiche qu'à partir de 3 sorties et si elle atteint 80 %.
- 10/12/2026 : l'affiche partagée montre le niveau et un lien court ou un QR code vers la sortie.
- 11/12/2026 : une seule échelle de niveau, Débutant, Intermédiaire, Confirmé, pour les personnes et les
  sorties, avec un repère chiffré par sport (`lib/niveaux.ts`). Un niveau par sport choisi.
- 11/12/2026 : le nom de famille n'est plus demandé à l'inscription.
- 14/12/2026 : la version 1.2.0 (build 12) est celle envoyée à Apple. « Noter Makker » ouvre la page d'avis de
  l'App Store (recommandation d'Apple pour un bouton), sans la fenêtre de note intégrée.
- 14/12/2026 : la phase 2 est testée sur TestFlight en 1.3.0, sans toucher à la 1.2.0 envoyée à Apple.
- 22/12/2026 : règle des photos. On ne montre que des gens qui font du sport ensemble, au moins deux : une
  photo de sportif seul est contraire à la vision de Makker. Cinq photos ou plus par sport, en noir et blanc,
  et une photo de fin de journée pour les footings du soir. Ajouter une photo : voir `scripts/photos.py`.
- 22/12/2026 : la 1.3.0 (build 13) est testée par Maxime. Elle remplace la 1.2.0, jamais publiée, pour
  la prochaine publication sur l'App Store : seule la 1.3.0 montre l'adresse exacte aux inscrits.
- 14/12/2026 : planche 9 (apparence claire) validée : Clair, Sombre ou Automatique dans les Réglages.
- 11/12/2026 : à garder pour Apple : règles à l'accueil et à l'inscription, Signaler (appui long sur un message,
  de groupe ou privé, et menu du profil), Bloquer (menu du profil), Supprimer mon compte (Réglages).
- 13/12/2026 : version 1.2.0 = toute la refonte. Écran de lancement navy, comme le reste de l'app.
- 11/12/2026 : toutes les étapes de la refonte sont réunies dans `claude/refonte-design`. La PR finale vers
  `main` attend l'accord de Maxime. Prochaine publication sur l'App Store : la refonte, en 1.2.0 (la 1.1.0 reste
  sur TestFlight).
- 10/12/2026 : blocage au démarrage corrigé dans la 1.1.0 (build 9), envoyée sur TestFlight.
- 10/12/2026 : la carte ne demande la position que si on touche « Autour de moi ».
- 10/12/2026 : on peut écrire en privé à quelqu'un avec qui on a une sortie en commun, à
  l'organisateur d'une sortie à venir ou à quelqu'un qui nous a déjà écrit, sauf blocage.
- 10/12/2026 : le profil public ne montre que le prénom, la ville et les sorties à venir. Les lieux
  de départ habituels ne sont pas affichés, pour qu'on ne devine pas où la personne habite.
- 10/12/2026 : la carte passera à Google Maps (Maxime crée le compte Google Cloud lui-même).
- 10/12/2026 : noir et blanc. Les photos de la banque sont traitées une fois, à l'avance. Pour
  les photos importées, React Native 0.88 sait le faire en direct sur iPhone (`filter`).
- 10/12/2026 : l'organisateur compte dans les places (« 4 sur 8 » comprend l'organisateur).
- 10/12/2026 : direction de design choisie, la 3 « L'affiche » en version hybride : fond navy,
  photos en noir et blanc, violet en bandeau, une seule couleur pour tous les sports.
- 10/12/2026 : l'écran de lancement affiche le logo Makker sur fond clair, à la place de la
  grille d'exemple d'Expo (choix de Claude, à confirmer par Maxime pendant le test).
- 10/12/2026 : quatre flyers validés par Maxime, un par public (vélo, Lyon, dimanche, running).
- 10/12/2026 : une faille de sécurité n'est jamais décrite dans le dépôt avant d'être corrigée
  en production, car le dépôt GitHub est public.
- 10/12/2026 : les partenariats acceptés sont visibles par tous les membres connectés (le
  profil public affiche le nombre de partenaires). Les demandes en attente restent privées.
