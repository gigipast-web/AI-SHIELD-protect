# Spécification de sécurité Firestore — AI SHIELD

## Invariants de données
1. Toutes les données sont strictement cloisonnées sous `/users/{userId}/...` et accessibles uniquement par le propriétaire authentifié avec email vérifié (`request.auth.uid == userId && request.auth.token.email_verified == true`).
2. Aucune opération `list` globale inter-utilisateurs n'est autorisée ; chaque `list` vérifie `resource.data.ownerId == request.auth.uid`.
3. Tous les champs `ownerId` et `createdAt` sont immuables après création et validés contre `request.auth.uid` et `request.time`.
4. Aucun secret brut (clé API complète, blob vidéo/image/audio en base64) n'est stocké dans Firestore.
5. Chaque identifiant de document respecte `^[a-zA-Z0-9_\-]+$` (<= 128 caractères).
6. Chaque écriture (`create` et `update`) passe par une fonction de validation stricte (`isValid[Entity]`) avec contrôle des clés (`hasAll`/`hasOnly` à la création, `affectedKeys().hasOnly(...)` à la mise à jour), des types et des tailles maximales.

## Scénarios adversariaux vérifiés (« Dirty Dozen »)
1. Lecture du profil `/users/autreUid` par un utilisateur connecté non propriétaire → `PERMISSION_DENIED`.
2. Création d'un incident avec `ownerId: "autreUid"` sous `/users/monUid/incidents/...` → `PERMISSION_DENIED`.
3. Ajout d'un champ fantôme `isAdmin: true` lors de la création de `/users/monUid` → `PERMISSION_DENIED`.
4. Mise à jour d'un incident avec un champ non autorisé `title` ou `ownerId` → `PERMISSION_DENIED`.
5. Injection d'un ID de document contenant des espaces ou dépassant 128 caractères → `PERMISSION_DENIED`.
6. Écriture avec `email_verified: false` même si l'UID correspond → `PERMISSION_DENIED`.
7. Création d'un scan avec `riskScore: 150` ou `verdict: "inconnu"` → `PERMISSION_DENIED`.
8. Injection d'un tableau `recommendations` de plus de 6 éléments ou non typé → `PERMISSION_DENIED`.
9. Falsification de `createdAt` avec une date client passée au lieu de `request.time` → `PERMISSION_DENIED`.
10. Création d'une règle `MonitoringRule` avec un `pattern` vide ou > 180 caractères → `PERMISSION_DENIED`.
11. Création d'un connecteur contenant un champ secret `apiKey` non autorisé → `PERMISSION_DENIED`.
12. Lecture ou suppression sur un chemin hors schéma `/admin/config` → `PERMISSION_DENIED` (règle par défaut `allow read, write: if false;`).
