// UI translations (spec 001 §11). English is the reference: a key missing in another language falls back to it.
// A value may be { one, other }, chosen by the plural rules of the language for vars.count.
const DICT = {
  en: {
    "menu.open": "Menu",
    "menu.export": "Export to PDF",
    "menu.import": "Import a PDF",
    "menu.prefs": "Preferences",
    "menu.reset": "Reset the binder",
    "menu.about": "About",
    "menu.backup": "Backup",
    "menu.app": "App",
    "menu.tutorial": "Tutorial",
    "tour.next": "Next",
    "tour.skip": "Skip",
    "tour.done": "Let's go",
    "tour.count": "{n} / {total}",
    "tour.welcome.title": "Welcome to Holodex",
    "tour.welcome.text":
      "A digital binder for your trading cards: photograph them, file them in 9-pocket pages, move them around. Everything stays in this browser, nothing is sent anywhere.",
    "tour.shoot.title": "Take or import a photo",
    "tour.shoot.text":
      "The round button opens the camera, the button on the right imports a photo you already have. Every card wholly on the photo is found: one card, a binder page, cards laid on a table. A card cut by the edge of the photo is left out. Shoot upright, out of the sleeve, in soft light, without flash.",
    "tour.import.title": "Import a photo",
    "tour.import.text":
      "Pick a photo from your files. Every card wholly on it is found: one card, a binder page, cards laid on a table. A card cut by the edge of the photo is left out. Shoot upright, out of the sleeve, in soft light, without flash.",
    "tour.binder.title": "Your binder",
    "tour.binder.text":
      "Tap a card to enlarge it, an empty pocket to fill it. Long press then drag a card to swap it, put it in the tray or the bin. Tap the page number to jump to a page. Swipe down on the page to open the tray, up to close it.",
    "tour.backup.title": "Back up as a PDF",
    "tour.backup.text":
      "In the menu: export the binder to a PDF, printable at real size, which also holds the photos. Import that PDF to restore it or to add it to another binder. Export one regularly.",
    "nav.prev": "Previous page",
    "nav.next": "Next page",
    "page.one": "Page {n} / {total}",
    "page.two": "Pages {n}–{m} / {total}",
    "page.goto": "Go to page",
    "tray.title": "Tray",
    "tray.empty": "Drop a card here to move it",
    "source.camera": "Take a photo",
    "source.file": "Import a photo",
    "tray.toggle": "Show the tray",
    "slot.title": "Pocket {slot}",
    "slot.page": "Page {page}",
    "slot.fromTray": "From the tray",
    "drop.tray": "Tray",
    "drop.trash": "Delete",
    "common.close": "Close",
    "common.cancel": "Cancel",
    "common.undo": "Undo",
    "prefs.title": "Preferences",
    "prefs.language": "Language",
    "prefs.theme": "Theme",
    "prefs.auto": "Automatic",
    "prefs.light": "Light",
    "prefs.dark": "Dark",
    "about.tagline": "Digital binder for trading cards. Everything stays in this browser.",
    "about.storage": { one: "{count} card, {size} used", other: "{count} cards, {size} used" },
    "about.count": { one: "{count} card", other: "{count} cards" },
    "about.install":
      "On iPhone and iPad, Safari may erase the data of a website not visited for 7 days: add Holodex to the home screen, and export a PDF regularly to keep a backup.",
    "about.license": "Free software under the GPL-3.0-or-later licence.",
    "toast.deleted": "Card deleted",
    "toast.undoStale": "The binder changed since: cannot undo",
    "toast.filed": { one: "Card filed on page {page}", other: "{count} cards filed, up to page {page}" },
    "toast.next": "Next photo",
    "toast.saveFailed": "Cannot save (storage full or unavailable)",
    "toast.storageError": "Cannot open the browser storage: the binder cannot be saved",
    "toast.unsupported": "This image format is not supported: use a JPEG",
    "toast.scanFailed": "The scan failed ({detail})",
    "toast.empty": "The binder is empty: nothing to export",
    "toast.exported": "PDF exported",
    "toast.shareFailed": "Could not share the PDF: {detail}",
    "toast.imported": { one: "{count} card imported", other: "{count} cards imported" },
    "toast.reset": "Binder reset",
    "scan.loading": "Preparing the detection…",
    "scan.processing": "Processing…",
    "scan.cardTitle": "Frame the card",
    "scan.adjustHint": "Drag the corners onto the edges if needed.",
    "scan.validate": "Confirm",
    "scan.reset": "Reset",
    "scan.selectTitle": "Choose the cards",
    "scan.selectHint": "Tap a card to leave it out.",
    "scan.all": "All",
    "scan.none": "None",
    "scan.fileCount": { one: "File {count} card", other: "File {count} cards" },
    "pdf.exporting": "Creating the PDF… {done}/{total}",
    "pdf.reading": "Reading the PDF…",
    "pdf.readyTitle": "PDF ready",
    "pdf.readyMessage": "{name}: save it to Files, or send it to keep a backup.",
    "pdf.save": "Save the PDF",
    "pdf.page": "Page {n}",
    "pdf.tray": "Tray {n}",
    "import.notHolodex": "This PDF was not exported by Holodex",
    "import.newer": "Exported by a newer version of Holodex: update the page",
    "import.corrupt": "This PDF is damaged: nothing was imported",
    "import.title": "Import {count} cards",
    "import.message": "Start a new binder with them, or add them after the last page of the current one?",
    "import.new": "New binder",
    "import.append": "Add to this binder",
    "destroy.exportFirst": "Export PDF",
    "replace.title": "Replace the binder?",
    "replace.message": {
      one: "The current card will be deleted.",
      other: "The {count} current cards will be deleted.",
    },
    "replace.confirm": "Replace",
    "reset.title": "Reset the binder?",
    "reset.message": {
      one: "The card, the pages and the tray will be deleted for good.",
      other: "The {count} cards, the pages and the tray will be deleted for good.",
    },
    "reset.confirm": "Delete everything",
  },
  fr: {
    "menu.open": "Menu",
    "menu.export": "Exporter en PDF",
    "menu.import": "Importer un PDF",
    "menu.prefs": "Préférences",
    "menu.reset": "Réinitialiser le classeur",
    "menu.about": "À propos",
    "menu.backup": "Sauvegarde",
    "menu.app": "Application",
    "menu.tutorial": "Tutoriel",
    "tour.next": "Suivant",
    "tour.skip": "Passer",
    "tour.done": "C'est parti",
    "tour.count": "{n} / {total}",
    "tour.welcome.title": "Bienvenue dans Holodex",
    "tour.welcome.text":
      "Un classeur numérique pour vos cartes : photographiez-les, rangez-les dans des pages de 9, déplacez-les. Tout reste dans ce navigateur, rien n'est envoyé nulle part.",
    "tour.shoot.title": "Prendre ou importer une photo",
    "tour.shoot.text":
      "Le bouton rond ouvre l'appareil photo, le bouton de droite importe une photo existante. Toutes les cartes entièrement sur la photo sont trouvées : une carte, une page de classeur, des cartes posées sur une table. Une carte coupée par le bord de la photo est ignorée. Photographiez debout, hors pochette, en lumière douce, sans flash.",
    "tour.import.title": "Importer une photo",
    "tour.import.text":
      "Choisissez une photo dans vos fichiers. Toutes les cartes entièrement dessus sont trouvées : une carte, une page de classeur, des cartes posées sur une table. Une carte coupée par le bord de la photo est ignorée. Photographiez debout, hors pochette, en lumière douce, sans flash.",
    "tour.binder.title": "Votre classeur",
    "tour.binder.text":
      "Touchez une carte pour l'agrandir, un emplacement vide pour le remplir. Appui long puis glisser pour échanger une carte, la mettre au fourre-tout ou à la corbeille. Touchez le numéro de page pour sauter à une page. Balayez la page vers le bas pour ouvrir le fourre-tout, vers le haut pour le fermer.",
    "tour.backup.title": "Sauvegarder en PDF",
    "tour.backup.text":
      "Dans le menu : exportez le classeur en PDF, imprimable à taille réelle, qui contient aussi les photos. Importez ce PDF pour le restaurer ou l'ajouter à un autre classeur. Exportez-en un régulièrement.",
    "nav.prev": "Page précédente",
    "nav.next": "Page suivante",
    "page.one": "Page {n} / {total}",
    "page.two": "Pages {n}–{m} / {total}",
    "page.goto": "Aller à la page",
    "tray.title": "Fourre-tout",
    "tray.empty": "Déposez ici une carte à déplacer",
    "source.camera": "Prendre une photo",
    "source.file": "Importer une photo",
    "tray.toggle": "Afficher le fourre-tout",
    "slot.title": "Emplacement {slot}",
    "slot.page": "Page {page}",
    "slot.fromTray": "Depuis le fourre-tout",
    "drop.tray": "Fourre-tout",
    "drop.trash": "Supprimer",
    "common.close": "Fermer",
    "common.cancel": "Annuler",
    "common.undo": "Annuler",
    "prefs.title": "Préférences",
    "prefs.language": "Langue",
    "prefs.theme": "Thème",
    "prefs.auto": "Automatique",
    "prefs.light": "Clair",
    "prefs.dark": "Sombre",
    "about.tagline": "Classeur numérique pour cartes à collectionner. Tout reste dans ce navigateur.",
    "about.storage": { one: "{count} carte, {size} utilisés", other: "{count} cartes, {size} utilisés" },
    "about.count": { one: "{count} carte", other: "{count} cartes" },
    "about.install":
      "Sur iPhone et iPad, Safari peut effacer les données d'un site non visité depuis 7 jours : ajoutez Holodex à l'écran d'accueil, et exportez régulièrement un PDF pour garder une sauvegarde.",
    "about.license": "Logiciel libre sous licence GPL-3.0-or-later.",
    "toast.deleted": "Carte supprimée",
    "toast.undoStale": "Le classeur a changé depuis : annulation impossible",
    "toast.filed": { one: "Carte rangée page {page}", other: "{count} cartes rangées, jusqu'à la page {page}" },
    "toast.next": "Photo suivante",
    "toast.saveFailed": "Enregistrement impossible (stockage plein ou indisponible)",
    "toast.storageError": "Stockage du navigateur inaccessible : le classeur ne peut pas être enregistré",
    "toast.unsupported": "Format d'image non pris en charge : utilisez du JPEG",
    "toast.scanFailed": "Le scan a échoué ({detail})",
    "toast.empty": "Le classeur est vide : rien à exporter",
    "toast.exported": "PDF exporté",
    "toast.shareFailed": "Partage du PDF impossible : {detail}",
    "toast.imported": { one: "{count} carte importée", other: "{count} cartes importées" },
    "toast.reset": "Classeur réinitialisé",
    "scan.loading": "Préparation de la détection…",
    "scan.processing": "Traitement…",
    "scan.cardTitle": "Cadrez la carte",
    "scan.adjustHint": "Faites glisser les coins sur les bords si besoin.",
    "scan.validate": "Valider",
    "scan.reset": "Réinitialiser",
    "scan.selectTitle": "Choisissez les cartes",
    "scan.selectHint": "Touchez une carte pour l'écarter.",
    "scan.all": "Toutes",
    "scan.none": "Aucune",
    "scan.fileCount": { one: "Ranger {count} carte", other: "Ranger {count} cartes" },
    "pdf.exporting": "Création du PDF… {done}/{total}",
    "pdf.reading": "Lecture du PDF…",
    "pdf.readyTitle": "PDF prêt",
    "pdf.readyMessage": "{name} : enregistrez-le dans Fichiers, ou envoyez-le, pour garder une sauvegarde.",
    "pdf.save": "Enregistrer le PDF",
    "pdf.page": "Page {n}",
    "pdf.tray": "Fourre-tout {n}",
    "import.notHolodex": "Ce PDF n'a pas été exporté par Holodex",
    "import.newer": "Exporté par une version plus récente de Holodex : mettez la page à jour",
    "import.corrupt": "Ce PDF est endommagé : rien n'a été importé",
    "import.title": "Importer {count} cartes",
    "import.message":
      "Démarrer un nouveau classeur avec elles, ou les ajouter après la dernière page du classeur actuel ?",
    "import.new": "Nouveau classeur",
    "import.append": "Ajouter à ce classeur",
    "destroy.exportFirst": "Export PDF",
    "replace.title": "Remplacer le classeur ?",
    "replace.message": {
      one: "La carte actuelle sera supprimée.",
      other: "Les {count} cartes actuelles seront supprimées.",
    },
    "replace.confirm": "Remplacer",
    "reset.title": "Réinitialiser le classeur ?",
    "reset.message": {
      one: "La carte, les pages et le fourre-tout seront définitivement supprimés.",
      other: "Les {count} cartes, les pages et le fourre-tout seront définitivement supprimés.",
    },
    "reset.confirm": "Tout supprimer",
  },
};

let lang = "en";

export const resolveLanguage = (pref) =>
  pref === "fr" || pref === "en" ? pref : navigator.language?.toLowerCase().startsWith("fr") ? "fr" : "en";

export function setLanguage(pref) {
  lang = resolveLanguage(pref);
  document.documentElement.lang = lang;
}

export const language = () => lang;

export function t(key, vars = {}) {
  let value = DICT[lang][key] ?? DICT.en[key] ?? key;
  if (typeof value === "object") value = value[new Intl.PluralRules(lang).select(vars.count ?? 0)] ?? value.other;
  return value.replace(/\{(\w+)\}/g, (match, name) => (name in vars ? String(vars[name]) : match));
}

// Static markup: data-i18n (text) and data-i18n-label (aria-label and title)
export function applyI18n(root = document) {
  root.querySelectorAll("[data-i18n]").forEach((node) => (node.textContent = t(node.dataset.i18n)));
  root.querySelectorAll("[data-i18n-label]").forEach((node) => {
    node.setAttribute("aria-label", t(node.dataset.i18nLabel));
    node.title = t(node.dataset.i18nLabel);
  });
}
