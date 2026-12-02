# AI FREE MOVIES

Plateforme de cinéma personnelle avec une interface inspirée des services de streaming, construite avec Next.js, React, TypeScript et Firebase. Le catalogue Films / Séries et les rediffusions sportives sont conçus pour utiliser le serveur Plex personnel.

> **Important :** ce README distingue les fonctions réellement connectées des éléments qui restent en démonstration ou en préparation.

## État actuel du projet

### Fonctions disponibles ou intégrées

- [x] Interface AI FREE MOVIES avec thème sombre et présentation de type Netflix.
- [x] Application Next.js 15, React 19 et TypeScript.
- [x] Authentification Firebase : connexion, création de compte et état de session.
- [x] Pages et navigation principales : Accueil, Films, Séries, Expo et Ma liste.
- [x] Menu de profil avec nom et adresse e-mail du compte connecté.
- [x] Paramètres du compte accessibles depuis le menu de profil.
- [x] Choix de langue Français / English ; la traduction de toutes les pages n'est pas encore complète.
- [x] Réinitialisation du mot de passe par e-mail Firebase.
- [x] Déconnexion du compte utilisateur.
- [x] Interface de paramètres organisée par catégories : lecture, langue et sous-titres, apparence, notifications, compte et sécurité, Plex et bibliothèque.
- [x] Panneau d'administration protégé par une autorisation administrateur Firebase.
- [x] Connexion du serveur Plex enregistrée de façon sécurisée dans Firestore.
- [x] Vérification de l'état de la connexion Plex et possibilité de déconnecter le serveur.
- [x] API serveur pour récupérer les bibliothèques Plex Films et Séries, leurs métadonnées, genres, dates d'ajout, durées et notes.
- [x] Affichage du vrai catalogue Plex dans les sections Films et Séries.
- [x] Rangées horizontales sur l'accueil : films à la une, films populaires, ajouts récents et contenus classés par genre.
- [x] Tri des films populaires à partir des notes Plex et des ajouts récents à partir de leur date d'ajout.
- [x] Rangées de genres lorsque les métadonnées Plex contiennent les genres correspondants.
- [x] Détection d'une rangée Anime à partir des genres d'animation présents dans Plex.
- [x] Section Expo organisée autour du Football, de la Formule 1 et du MMA, avec des vues Direct et Rediffusions.
- [x] Rediffusions sportives chargées depuis la bibliothèque Plex lorsqu'elles sont classées dans les bibliothèques prises en charge.
- [x] Lecteur vidéo personnalisé avec commandes lecture / pause, barre de progression, avance et retour de 10 secondes, volume, plein écran, choix audio et sous-titres.
- [x] Optimisation du chargement des affiches Plex : chargement différé, priorité aux premières affiches, réutilisation des images déjà téléchargées, cache de bibliothèque et affiches redimensionnées avec cache HTTP.
- [x] Recherche automatique des affiches avec TMDB en priorité, TVmaze en secours pour les séries, OMDb en secours facultatif (clé API requise), puis les images déjà présentes sur Plex.

### Fonctions présentes mais encore limitées ou en démonstration

- Les affiches et titres d'exemple encore visibles dans certaines parties de l'accueil et des fiches sont des données de démonstration ; ils ne proviennent pas tous de Plex.
- Le bandeau principal animé utilise actuellement les contenus de démonstration.
- Les rangées Anime et Genres dépendent des tags renseignés dans Plex. Un contenu sans genre correspondant peut ne pas apparaître dans ces rangées.
- La section Expo présente les catégories et les emplacements Direct / Rediffusions, mais les flux sportifs en direct ne sont pas encore fournis par un fournisseur de diffusion.
- Les rediffusions Plex ne sont disponibles que si les vidéos correspondantes sont présentes dans une bibliothèque Plex reconnue.
- Le lecteur possède son interface et ses commandes, mais la lecture réelle des films et épisodes depuis Plex n'est pas encore raccordée à la source vidéo Plex.
- Les sélecteurs de pistes audio et de sous-titres fonctionnent uniquement si la source vidéo fournit ces pistes.
- Ma liste, certains réglages et certaines informations de profil sont encore conservés localement dans l'état de l'interface ; leur synchronisation durable entre appareils reste à faire.
- L'historique de visionnage et la progression automatique nécessitent encore le raccordement du lecteur réel.
- Le changement de langue Français / English est partiel : certaines pages et certains textes restent à traduire.
- Les options de notifications, photo de profil et certaines préférences sont encore des éléments d'interface ou des fonctions incomplètes.

## Nouveautés ajoutées récemment

### Catalogue et accueil
- Connexion du catalogue aux données réelles du serveur Plex.
- Affichage des films et séries dans des rangées horizontales de style Netflix.
- Ajout des rangées Films à la une, Films populaires et Films récemment ajoutés.
- Ajout du classement par genres : horreur, super-héros, action, science-fiction, comédie, romance et aventure.
- Ajout de la détection des contenus Anime à partir des genres Plex.
- Ajout de la prise en charge des rediffusions sportives depuis Plex.

### Expo
- Organisation de la section Expo autour du Football, de la Formule 1 et du MMA.
- Séparation entre l'espace Direct et l'espace Rediffusions.
- Les rediffusions utilisent Plex ; elles sont séparées des futurs flux sportifs en direct.

### Plex et performances
- Connexion Plex sécurisée et enregistrée dans Firestore.
- Contrôle de l'état du serveur et action de déconnexion.
- Récupération du catalogue, des genres et des dates d'ajout via des routes serveur.
- Protection des routes d'images par session Firebase.
- Conservation chiffrée du jeton Plex côté serveur ; aucun jeton Plex ne doit être ajouté au code public.
- Recherche des affiches et arrière-plans TMDB à partir du titre et de l'année, avec sélection prudente pour éviter les correspondances manifestement incorrectes.
- Secours automatique TVmaze pour les séries si TMDB ne répond pas ou ne trouve pas d'image ; cette API ne nécessite pas de clé.
- Secours OMDb facultatif pour les films et séries si la variable serveur `OMDB_API_KEY` est configurée. OMDb fournit principalement les affiches, pas les arrière-plans.
- En dernier recours, l'application réutilise les images de la bibliothèque Plex ; si aucune source n'a d'image, elle affiche un emplacement neutre.
- Affichage de l’attribution TMDB dans l’interface : « This product uses the TMDB API but is not endorsed or certified by TMDB. »
- Ordre des sources d'images : TMDB, TVmaze pour les séries, OMDb si sa clé est configurée, puis Plex. Les sources de secours ne garantissent pas une couverture complète.
- Redimensionnement des affiches Plex et cache plus long.
- Chargement progressif des affiches et partage du cache entre les rangées de la page.

### Profil et paramètres
- Accès aux paramètres depuis le menu du profil.
- Affichage du nom et de l'e-mail Firebase.
- Réinitialisation du mot de passe et déconnexion.
- Choix de langue Français / English en cours de finalisation.

## Éléments retirés ou remplacés

- Le bouton de navigation indépendant « Paramètres » a été retiré : les paramètres sont maintenant accessibles depuis le bouton de profil, puis « Paramètres du compte ».
- Les anciens textes d'aide affichés dans l'interface pour expliquer manuellement le token Plex et les autorisations ont été retirés après la connexion.
- Le bouton « Se connecter avec Plex » n'est plus affiché comme action principale lorsque le serveur est déjà connecté ; il est remplacé par l'état connecté et l'action « Déconnecter ».
- Les anciennes étapes et indications temporaires utilisées pendant les essais de connexion Plex ne font plus partie du parcours normal de l'utilisateur.
- Les rediffusions sportives ont été séparées des flux en direct : les replays viennent de Plex, tandis que les directs attendent encore une source de diffusion.
- Les anciennes longues listes verticales de contenus sur l'accueil ont été remplacées par des rangées horizontales pour se rapprocher de l'expérience Netflix.

## Ce qui reste à faire

- [ ] Raccorder la lecture réelle des films et épisodes au serveur Plex.
- [ ] Connecter les pistes audio et sous-titres Plex au lecteur personnalisé.
- [ ] Mettre en place des sources légales et fiables pour les événements sportifs en direct.
- [ ] Finaliser une page Anime dédiée si elle est conservée dans la navigation.
- [ ] Rendre le bandeau principal dynamique à partir des contenus Plex.
- [ ] Sauvegarder Ma liste, les préférences et les données du profil dans Firestore.
- [ ] Finaliser l'historique de visionnage et la reprise de lecture.
- [ ] Terminer la traduction complète Français / English.
- [ ] Finaliser les notifications et les options de profil encore inactives.
- [ ] Tester les performances et le comportement sur téléphone, tablette et ordinateur.

## Technologies

- Next.js 15
- React 19
- TypeScript
- Firebase Authentication
- Cloud Firestore
- Plex Media Server
- Lucide React
- Vercel

## Lancer le projet en local

1. Installer Node.js (version LTS).
2. Cloner le dépôt GitHub.
3. Installer les dépendances avec npm install.
4. Créer le fichier .env.local à partir de .env.example, si ce fichier est disponible.
5. Démarrer le serveur de développement avec npm run dev.
6. Ouvrir http://localhost:3000.

## Configuration et sécurité

- Les variables sensibles doivent être configurées dans les variables d'environnement du serveur / de Vercel.
- PLEX_CONFIG_SECRET doit être une clé secrète robuste d'au moins 32 caractères.
- Ajouter `TMDB_API_KEY` dans les variables d'environnement de Vercel (et dans `.env.local` en développement) pour activer la source principale. Ne jamais inscrire la vraie clé dans GitHub.
- Ajouter facultativement `OMDB_API_KEY` dans les variables d'environnement de Vercel pour activer le secours OMDb. TVmaze et Plex ne nécessitent pas cette clé supplémentaire.
- Le jeton Plex est conservé chiffré côté serveur dans Firestore.
- Ne jamais publier un jeton Plex, une clé Firebase privée, une clé de service ou un secret dans GitHub, dans le code navigateur ou dans une capture publique.
- Les règles Firestore doivent être publiées et limiter l'écriture de la configuration Plex aux administrateurs autorisés.

## Déploiement

Le dépôt est relié à Vercel. Les commits envoyés sur la branche main peuvent déclencher un déploiement automatique. Vérifier le résultat de compilation et le statut Vercel avant de considérer une modification comme publiée.

---

*Documentation révisée le 3 décembre 2026. Les fonctions indiquées comme incomplètes restent à terminer et doivent être testées dans l'application déployée.*
