# Makker — Roadmap

Backlog et décisions. Mis à jour par Claude à la fin de chaque tâche.
Tailles : **petit** (moins d'une demi-journée), **moyen** (1 à 2 jours), **gros** (plusieurs jours).

_Dernière mise à jour : 10/12/2026_

## État des lieux (10/12/2026)

- Le code écrit en local fin août (partenaires, messages privés, notifications) n'était pas
  sur GitHub. Il est sauvegardé dans la PR `claude/sauvegarde-locale`.
- La version sur l'App Store ne contient pas ces écrans, mais leurs tables existent déjà en base.
- Base : 12 tables (`profiles`, `sorties`, `participations`, `messages`, `direct_messages`,
  `direct_reads`, `conversation_reads`, `notifications`, `partnerships`, `push_tokens`,
  `blocked_users`, `reports`) et 2 espaces de stockage (`avatars`, `ride-media`).
  15 profils et 54 sorties.
- Le schéma de la base n'est versionné nulle part (dossier `supabase/migrations/` absent).
- Sécurité : audit fait le 10/12/2026. Le détail a été transmis à Maxime en dehors du dépôt,
  parce que le dépôt est public.
- La page `get-app/` du QR code des flyers renvoie une erreur 404.
- Le ping anti-pause de la base est désactivé par GitHub depuis fin octobre (inactivité).
- Expo : le projet est en SDK 54, la dernière version est le SDK 58.
- EAS Update est à moitié préparé dans le code local (`expo-updates`, canaux), jamais livré.

## Urgent (hors priorités)

| Tâche | Taille |
|---|---|
| Créer `docs/get-app/index.html` : App Store sur iPhone, Play Store (ou message d'attente) sur Android | petit |
| Réactiver le ping anti-pause de la base | petit |

## 1. Sécurité des données

| Tâche | Taille |
|---|---|
| Écrire les règles d'accès (RLS) des 12 tables dans `supabase/migrations/`, puis les appliquer après accord | gros |
| Tester chaque écran de l'app avec les nouvelles règles (feed, carte, chat, profil, partenaires) | moyen |
| Revoir les droits sur le stockage (`avatars`, `ride-media`) | moyen |
| Revoir les fonctions de notification de la base (configuration, droits d'exécution) | moyen |
| Activer la protection contre les mots de passe déjà fuités (réglage Auth) | petit |

## 2. Remise à niveau technique

| Tâche | Taille |
|---|---|
| Relire et merger la PR de sauvegarde du code local | petit |
| Versionner le schéma actuel de la base dans `supabase/migrations/` (lecture seule) | moyen |
| Exclure `supabase/functions/` de la vérification TypeScript de l'app | petit |
| Monter Expo du SDK 54 au SDK 58, un SDK à la fois | gros |
| Build de développement pour l'iPhone de Maxime | moyen |

## 3. Refonte de l'identité visuelle

| Tâche | Taille |
|---|---|
| Valider la direction (couleurs de la charte vs code, maquette d'un écran) | petit |
| Fichier de thème unique (couleurs, typo, espacements, rayons) | moyen |
| Charger Space Grotesk et Inter | petit |
| Jeu d'icônes cohérent et suppression des emojis (environ 190 lignes) | gros |
| Appliquer le thème écran par écran | gros |

## 4. Lancement Android

| Tâche | Taille |
|---|---|
| Compte Google Play Console (Maxime) | petit |
| Premier build Android et contrôle sur émulateur | moyen |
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
| Livrer partenaires, messages privés et notifications (déjà codés, à tester puis builder) | moyen |

## Décisions

- 10/12/2026 : les détails de sécurité ne sont pas écrits dans le dépôt tant qu'ils ne sont
  pas corrigés, car le dépôt GitHub est public.
