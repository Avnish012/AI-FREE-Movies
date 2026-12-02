# AI FREE MOVIES

Plateforme de cinéma personnelle avec une interface premium, pensée pour se connecter à une bibliothèque **Plex Media Server**.

> Ce dépôt présente l'avancement réel du projet. Les éléments marqués « Démonstration » utilisent encore des données d'exemple et ne doivent pas être confondus avec une fonction connectée à Plex.

## Avancement du projet

**Phase actuelle : interface et expérience utilisateur — en cours.**

### Déjà présent dans l'interface

- [x] Identité visuelle AI FREE MOVIES avec thème sombre.
- [x] Navigation : Accueil, Films, Séries et Ma liste.
- [x] Page Films séparée avec affiches, recherche et filtres par genre.
- [x] Page Séries séparée.
- [x] Fiches détaillées pour les films et les séries.
- [x] Pour les séries : sélection des saisons, liste d'épisodes, miniatures et bouton « Voir plus / Voir moins ».
- [x] Ajout et retrait de titres dans Ma liste.
- [x] Menu de profil accessible avec le bouton « A » en haut à droite.
- [x] Page Mon profil avec nom affiché, e-mail et description (données locales de démonstration).
- [x] Page Paramètres accessible depuis le menu du profil.
- [x] Réglages d'interface présents : lecture, langue et sous-titres, apparence, notifications, compte et sécurité, Plex et bibliothèque.
- [x] Choix de langue de l'interface Français / English commencé. La traduction de toute l'application reste à terminer.
- [x] Première route serveur de vérification de Plex préparée.

### Démonstration — pas encore connectée à un vrai service

- Les films, séries, affiches, notes, durées et épisodes affichés sont des exemples.
- Ma liste, les réglages et les informations du profil sont conservés uniquement dans l'état de la page ; ils ne sont pas encore sauvegardés durablement.
- Les boutons de lecture ne lancent pas encore de vidéo réelle.
- Les fonctions nécessitant des comptes, plusieurs profils, une authentification ou des notifications ne sont pas encore opérationnelles.

### Pas encore terminé

- [ ] Configurer et vérifier la connexion réelle au serveur Plex.
- [ ] Charger automatiquement les vrais films, séries, affiches et métadonnées depuis Plex.
- [ ] Lire les films et épisodes via Plex.
- [ ] Terminer la traduction de toutes les pages et de tous les messages en français et en anglais.
- [ ] Sauvegarder durablement les préférences, le profil et Ma liste.
- [ ] Mettre en place les comptes, l'authentification et la gestion des profils.
- [ ] Ajouter l'historique de visionnage et la gestion des appareils.
- [ ] Configurer les notifications si elles sont nécessaires.

## Prochaines étapes prévues

1. Finaliser et tester le changement de langue Français / English.
2. Configurer la connexion sécurisée à Plex.
3. Afficher le vrai catalogue Plex.
4. Activer la lecture vidéo.
5. Ajouter la sauvegarde des données et les comptes utilisateurs.

## Technologies

- Next.js 15
- React 19
- TypeScript
- Lucide React

## Lancer le projet en local

1. Installer Node.js (version LTS).
2. Cloner ce dépôt.
3. Installer les dépendances :

   ```bash
   npm install
   ```

4. Créer le fichier `.env.local` à partir de `.env.example`, si ce fichier est disponible.
5. Démarrer le serveur de développement :

   ```bash
   npm run dev
   ```

6. Ouvrir http://localhost:3000.

## Configuration Plex et sécurité

La connexion Plex utilise les variables serveur `PLEX_URL` et `PLEX_TOKEN`. Elles doivent être configurées dans l'environnement serveur (par exemple dans les variables d'environnement du déploiement).

**Ne jamais publier le token Plex dans le dépôt Git, dans le code côté navigateur ou dans une capture d'écran publique.**

## Déploiement

Le projet est relié à Vercel. Les changements poussés sur la branche `main` peuvent déclencher un déploiement automatique. Vérifier l'état du déploiement dans Vercel avant de considérer une version comme publiée.

---

*README mis à jour pour refléter l'état du projet au 2 décembre 2026.*
