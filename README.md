# AI FREE MOVIES

**AI FREE MOVIES** est une application de streaming personnelle construite avec Next.js, React, TypeScript et Firebase. Elle présente un catalogue de films et de séries, se connecte à un serveur Plex personnel et propose une interface sombre inspirée des plateformes de streaming.

Site : https://ai-free-movies.onrender.com/

> **État du projet :** plusieurs écrans et intégrations sont en place, mais certaines fonctions dépendent encore de la configuration du serveur Plex, de services externes et de tests sur le site déployé. Une fonction présente dans l'interface n'est pas nécessairement validée en production.

---

## 1. Fonctionnalités réalisées

### Interface et navigation
- Interface sombre de type Netflix avec identité **AI FREE MOVIES**.
- Navigation entre Accueil, Films, Séries, Expo et Ma liste.
- Rangées horizontales de contenus avec navigation par flèches.
- Bandeau principal / contenus mis en avant et cartes de films et séries.
- Fiches de détails avec synopsis, genres, durée, année, notes et informations disponibles.
- Affichage des affiches, arrière-plans et logos lorsqu'une source les fournit.
- Mise en page adaptée aux écrans mobiles et aux ordinateurs.
- Masquage de plusieurs barres de défilement visibles dans les panneaux et rangées.

### Catalogue Plex
- Connexion du compte Plex et enregistrement de la configuration du serveur.
- Vérification de l'état de connexion et action de déconnexion depuis l'administration.
- Chargement des bibliothèques Plex Films et Séries par des routes serveur.
- Affichage des métadonnées disponibles : titre, résumé, année, genres, durée, note, date d'ajout, studio, classification et distribution.
- Fiches de séries avec saisons sélectionnables et liste des épisodes.
- Lecture déclenchée depuis une fiche de film ou depuis un épisode.
- Filtrage des contenus sportifs de la bibliothèque Plex pour les rediffusions Football, Formule 1 et MMA.

### Lecteur vidéo Plex\n- Reprise de lecture : si une progression existe, le lecteur propose de continuer à la position sauvegardée ou de recommencer depuis le début.\n- Enregistrement périodique de la position dans `users/{uid}/playbackProgress/{ratingKey}` et sauvegarde à la fermeture.\n- Marquage de la lecture comme terminée lorsque la vidéo arrive à sa fin.
- Lecteur intégré dans l'application, avec retour au catalogue et fermeture.
- Commandes personnalisées : lecture / pause, avance de 10 secondes, retour de 10 secondes.
- Barre de progression et affichage du temps écoulé / de la durée.
- Contrôle du volume et mode silencieux.
- Bouton plein écran.
- Intégration de HLS.js pour lire les flux HLS dans les navigateurs compatibles.
- Route serveur prévue pour demander à Plex un flux HLS avec transcodage et relayer les playlists et segments vidéo sans exposer le jeton Plex dans l'adresse du lecteur.

**Important :** le code de lecture HLS et les commandes du lecteur sont intégrés, mais la lecture effective doit encore être testée avec le serveur Plex réel et le déploiement Render. Le statut « Plex connecté » confirme que le serveur répond à la vérification d'identité ; il ne garantit pas à lui seul que Render peut atteindre les fichiers vidéo. L'accès distant HTTPS au serveur Plex doit être correctement configuré.

Les sélecteurs de langue audio, de sous-titres et de qualité vidéo ne sont pas encore des commandes fonctionnelles du lecteur.

### Apparence saisonnière\n- Habillage spécial Noël en décembre avec guirlandes, lumières festives, décorations et animations légères.\n- Bouton Lecture rouge premium avec mise en valeur au survol.\n\n### Recherche d'images et métadonnées
- Recherche des affiches et arrière-plans à partir du titre et de l'année via TMDB.
- Récupération des informations de distribution et des profils d'acteurs via TMDB lorsque disponibles.
- Secours TVmaze pour certaines affiches de séries.
- Secours OMDb facultatif si la variable serveur `OMDB_API_KEY` est configurée.
- Utilisation des images Plex comme solution de secours.
- Cache des images et des résultats pour éviter de répéter inutilement les mêmes requêtes.
- Chargement différé des images pour améliorer l'affichage du catalogue.
- Mention d'attribution TMDB affichée dans l'application.

Texte d'attribution :
> This product uses the TMDB API but is not endorsed or certified by TMDB.

### Profil utilisateur\n- Écran « Gérer le profil » accessible depuis le menu du profil.\n- Modification du nom affiché et de la biographie.\n- Import d'une photo de profil, redimensionnée et compressée dans le navigateur avant sauvegarde.\n- Sauvegarde des informations du profil dans `users/{uid}` dans Firestore et mise à jour du nom dans Firebase Authentication.\n- L'adresse e-mail reste liée au compte et n'est pas modifiable depuis cet écran.\n- La photo est stockée dans Firestore ; Firebase Storage n'est pas nécessaire pour cette fonction.\n\n### Distribution et profils
- Section Distribution sur les fiches de films lorsque TMDB fournit les acteurs.
- Ouverture d'un profil d'acteur avec biographie et filmographie.
- Possibilité d'ouvrir un titre de la filmographie s'il existe dans la bibliothèque Plex.
- Fonction Ma liste / favoris pour ajouter ou retirer des titres. La version actuelle conserve les favoris dans le stockage local du navigateur : ils ne sont donc pas encore synchronisés entre appareils.

### Expo et sport
- Espaces dédiés au Football, à la Formule 1 et au MMA.
- Séparation des contenus Direct et Rediffusions.
- Les rediffusions peuvent provenir des vidéos présentes dans la bibliothèque Plex.
- Les liens de directs sportifs doivent être fournis et gérés par l'administrateur. L'application ne fournit pas elle-même les droits ou les flux de diffusion.

### Comptes et administration
- Authentification Firebase par e-mail et mot de passe.
- Création de compte, connexion et déconnexion.
- Affichage du nom et de l'adresse e-mail du compte lorsque ces données sont disponibles.
- Réinitialisation du mot de passe par e-mail.
- Accès à l'administration limité aux comptes autorisés dans Firestore.
- Gestion de la connexion Plex depuis les fonctions d'administration.
- Configuration des contenus sportifs directs depuis l'espace d'administration, selon les champs prévus par l'interface.

---

## 2. Nouveautés et améliorations ajoutées au fil du projet

- Remplacement progressif des contenus de démonstration par les données du serveur Plex.
- Ajout des sections Films et Séries connectées aux bibliothèques Plex.
- Ajout des détails de films et de séries, des saisons et des épisodes.
- Ajout des boutons de lecture sur les films et les épisodes.
- Ajout du lecteur vidéo intégré et de ses commandes personnalisées.
- Ajout de la demande de flux HLS avec transcodage Plex et du relais serveur des ressources HLS.
- Ajout de HLS.js pour les navigateurs qui ne lisent pas directement HLS.
- Ajout de Ma liste / favoris.
- Ajout des profils d'acteurs et de leur filmographie.
- Ajout de l'organisation Expo : Football, Formule 1 et MMA.
- Ajout de l'utilisation de Plex pour les rediffusions sportives.
- Amélioration des rangées horizontales et de la navigation par flèches.
- Amélioration de l'affichage des fiches et des panneaux de détails.
- Amélioration du chargement des affiches avec cache et chargement différé.
- Ajout de sources de secours pour certaines images lorsque TMDB ne fournit pas de résultat.
- Ajout de l'attribution TMDB dans l'interface.
- Menu « Gérer le profil » avec modification du nom, de la biographie et de la photo de profil.\n- Chargement et sauvegarde du profil dans Firebase Authentication et Cloud Firestore (photo compressée côté navigateur, sans Firebase Storage).\n- Reprise de lecture Plex : proposition de continuer à la dernière position sauvegardée ou de recommencer depuis le début.\n- Sauvegarde périodique de la progression de lecture dans Firestore et sauvegarde à la fermeture du lecteur.\n- Style saisonnier spécial Noël : décorations festives, guirlandes lumineuses et effets visuels adaptés.\n- Bouton Lecture rouge premium avec effets visuels.

---

## 3. Éléments retirés, remplacés ou abandonnés

- Les anciens essais manuels de connexion Plex et les instructions temporaires de dépannage ne font plus partie du parcours normal de connexion.
- Les anciennes indications demandant à l'utilisateur de copier directement son jeton Plex dans le lecteur ne doivent pas être réintroduites.
- Les paramètres ont été regroupés dans le parcours du profil au lieu de conserver un bouton séparé dans la navigation principale.
- L'état de connexion Plex remplace l'ancien affichage d'aide à la connexion lorsque le serveur est déjà enregistré.
- Les rangées horizontales et les cartes remplacent progressivement les présentations de catalogue moins adaptées à une interface de streaming.
- Les rediffusions sportives sont séparées des directs : les rediffusions utilisent la bibliothèque Plex, tandis que les directs nécessitent des liens de diffusion configurés séparément.

---

## 4. Points à terminer ou à vérifier

- [ ] Tester de bout en bout la lecture réelle d'un film Plex depuis le site Render.
- [ ] Tester la lecture réelle d'un épisode Plex.
- [ ] Vérifier l'accès distant HTTPS entre Render et le serveur Plex, notamment les playlists et segments HLS.
- [ ] Afficher des erreurs de lecture précises si Plex ne peut pas fournir le flux.
- [ ] Ajouter la sélection fonctionnelle des pistes audio.
- [ ] Ajouter la sélection fonctionnelle des sous-titres.
- [ ] Ajouter, si Plex le permet pour le flux utilisé, un réglage de qualité vidéo.
- [ ] Vérifier le plein écran et les commandes du lecteur sur Android, ordinateur et tablette.
- [ ] Synchroniser Ma liste / favoris dans Firestore pour retrouver les favoris sur plusieurs appareils.
- [ ] Ajouter un historique de visionnage consultable dans le profil.\n- [ ] Tester sur le site Render la sauvegarde et la reprise de lecture sur plusieurs films et épisodes.
- [ ] Remplacer les éventuels contenus de démonstration restants par les contenus réels du catalogue.
- [ ] Alimenter les directs sportifs avec des sources autorisées et fiables.
- [ ] Vérifier les traductions Français / English sur toutes les pages.
- [ ] Effectuer une compilation de production et corriger les erreurs éventuelles.
- [ ] Vérifier le déploiement Render après chaque changement important.

---

## 5. Technologies

- Next.js 15
- React 19
- TypeScript
- Firebase Authentication
- Cloud Firestore
- Plex Media Server
- HLS.js
- Lucide React
- TMDB
- TVmaze (source de secours pour certaines séries)
- OMDb (source de secours facultative)

---

## 6. Configuration

Les secrets et clés API doivent être définis dans les variables d'environnement du service de déploiement et dans un fichier local non versionné pour le développement.

Variables utilisées selon les fonctionnalités :
- `TMDB_API_KEY` : accès à l'API TMDB.
- `OMDB_API_KEY` : facultative, pour le secours OMDb.
- Les paramètres Firebase doivent correspondre au projet Firebase **ai-free-movies**.
- La connexion Plex doit être effectuée depuis l'interface d'administration avec une adresse HTTPS accessible depuis Internet.

Ne jamais publier dans GitHub :
- un jeton Plex ;
- une clé de service Firebase ;
- un mot de passe ;
- une clé privée ou un secret de chiffrement ;
- un fichier `.env.local` contenant des secrets.

**Note de sécurité à vérifier :** le code actuel lit le champ `plexToken` depuis le document Firestore `integrations/plex`. Ne pas considérer ce jeton comme chiffré au repos sans avoir vérifié et déployé une vraie couche de chiffrement côté serveur et les règles Firestore adaptées. Le jeton ne doit jamais être envoyé au navigateur.

---

## 7. Installation locale

1. Installer une version LTS de Node.js.
2. Cloner le dépôt GitHub.
3. Installer les dépendances :

```bash
npm install
```

4. Configurer les variables d'environnement locales sans publier les secrets.
5. Lancer le serveur de développement :

```bash
npm run dev
```

6. Ouvrir http://localhost:3000.

Scripts disponibles :

```bash
npm run dev
npm run build
npm run start
npm run lint
```

---

## 8. Déploiement

Le site de production actuellement utilisé est :

https://ai-free-movies.onrender.com/

Le dépôt GitHub est relié au déploiement Render. Les changements poussés sur la branche `main` peuvent déclencher une nouvelle compilation. Après chaque modification, vérifier les journaux de build et attendre la fin du déploiement avant de tester le site.

**Aucune compilation ni lecture réelle en production n'est déclarée réussie par ce document sans test effectif.**

---

*README révisé le 3 décembre 2026.*
