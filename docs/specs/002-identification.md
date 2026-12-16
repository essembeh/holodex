# Holodex — Identification des cartes

> Associer une carte scannée à sa fiche dans une base de cartes publique (nom, extension, numéro,
> rareté), à partir de son numéro saisi à la main, pour remplir ses métadonnées et permettre la
> recherche. Seconde phase, après le MVP (spec 001).
>
> Statut : **brouillon, à instruire** (source à vérifier, rien d'implémenté). Rédigé le 2026-12-15,
> simplifié le jour même (KISS : saisie du numéro plutôt qu'OCR).

## 1. Objectif

- Identifier une carte (au scan ou après coup) en tapant le numéro imprimé dessus.
- Exploiter ces données : fiche dans la vue zoom, recherche et filtre dans le classeur, plus tard
  statistiques (progression par extension).

## 2. Contrainte de confidentialité

Le MVP garantit que rien ne quitte l'appareil. L'identification interroge un service tiers : elle
rompt ce principe et doit donc être :

- **désactivée par défaut**, activée dans les préférences par un réglage explicite qui dit ce qui est
  envoyé et à qui ;
- **minimale** : seul le **texte saisi** (extension, numéro, nom) part, **jamais l'image** de la carte ;
- **sans clé ni compte** si possible (une clé d'API dans un site statique est publique de fait).

## 3. Approche : saisie du numéro

1. Dans la vue zoom ou à la validation d'un scan : « Identifier ». Un champ unique accepte ce qui est
   imprimé en bas de la carte : `025/198`, `SVI 025`, ou un nom (`Pikachu`).
2. Une fois l'extension choisie, elle reste présélectionnée pour les cartes suivantes : on scanne
   souvent une extension à la suite, il ne reste alors que le numéro à taper.
3. Recherche : (extension, numéro) identifie la carte de façon unique ; un nom seul renvoie une liste
   de candidats.
4. Les candidats s'affichent avec l'image de référence fournie par l'API, à côté du scan, pour
   comparer d'un coup d'œil ; un tap confirme.

Les anciennes cartes (avant ~2003) n'impriment pas de code d'extension, seulement un symbole : on
choisit alors l'extension dans une liste, ou on cherche par nom.

### 3.1 Approches écartées (KISS)

| Approche | Pourquoi pas maintenant |
| --- | --- |
| OCR local (Tesseract.js) du numéro et du nom | Plusieurs Mo de dépendance, fiabilité incertaine sur de petits caractères et des fonds holo ; la saisie d'un numéro prend 3 secondes. À reconsidérer si la saisie s'avère pénible à l'usage |
| Empreinte d'image comparée à un index de référence | Index lourd à construire et à distribuer |
| Vision dans le cloud | Envoie l'image : confidentialité, coût, clé. Écartée définitivement |

## 4. Source de données

| Source | Points forts | À vérifier |
| --- | --- | --- |
| **TCGdex** (`api.tcgdex.net`) | Open source, gratuit, **multilingue dont le français** (utile pour des cartes françaises), sans clé | CORS depuis un site statique, limites de débit, couverture des anciennes séries |
| **Pokémon TCG API** (`pokemontcg.io`) | Historique, très utilisée, prix du marché | Statut et conditions actuels (évolutions annoncées en 2025, à confirmer), clé requise ou non, anglais seulement |

Une seule source, choisie après un test sur 20 à 30 cartes réelles de séries variées. Pas
d'abstraction « fournisseur » pour d'autres jeux tant qu'aucun autre jeu n'est réellement collectionné
(KISS) ; le champ `provider` de `meta` suffit à ne pas fermer la porte.

## 5. Modèle de données

Le champ `meta` réservé en v1 (spec 001 §3.2) reçoit :

```js
meta: {
  provider: "tcgdex",
  providerId: "sv01-025",
  name: "Pikachu",
  setId: "sv01",
  setName: "Écarlate et Violet",
  number: "025",
  rarity: "Commune",
  lang: "fr",
  identifiedAt: "2026-12-15T10:00:00Z",
}
```

- Pas de migration de base nécessaire : `meta` existe déjà, vide.
- L'export PDF transporte `meta` dans `holodex.json` (spec 001 §8) ; l'image de référence de l'API
  n'est jamais stockée, seul l'identifiant l'est.
- Une identification est toujours confirmée par l'utilisateur : pas d'état « suggestion ».

## 6. Interface

- **Validation d'un scan** : lien facultatif « Identifier », qui n'interrompt pas l'enchaînement des
  scans.
- **Vue zoom** : fiche de la carte (nom, extension, numéro, rareté), bouton « Identifier » ou
  « Corriger ».
- **Recherche** : champ de filtre qui met en évidence les emplacements correspondants et indique
  leurs pages. Elle fonctionne hors ligne (les métadonnées sont locales).
- **Hors ligne** : « Identifier » est désactivé, avec une mention « Nécessite une connexion ».

## 7. Questions ouvertes

- Choix de la source (§4).
- Langue des métadonnées : celle de la carte ou celle de l'interface ?
- Faut-il proposer le prix du marché ? C'est une autre dépendance, à des données qui changent vite.
