# Rebuild Info.C · site vitrine (V0)

Site public de la boutique : présentation, **stock en ligne avec le passeport de chaque pièce** et **réservation gratuite 48 h** (sans paiement en ligne).

Site **statique** (HTML, CSS, JavaScript) + un petit script **PHP** pour la réservation. Il tourne sur l'hébergement web mutualisé de Hostinger, sans base de données.

## Contenu

| Fichier | Rôle |
|---|---|
| `index.html` | La page d'accueil (tout le site est sur une page) |
| `data/stock.json` | **Le stock affiché.** Données d'exemple pour l'instant |
| `reserver.php` | Reçoit une réservation et l'envoie par mail à la boutique |
| `data/reprise.json` | **Les estimations de reprise** (fourchettes par modèle et par gamme). Publié depuis la caisse, écran « Estimations reprise ». Données d'exemple pour l'instant |
| `estimer.php` | Reçoit une demande d'estimation précise (photo jointe) et l'envoie par mail à la boutique |
| `mentions-legales.html`, `confidentialite.html` | Pages légales (à compléter) |
| `assets/` | Styles, script, logo, polices (hébergées ici : aucun appel à Google) |
| `.htaccess` | Réglages Apache de Hostinger (sécurité, cache, HTTPS) |

## À compléter avant l'ouverture

Chercher les crochets `[` dans les fichiers :
- `index.html` : téléphone.
- `reserver.php` et `estimer.php` (en haut) : téléphone.
- `mentions-legales.html` : capital, SIRET, RCS, TVA, président, e-mail.
- `data/stock.json` : remplacé à la première publication depuis la caisse (le bandeau « Aperçu » disparaît).
- `.htaccess` : décommenter les 3 lignes HTTPS quand le certificat est actif.

## Mettre à jour le stock

Depuis la caisse, écran **Site vitrine** : « Mettre en ligne » une pièce (prix de vente, état, passeport, photo), puis **Publier sur le site**. La caisse écrit `data/stock.json` et `data/photos/`, commite et pousse ; Hostinger redéploie tout seul. Une pièce vendue en caisse disparaît à la publication suivante. Ne plus modifier `data/stock.json` à la main : la publication suivante l'écrase.

Références publiques : `RB-A0012` (pièce), `RB-M0003` (PC monté). Lien direct pour un QR code : `https://rebuildinfo.com/#RB-A0012`.

**Jamais** de prix d'achat, de nom de vendeur ou de numéro de série complet dans ce fichier : il est public.

## Lien direct vers une pièce (QR code de l'étiquette)

`https://votre-domaine.fr/#RIC-0118` ouvre directement le passeport de la pièce.

## Tester sur son ordinateur

Dans le dossier : `python -m http.server 8080`, puis ouvrir http://localhost:8080 (la réservation ne marche qu'en ligne, il faut PHP et un serveur mail).

## Estimation de reprise

Le client choisit le type de matériel, son modèle et son état : le navigateur affiche une fourchette lue dans `data/reprise.json`. Si le modèle n'y est pas, il choisit une gamme (fourchette plus large). Dans tous les cas il peut demander une estimation précise (`estimer.php`, mail à la boutique).

`data/reprise.json` se fabrique dans la caisse (écran « Estimations reprise ») à partir des **prix de rachat de référence** saisis à l'entrée du stock, jamais des valeurs d'apport ni des prix d'achat réels. Bouton « Publier sur le site » si la caisse connaît une copie Git de ce dépôt (`[site] depot` dans `caisse.ini`), sinon télécharger le fichier et le déposer dans `data/` sur GitHub.

## Prévu ensuite (V1)

Fait : export du stock depuis la caisse (écran Site vitrine).
