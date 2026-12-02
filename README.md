# AI FREE Movies

Interface de streaming personnalisée, conçue pour utiliser une bibliothèque **Plex Media Server** existante.

## État actuel

- Première interface responsive inspirée des plateformes de streaming.
- Navigation Accueil / Films / Séries / Ma liste.
- Barre de recherche locale et liste personnelle de démonstration.
- Préparation de la configuration Plex via variables d'environnement.

> Les affiches et titres actuellement visibles sont des exemples de démonstration. La connexion Plex et la lecture réelle ne sont pas encore activées.

## Technologies

- Next.js
- React
- TypeScript
- Lucide Icons

## Démarrer en local

1. Installer Node.js (version LTS).
2. Cloner ce dépôt.
3. Installer les dépendances avec `npm install`.
4. Copier `.env.example` vers `.env.local`.
5. Lancer `npm run dev`.

Ouvrir ensuite http://localhost:3000.

## Configuration Plex à venir

Les variables prévues sont `PLEX_URL` et `PLEX_TOKEN`. Le vrai token doit rester dans les variables d'environnement du serveur et ne doit jamais être ajouté au dépôt Git.

## Prochaines étapes

1. Connexion sécurisée à Plex.
2. Lecture des bibliothèques Films et Séries.
3. Affichage des vrais titres, affiches et métadonnées.
4. Lecture vidéo via Plex.
5. Comptes et profils utilisateurs.
