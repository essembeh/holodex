# Holodex — Téléphone comme scanner

> Sur desktop, un QR code ouvre sur le téléphone une vue « télécommande » qui ne fait que prendre des
> photos et les envoyer, en direct, à l'onglet desktop. Le desktop fait la détection, l'ajustement et
> la validation (spec 001 §7) à la souris, sur grand écran. Sans backend : WebRTC en pair à pair,
> signalisation par des relais publics.
>
> Statut : **brouillon, à valider**. À implémenter après l'étape 4 du MVP (spec 001 §14). Rédigé le
> 2026-12-15.

## 1. Décisions

| Sujet | Décision |
| --- | --- |
| Transport | **WebRTC** (canal de données), direct entre les deux navigateurs, chiffré (DTLS) |
| Signalisation | **Trystero**, via des relais publics (Nostr par défaut), chiffrée par un secret partagé |
| Appairage | QR code affiché par le desktop : URL avec identifiant de salle et secret **dans le fragment** |
| Partage du travail | Téléphone : prise de vue et envoi seulement. Desktop : tout le pipeline de scan |
| Activation | Fonction **volontaire**, avec une explication et un consentement au premier usage |
| Relais TURN | **Aucun** : pas de serveur à nous ; échec possible sur réseau restrictif, message clair |

## 2. Pourquoi cette architecture

- Un site statique ne peut pas relayer de données : il faut que les deux navigateurs se parlent en
  direct. WebRTC le permet, mais l'établissement de la connexion (échange des descriptions de session
  et des candidats réseau, la « signalisation ») a besoin d'un intermédiaire.
- **Trystero** (MIT) fait cette signalisation sans serveur à soi, sur des réseaux publics existants
  (relais Nostr, trackers BitTorrent, brokers MQTT). Une fois la connexion établie, les données ne
  passent plus par eux.
- **Écarté : la signalisation manuelle**, où chaque appareil affiche un QR que l'autre scanne. Elle
  n'a besoin d'aucun tiers, mais exige une webcam sur le desktop et deux scans croisés : trop pénible.
- **Écarté : un serveur de signalisation dans l'image Docker**. GitHub Pages ne pourrait pas
  l'héberger, et le projet n'aurait plus un seul mode de déploiement.

## 3. Confidentialité

| Donnée | Où elle passe |
| --- | --- |
| Photos | **Uniquement** le canal WebRTC direct entre les deux appareils, chiffré |
| Identifiant de salle, descriptions de session, adresses IP (candidats ICE) | Relais de signalisation publics, **chiffrés avec le secret** du QR |
| Adresse IP publique | Serveurs STUN publics (pour découvrir son adresse vue d'Internet) |
| Secret, identifiant de salle | Fragment de l'URL (`#…`) : jamais envoyé à GitHub Pages ni au serveur nginx |

- Les relais voient qu'une connexion s'établit et peuvent voir les adresses IP de ceux qui s'y
  connectent ; ils ne voient ni les photos ni le contenu de la signalisation.
- C'est une entorse au principe « aucune requête tierce » de Holodex : au premier clic sur
  « Connecter un téléphone », un dialogue explique ce qui est échangé et avec qui, et demande
  d'activer la fonction. Le choix est mémorisé dans les préférences, où il se désactive.
- Relais et serveurs STUN sont configurables dans `config.js` (variables `HOLODEX_*` dans l'image
  Docker) : un auto-hébergeur peut pointer vers ses propres relais Nostr et serveurs STUN.

## 4. Appairage

1. Desktop, barre de commandes : **Connecter un téléphone** (affiché sur desktop seulement).
2. Le desktop tire un identifiant de salle et un secret (128 bits chacun,
   `crypto.getRandomValues`, base64url), rejoint la salle et affiche :
   - le QR code de `https://<instance>/#/remote?room=<id>&key=<secret>`, généré localement (paquet
     `qrcode`, MIT : pas d'API de génération en ligne) ;
   - l'URL en clair, avec un bouton copier, pour un téléphone qui ne lit pas les QR.
3. Le téléphone scanne le QR avec son appareil photo natif : la page s'ouvre dans le navigateur,
   détecte `#/remote` et affiche la vue télécommande, sans charger le classeur.
4. Connexion établie : le desktop affiche « Téléphone connecté », le téléphone « Connecté à Holodex ».
5. La session vit tant que l'onglet desktop reste ouvert sur cette session. Fermer le dialogue de
   connexion ou cliquer « Déconnecter » quitte la salle : l'URL du QR ne sert plus à rien.
6. Plusieurs téléphones peuvent rejoindre la même session ; chacun apparaît dans la liste des
   appareils connectés, avec un bouton pour le déconnecter.

Le secret sert de mot de passe Trystero : sans lui, un tiers qui devinerait l'identifiant de salle ne
pourrait pas déchiffrer la signalisation ni se connecter.

## 5. Vue télécommande (téléphone)

```
┌────────────────────────────┐
│ Holodex · Connecté ●       │
├────────────────────────────┤
│                            │
│   [ 📷 Photo d'une carte ] │
│   [ ▦  Photo d'une page  ] │
│                            │
│   Envoyées : 12            │
│   ▸ carte  ✓ reçue         │
│   ▸ page   ⏳ 64 %          │
│   ▸ carte  ✓ ajoutée       │
├────────────────────────────┤
│ Déconnecter                │
└────────────────────────────┘
```

- Deux boutons : `<input type="file" accept="image/*" capture="environment">`, comme spec 001 §5. Le
  mode (carte ou page) est donc fixé **à chaque prise**.
- Avant envoi, la photo est réduite à 3000 px de grand côté et réencodée en JPEG 0,9 (comme spec 001
  §7.1) : 1 à 3 Mo au lieu de 5 à 15.
- Liste des envois avec leur état : en cours (pourcentage), reçue, ajoutée (validée sur le desktop),
  écartée.
- La vue ne charge ni OpenCV ni IndexedDB, et ne stocke rien : rien à installer, rien à nettoyer.
- Écran maintenu allumé pendant la session (Screen Wake Lock API, quand elle existe).
- Perte de connexion : bandeau « Déconnecté », reconnexion automatique tant que la session desktop
  existe ; les envois interrompus sont relancés.

## 6. Réception (desktop)

- Les photos reçues entrent dans une **file de réception**, visible comme un badge sur la barre de
  commandes (« 3 photos reçues »).
- Ouvrir la file lance le pipeline existant (spec 001 §7) photo après photo, dans l'ordre d'arrivée :
  détection, ajustement des coins ou de la grille, retouches, validation, puis fourre-tout.
- On peut continuer à photographier pendant la validation : la file grossit sans interrompre l'écran
  en cours.
- Chaque validation ou rejet est notifié au téléphone (état « ajoutée » ou « écartée »).
- La file est en mémoire seulement : recharger l'onglet desktop la perd (le téléphone voit la
  déconnexion). Elle n'est pas écrite en IndexedDB, pour ne pas y laisser de photos brutes orphelines.

## 7. Protocole

Actions Trystero (`makeAction`), messages JSON sauf les octets de l'image :

| Message | Sens | Contenu |
| --- | --- | --- |
| `hello` | les deux | `{ proto: 1, role: "desktop" \| "remote", app: "0.x.y" }` |
| `photo` | téléphone → desktop | octets JPEG, métadonnées `{ id, mode: "card" \| "page", size }` |
| `status` | desktop → téléphone | `{ id, state: "received" \| "added" \| "rejected" }` |
| `bye` | les deux | fin de session explicite |

- `proto` différent entre les deux côtés : message « Mettez à jour la page » et refus de la session
  (le téléphone peut avoir une version en cache plus ancienne).
- Côté desktop, toute photo reçue est validée : taille ≤ 20 Mo, décodable par `createImageBitmap`
  (sinon `rejected`). Un pair connecté est authentifié par le secret, mais ce qu'il envoie reste une
  donnée non fiable.
- Trystero découpe les gros envois en fragments et donne la progression (affichée sur le téléphone).

## 8. Technique

- Dépendances : `trystero` (stratégie Nostr), `qrcode`.
- Configuration (`public/config.js`) : liste des relais (défaut : la liste de Trystero) et serveurs
  STUN (`iceServers`), surchargeables par l'image Docker.
- Contexte sécurisé obligatoire (WebRTC, `crypto.subtle` pour le chiffrement de la signalisation) :
  HTTPS en production. En dev, le téléphone ne peut pas joindre `localhost` : il faut servir le dev en
  HTTPS sur l'IP du LAN, avec un certificat local (`@vitejs/plugin-basic-ssl` ou un certificat mkcert).
- Routage : le fragment `#/remote` sélectionne la vue au démarrage de `main.js`, avant tout chargement
  du classeur.
- Module `src/js/remote.js` (session, protocole) et vue télécommande séparée (`remote-view.js`), pour
  que le téléphone ne charge que le nécessaire (import dynamique).

## 9. Cas d'échec

| Situation | Comportement |
| --- | --- |
| Relais injoignables | Desktop : « Impossible de joindre les relais de connexion » au bout de ~15 s, bouton réessayer |
| Connexion directe impossible (NAT symétrique, réseau d'entreprise, 4G) | « Connexion directe impossible : mettez les deux appareils sur le même Wi-Fi » |
| Onglet desktop fermé | Téléphone : « La session est terminée », invite à scanner un nouveau QR |
| URL d'une session terminée | Même message, après le délai d'attente |
| Téléphone en veille pendant un envoi | Reprise de l'envoi au réveil si la session existe toujours |

## 10. Tests

- Le protocole (§7) est isolé derrière une interface de transport : testé dans Playwright avec deux
  pages et un transport local (`BroadcastChannel`), sans réseau.
- La connexion réelle par les relais publics n'est **pas** testée en CI (dépendance externe,
  instable) : test manuel desktop + téléphone à chaque changement du module.

## 11. Hors périmètre

- Relais TURN (il faudrait un serveur).
- Détection et ajustement sur le téléphone, puis envoi de la carte finale : piste si le desktop
  s'avère inutile pour l'ajustement.
- Viseur en direct sur le téléphone (`getUserMedia`) avec détection du contour en temps réel.
- Téléphone qui consulte ou modifie le classeur du desktop.

## 12. Questions ouvertes

- Fiabilité réelle des relais Nostr publics par défaut, et liste à figer dans `config.js`.
- Taille maximale d'un envoi confortable sur le canal de données (débit en Wi-Fi domestique).
- Valider automatiquement les photos dont la détection est jugée sûre, pour accélérer les gros lots ?
