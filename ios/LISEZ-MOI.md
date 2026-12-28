# Application Course pour iPhone

La page Courses garde une liste locale utilisable hors ligne. La loupe ou le champ de recherche filtre les articles présents. Touche **+** pour scanner un code ou saisir un nom. Les suggestions reprennent les produits mémorisés, les habituels et les achats précédents.

**Liste partagée** (icône de groupe en haut à gauche) ouvre l’espace web familial, distinct de la liste locale. Sur iPhone, saisis l’adresse HTTPS de ton site puis connecte-toi avec ton compte. Les modifications faites dans cet espace sont enregistrées sur le serveur familial. Utilise Actualiser pour récupérer les changements.

Dans le simulateur, le serveur par défaut est localhost sur le port 3000. Depuis le dossier ios, lance le serveur partagé du dépôt.

```sh
cd .. && npm start
```

## Ouvrir et tester le projet

Ouvre `Application Course.xcodeproj` dans Xcode, choisis le schéma **Application Course**, sélectionne un simulateur ou un iPhone, puis clique sur **Run**. Le projet cible iOS 17 ou une version ultérieure.

Le schéma compile aussi la cible **LiveCourseWidget**, intégrée dans l’application.

## Pages et ajout rapide

- **Courses** : liste groupée par catégorie, recherche, modification d’un article, détection de doublons dans les ajouts rapides et détaillés, cases à cocher, vidage avec confirmation, impression, partage, PDF, QR code et scanner de codes-barres.
- **Planning** : titre, date, responsable, budget précis au centime et démarrage/terminaison d’une course avec restriction d’édition pendant le magasin.
- **Mode magasin** : bouton **Ouvrir** pendant une course pour voir les produits restants et déjà pris, scanner et terminer la course. Le scanner ouvert depuis la liste principale pendant une course coche l’article correspondant ou l’ajoute directement comme pris.
- **Famille** : nom de la famille, membres locaux, magasin préféré, budget par défaut et notes.
- **Habituels** : accessible depuis le menu **…** de la page Courses pour gérer les produits habituels, les ajouter sans doublon et les scanner.
- **Historique** : courses terminées et recopiage d’une ancienne liste sans dupliquer les produits déjà présents.
- **Réglages** : accessible depuis le menu **…** de la page Courses.

Pour préciser la quantité, le prix ou la priorité, ouvre **… → Nouvel article**.

## Notifications et Live Activities

Les **notifications locales** et les **Live Activities** ne nécessitent pas de serveur. Active le rappel quotidien dans **Réglages**, puis choisis son heure. Un bouton permet d’envoyer une notification de test.

Pour démarrer une Live Activity, utilise **Planning → Démarrer les courses** après avoir choisi le responsable. Le widget `LiveCourseWidget` affiche l’avancement sur l’écran verrouillé et dans le Dynamic Island sur un iPhone compatible. Les notifications push via APNs ne sont pas incluses.

## Réinitialisation de la démo

Les produits marqués comme démo peuvent être supprimés avec **Réglages → Supprimer les produits de démo**. Au lancement normal, l’application supprime aussi les anciens produits de démo sans effacer les produits ajoutés par l’utilisateur.



## Préparer l’installation sur ton iPhone

1. Connecte ton iPhone au Mac et déverrouille-le.
2. Dans Xcode, ouvre **Signing & Capabilities** pour la cible **Application Course** et choisis ton équipe de développement Apple.
3. Vérifie que la cible **LiveCourseWidget** utilise la même équipe et le même identifiant de signature.
4. Sélectionne ton iPhone physique puis lance **Product → Run**.

Une Live Activity réelle se teste de préférence sur un iPhone physique avec iOS 17 ou ultérieur. Pour installer en développement, l’iPhone doit être connecté, déverrouillé et le **Mode développeur** activé. Tu peux le désactiver ensuite pour ta sécurité ; cela empêchera seulement de nouvelles installations de développement.

## Vérifications

Le scanner optique et les Live Activities restent à vérifier sur un iPhone physique.


