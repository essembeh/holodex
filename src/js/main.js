// App controller: binder view, tray, gestures, menu, scan, PDF (spec 001).
import "../css/app.css";
import { SLOTS, append, cardCount, drop, fill, pageCount, repair, slotCard } from "./binder.js";
import { setupDrag } from "./dnd.js";
import { applyI18n, language, setLanguage, t } from "./i18n.js";
import { applyTheme, loadPrefs, savePrefs } from "./prefs.js";
import { scan } from "./scanner.js";
import * as storage from "./storage.js";
import { tour } from "./tour.js";
import { busy, cancelButton, choose, hideToast, toast } from "./ui.js";

const VERSION = __APP_VERSION__;
const $ = (id) => document.getElementById(id);
const desktop = matchMedia("(min-width: 900px) and (orientation: landscape)");
const perView = () => (desktop.matches ? 2 : 1);

let binder = { pages: [], tray: [] };
let revision = 0; // bumped on each change: an undo only applies to the state it was offered for
let first = Number(sessionStorage.getItem("holodex:page")) || 0; // first page shown (spec 001 §4.3)
const prefs = loadPrefs();

// --- Card images ------------------------------------------------------------------------------

const urls = new Map(); // id → Promise<object URL>

function cardUrl(id) {
  if (!urls.has(id)) {
    const url = storage.getCard(id).then((card) => (card ? URL.createObjectURL(card.image) : ""));
    urls.set(id, url);
    // Not stored yet (or gone): ask again next time
    url.then((value) => value || urls.get(id) !== url || urls.delete(id));
  }
  return urls.get(id);
}

// Cards about to be saved: their images are in hand, the views must not wait for the write
function primeUrls(cards) {
  for (const card of cards) if (!urls.has(card.id)) urls.set(card.id, Promise.resolve(URL.createObjectURL(card.image)));
}

function forgetUrls(ids) {
  for (const id of ids) {
    urls.get(id)?.then((url) => url && URL.revokeObjectURL(url));
    urls.delete(id);
  }
}

function cardElement(id) {
  const node = document.createElement("div");
  node.className = "card";
  node.dataset.card = id;
  const img = new Image();
  img.alt = "";
  img.draggable = false;
  cardUrl(id).then((url) => url && (img.src = url));
  node.append(img);
  return node;
}

// --- State changes ----------------------------------------------------------------------------

async function save(next, { put = [], remove = [], clear = false } = {}) {
  primeUrls(put);
  binder = next;
  revision++;
  render();
  try {
    await storage.commit({ binder: next, put, remove, clear });
  } catch (error) {
    console.error(error);
    toast(t("toast.saveFailed"));
    await load();
  }
}

async function load() {
  const [stored, ids] = await Promise.all([storage.loadBinder(), storage.cardIds()]);
  binder = repair(stored, ids);
  if (JSON.stringify(binder) !== JSON.stringify(stored)) await storage.commit({ binder });
  render();
}

let target = null; // the empty slot tapped before a capture (spec 001 §6.4)
let lastFiled = null; // { page } of the last card filed, for the toast

// New cards go to the next empty slots from the page shown (spec 001 §7.6), then the view goes there
async function fileCards(blobs, source) {
  if (!blobs.length) return;
  const now = new Date().toISOString();
  const cards = blobs.map((image) => ({ id: storage.newId(), image, createdAt: now, source, meta: {} }));
  const { binder: next, placed } = fill(
    binder,
    cards.map((card) => card.id),
    first,
    target,
  );
  target = null;
  lastFiled = placed.at(-1);
  first = lastFiled.page;
  await save(next, { put: cards });
  for (const { page, slot } of placed)
    document.querySelector(`.slot[data-page="${page}"][data-slot="${slot}"]`)?.classList.add("just-filed");
  storage.persist();
}

// --- Rendering --------------------------------------------------------------------------------

function render() {
  const n = perView();
  const total = pageCount(binder, n);
  first = Math.max(0, Math.min(first - (first % n), total - n));
  sessionStorage.setItem("holodex:page", first);
  $("spread").replaceChildren(...Array.from({ length: n }, (_, k) => renderPage(first + k)));
  $("page-label").textContent =
    n === 1 ? t("page.one", { n: first + 1, total }) : t("page.two", { n: first + 1, m: first + 2, total });
  $("prev-page").disabled = first === 0;
  $("next-page").disabled = first + n >= total;
  $("page-label").disabled = total <= n;
  $("page-label").title = t("page.goto");
  renderGoto(n, total);
  renderTray();
  layout();
}

function renderPage(page) {
  const node = document.createElement("div");
  node.className = "page";
  for (let slot = 0; slot < SLOTS; slot++) {
    const cell = document.createElement("div");
    cell.className = "slot";
    Object.assign(cell.dataset, { drop: "slot", page, slot });
    const id = slotCard(binder, page, slot);
    if (id) cell.append(cardElement(id));
    node.append(cell);
  }
  const number = document.createElement("span");
  number.className = "page-number";
  number.textContent = page + 1;
  node.append(number);
  return node;
}

function renderTray() {
  $("tray-list").replaceChildren(
    ...binder.tray.map((id, index) => {
      const item = document.createElement("div");
      item.className = "tray-item";
      item.dataset.index = index;
      item.append(cardElement(id));
      return item;
    }),
  );
  $("tray-count").textContent = binder.tray.length ? `(${binder.tray.length})` : "";
  $("tray-badge").textContent = binder.tray.length || "";
  $("tray-empty").hidden = binder.tray.length > 0;
}

// Card size from the room left: whole pages always fit the area (spec 001 §4.1)
function layout() {
  const area = $("binder-area").getBoundingClientRect();
  const n = perView();
  const style = getComputedStyle(document.documentElement);
  const nav = parseFloat(style.getPropertyValue("--nav-w"));
  const pad = parseFloat(style.getPropertyValue("--page-pad"));
  const gap = parseFloat(style.getPropertyValue("--slot-gap"));
  const spine = parseFloat(style.getPropertyValue("--spine"));
  const frame = 2 * parseFloat(style.getPropertyValue("--spread-pad"));
  const byWidth = (area.width - 2 * nav - frame - (n - 1) * spine - n * (2 * pad + 2 * gap)) / (3 * n);
  const byHeight = ((area.height - frame - 2 * pad - 2 * gap - 14) / 3) * (63 / 88);
  $("spread").style.setProperty("--card-w", `${Math.max(20, Math.floor(Math.min(byWidth, byHeight)))}px`);
  // The page turn strips cover all the room left and right of the binder (spec 001 §4.3)
  const side = (area.width - $("spread").getBoundingClientRect().width) / 2;
  $("binder-area").style.setProperty("--side", `${Math.max(nav, side)}px`);
}

const reducedMotion = matchMedia("(prefers-reduced-motion: reduce)");
let turning = null; // the slide-out in progress: a new turn finishes it at once

async function turn(delta) {
  const n = perView();
  const next = first + delta * n;
  if (next < 0 || next >= pageCount(binder, n)) return;
  turning?.finish();
  first = next;
  const spread = $("spread");
  if (reducedMotion.matches) return render();
  // Slide the shown pages out, render the next ones, slide them in from the other side
  const shift = `${-delta * 40}%`;
  const out = (turning = spread.animate(
    [
      { transform: "none", opacity: 1 },
      { transform: `translateX(${shift})`, opacity: 0 },
    ],
    { duration: 140, easing: "ease-in" },
  ));
  await out.finished.catch(() => {});
  if (turning === out) turning = null;
  render();
  spread.animate(
    [
      { transform: `translateX(${delta * 40}%)`, opacity: 0 },
      { transform: "none", opacity: 1 },
    ],
    { duration: 180, easing: "ease-out" },
  );
}

$("prev-page").addEventListener("click", () => turn(-1));
$("next-page").addEventListener("click", () => turn(1));

// Go to page N: a slider under the page number, the binder follows it live (spec 001 §4.3)
function renderGoto(n, total) {
  const range = $("goto-range");
  Object.assign(range, { max: total, step: n, value: first + 1 });
  $("goto-total").textContent = total;
  $("goto-prev").disabled = first === 0;
  $("goto-next").disabled = first + n >= total;
}

$("page-label").addEventListener("click", () => ($("goto").open ? $("goto").close() : $("goto").show()));
$("goto-range").addEventListener("input", (event) => {
  first = Number(event.target.value) - 1;
  render();
});
$("goto-prev").addEventListener("click", () => turn(-1));
$("goto-next").addEventListener("click", () => turn(1));
// Non-modal dialog: close it by hand on a tap outside or Escape
document.addEventListener("pointerdown", (event) => {
  if ($("goto").open && !event.target.closest("#goto, #page-label")) $("goto").close();
});
document.addEventListener("keydown", (event) => {
  if (event.key === "Escape" && $("goto").open) $("goto").close();
});

// --- Gestures ---------------------------------------------------------------------------------

function locate(cardNode) {
  const slot = cardNode.closest(".slot");
  if (slot) return { kind: "slot", page: Number(slot.dataset.page), slot: Number(slot.dataset.slot) };
  const item = cardNode.closest(".tray-item");
  if (item) return { kind: "tray", index: Number(item.dataset.index) };
  return null;
}

const gestures = setupDrag({
  onTap: (node) => {
    const from = locate(node);
    if (!from) return;
    // From the binder, the whole collection in binder order; from the tray, the tray (spec 001 §6.5)
    const ids = from.kind === "slot" ? binder.pages.flat().filter(Boolean) : binder.tray;
    openZoom(ids, ids.indexOf(node.dataset.card), from.kind);
  },
  onStart: () => {
    hideToast();
    document.body.classList.add("dragging");
  },
  onOver: () => {},
  onDrop: async (node, target) => {
    const from = locate(node);
    if (!from || !target) return;
    const kind = target.dataset.drop;
    const to =
      kind === "slot"
        ? { kind, page: Number(target.dataset.page), slot: Number(target.dataset.slot) }
        : kind === "tray"
          ? { kind, index: binder.tray.length }
          : { kind: "trash" };
    const before = binder;
    const { binder: next, removed } = drop(binder, from, to);
    if (next === binder) return;
    if (!removed) return save(next);
    // Kept in memory for the undo (spec 001 §6.3)
    const record = await storage.getCard(removed);
    await save(next, { remove: [removed] });
    const offered = revision;
    toast(t("toast.deleted"), {
      action: t("common.undo"),
      duration: 6000,
      onAction: () => (revision === offered ? save(before, { put: [record] }) : toast(t("toast.undoStale"))),
    });
  },
  onEnd: () => {
    endGesture();
    document.body.classList.remove("dragging");
  },
});

// Swipe to turn the page (touch); a drag in progress is not a swipe
let swipe = null;
// A drag or a swipe ends with a click, dispatched right after: it must not open the empty slot choice
let gestureClick = false;
function endGesture() {
  gestureClick = true;
  setTimeout(() => (gestureClick = false));
}
$("binder-area").addEventListener("pointerdown", (event) => {
  if (event.pointerType !== "mouse") swipe = { x: event.clientX, y: event.clientY };
});
$("binder-area").addEventListener("pointerup", (event) => {
  if (!swipe || gestures.isDragging()) return (swipe = null);
  const dx = event.clientX - swipe.x;
  const dy = event.clientY - swipe.y;
  swipe = null;
  if (Math.abs(dx) > 60 && Math.abs(dx) > 1.5 * Math.abs(dy)) {
    endGesture();
    turn(dx < 0 ? 1 : -1);
  } else if (Math.abs(dy) > 60 && Math.abs(dy) > 1.5 * Math.abs(dx)) {
    // Down pulls the tray out from under the top bar, up pushes it back (spec 001 §5)
    endGesture();
    setTray(dy > 0);
  }
});

// Tap on an empty slot: capture into it, or take a card from the tray (spec 001 §6.4)
$("spread").addEventListener("click", (event) => {
  const cell = event.target.closest(".slot");
  if (!cell || cell.querySelector("[data-card]") || gestureClick) return;
  const page = Number(cell.dataset.page);
  const slot = Number(cell.dataset.slot);
  const dialog = $("slot-menu");
  $("slot-menu-title").textContent = t("slot.title", { slot: slot + 1 });
  $("slot-menu-page").textContent = t("slot.page", { page: page + 1 });
  // Where the pocket is on the page, as a 3 × 3 thumbnail
  $("slot-map").replaceChildren(
    ...Array.from({ length: 9 }, (_, i) => {
      const cell = document.createElement("span");
      if (i === slot) cell.className = "here";
      return cell;
    }),
  );
  dialog.dataset.page = page;
  dialog.dataset.slot = slot;
  // The remembered mode stands out, as on the main capture button
  for (const button of dialog.querySelectorAll("[data-source]")) {
    button.hidden = button.dataset.source === "camera" && !hasCamera;
    button.classList.toggle("primary", button.dataset.source === (hasCamera ? "camera" : "file"));
  }
  $("slot-from-tray").hidden = !binder.tray.length;
  $("slot-tray").replaceChildren(
    ...binder.tray.map((id, index) => {
      const button = document.createElement("button");
      button.className = "slot-tray-card";
      button.dataset.index = index;
      const img = new Image();
      img.alt = "";
      cardUrl(id).then((url) => url && (img.src = url));
      button.append(img);
      return button;
    }),
  );
  dialog.showModal();
});

$("slot-menu").addEventListener("click", (event) => {
  const dialog = $("slot-menu");
  const at = { kind: "slot", page: Number(dialog.dataset.page), slot: Number(dialog.dataset.slot) };
  const pick = event.target.closest(".slot-tray-card");
  const source = event.target.closest("[data-source]")?.dataset.source;
  if (pick) {
    dialog.close();
    save(drop(binder, { kind: "tray", index: Number(pick.dataset.index) }, at).binder);
  } else if (source) {
    dialog.close();
    startCapture(source, { page: at.page, slot: at.slot });
  }
});

// --- Zoom -------------------------------------------------------------------------------------

const zoom = { ids: [], index: 0, from: "slot" };

function openZoom(ids, index, from) {
  Object.assign(zoom, { ids: [...ids], index, from });
  showZoom();
  $("zoom").hidden = false;
}

function showZoom() {
  const id = zoom.ids[zoom.index];
  cardUrl(id).then((url) => zoom.ids[zoom.index] === id && ($("zoom-image").src = url));
  $("zoom-prev").hidden = zoom.index === 0;
  $("zoom-next").hidden = zoom.index >= zoom.ids.length - 1;
  const count = `${zoom.index + 1} / ${zoom.ids.length}`;
  if (zoom.from === "tray") return ($("zoom-count").textContent = `${t("tray.title")} · ${count}`);
  // The binder follows behind: closed, the zoom leaves it on the page of the last card seen
  const page = binder.pages.findIndex((cards) => cards.includes(id));
  $("zoom-count").textContent = `${t("slot.page", { page: page + 1 })} · ${count}`;
  const n = perView();
  if (page >= 0 && (page < first || page >= first + n)) {
    first = page - (page % n);
    render();
  }
}

function stepZoom(delta) {
  const index = zoom.index + delta;
  if (index < 0 || index >= zoom.ids.length) return;
  zoom.index = index;
  showZoom();
}

const closeZoom = () => ($("zoom").hidden = true);
$("zoom-close").addEventListener("click", closeZoom);
$("zoom-image").addEventListener("click", closeZoom);
$("zoom").addEventListener("click", (event) => event.target === $("zoom") && closeZoom());
$("zoom-prev").addEventListener("click", () => stepZoom(-1));
$("zoom-next").addEventListener("click", () => stepZoom(1));
let zoomSwipe = null;
$("zoom").addEventListener("pointerdown", (event) => (zoomSwipe = event.clientX));
$("zoom").addEventListener("pointerup", (event) => {
  if (zoomSwipe !== null && Math.abs(event.clientX - zoomSwipe) > 60) stepZoom(event.clientX < zoomSwipe ? 1 : -1);
  zoomSwipe = null;
});

document.addEventListener("keydown", (event) => {
  if (document.querySelector("dialog[open]") || !$("scanner").hidden) return;
  if (!$("zoom").hidden) {
    if (event.key === "Escape") closeZoom();
    if (event.key === "ArrowLeft") stepZoom(-1);
    if (event.key === "ArrowRight") stepZoom(1);
    return;
  }
  if (event.key === "ArrowLeft") turn(-1);
  if (event.key === "ArrowRight") turn(1);
});

// --- Captures ---------------------------------------------------------------------------------

async function capture(file) {
  try {
    const count = await scan(file, { onCards: (blobs) => fileCards(blobs, "photo") });
    if (!count) return;
    // A tap in the toast is a user gesture: the camera opens
    toast(t("toast.filed", { count, page: lastFiled.page + 1 }), {
      action: t("toast.next"),
      duration: 8000,
      onAction: () => startCapture(hasCamera ? "camera" : "file"),
    });
  } catch (error) {
    console.error(error);
    // The detail helps on a phone, where there is no console to read
    const detail = error?.message ?? String(error);
    toast(error?.code === "unsupported" ? t("toast.unsupported") : t("toast.scanFailed", { detail }), {
      duration: 8000,
    });
  } finally {
    target = null;
  }
}

// The camera first when there is one; without, the photo file only (spec 001 §5)
let hasCamera = matchMedia("(pointer: coarse)").matches;

// From the command bar target is null: the cards go from the page shown, not into a slot tapped earlier.
// Synchronous in the click: opening the camera needs the user gesture
function startCapture(source, into = null) {
  target = into;
  $(`input-${source}`).click();
}

function onFile(input, handler) {
  input.addEventListener("change", () => {
    const file = input.files[0];
    input.value = "";
    if (file) handler(file);
  });
}

for (const source of ["camera", "file"]) onFile($(`input-${source}`), capture);

function renderCaptureButtons() {
  document.body.classList.toggle("no-camera", !hasCamera);
}

$("shoot-camera").addEventListener("click", () => startCapture("camera"));
$("shoot-file").addEventListener("click", () => startCapture("file"));

// A computer may have a webcam: listed without asking for the permission (labels stay empty)
if (!hasCamera)
  navigator.mediaDevices
    ?.enumerateDevices?.()
    .then((devices) => {
      hasCamera = devices.some((device) => device.kind === "videoinput");
      renderCaptureButtons();
    })
    .catch(() => {});

// Tray shown or hidden, remembered; the drop zones stay during a drag (spec 001 §6.3)
function renderTrayToggle() {
  document.body.classList.toggle("tray-hidden", !prefs.tray);
  $("tray-toggle").setAttribute("aria-pressed", String(prefs.tray));
  layout();
}
// The tray slides down from under the top bar, and back up
async function setTray(shown) {
  if (prefs.tray === shown) return;
  prefs.tray = shown;
  savePrefs(prefs);
  const tray = document.querySelector(".tray");
  const away = { transform: "translateY(-100%)", opacity: 0 };
  const here = { transform: "none", opacity: 1 };
  if (!shown && !reducedMotion.matches)
    await tray.animate([here, away], { duration: 160, easing: "ease-in" }).finished.catch(() => {});
  renderTrayToggle();
  if (shown && !reducedMotion.matches) tray.animate([away, here], { duration: 200, easing: "ease-out" });
}
$("tray-toggle").addEventListener("click", () => setTray(!prefs.tray));
renderTrayToggle();

// --- PDF --------------------------------------------------------------------------------------

async function exportBinder() {
  if (!cardCount(binder)) return toast(t("toast.empty"));
  const { exportPdf } = await import("./pdf.js");
  try {
    busy(t("pdf.exporting", { done: 0, total: cardCount(binder) }));
    const bytes = await exportPdf(binder, storage.getCard, {
      version: VERSION,
      labels: { page: (n) => t("pdf.page", { n }), tray: (n) => t("pdf.tray", { n }) },
      onProgress: (done, total) => busy(t("pdf.exporting", { done, total })),
    });
    const name = `holodex-${new Date().toISOString().slice(0, 10)}.pdf`;
    const file = new File([bytes], name, { type: "application/pdf" });
    busy(null);
    // Downloads do nothing in an installed app on iOS: share the file instead. Sharing needs a fresh tap,
    // the one that started the export has expired while the PDF was made (spec 001 §8)
    const standalone = matchMedia("(display-mode: standalone)").matches || navigator.standalone;
    if (standalone && navigator.canShare?.({ files: [file] })) {
      const share = () =>
        navigator.share({ files: [file] }).catch((error) => {
          if (error?.name !== "AbortError") toast(t("toast.shareFailed", { detail: error?.message ?? error }));
        });
      await choose(t("pdf.readyTitle"), t("pdf.readyMessage", { name }), [
        cancelButton(),
        { label: t("pdf.save"), value: "save", kind: "primary", action: share },
      ]);
    } else {
      const link = document.createElement("a");
      link.href = URL.createObjectURL(file);
      link.download = name;
      link.click();
      setTimeout(() => URL.revokeObjectURL(link.href), 10_000);
      toast(t("toast.exported"));
    }
  } finally {
    busy(null);
  }
}

// Destructive change: confirm, with « export first » that brings back to the question
async function confirmDestroy(prefix) {
  const count = cardCount(binder);
  if (!count) return true;
  for (;;) {
    const answer = await choose(t(`${prefix}.title`), t(`${prefix}.message`, { count }), [
      cancelButton(),
      { label: t("destroy.exportFirst"), value: "export" },
      { label: t(`${prefix}.confirm`), value: "confirm", kind: "danger" },
    ]);
    if (answer !== "export") return answer === "confirm";
    await exportBinder();
  }
}

onFile($("input-pdf"), async (file) => {
  const { importPdf, PdfImportError } = await import("./pdf.js");
  let imported;
  try {
    busy(t("pdf.reading"));
    imported = await importPdf(new Uint8Array(await file.arrayBuffer()));
  } catch (error) {
    console.error(error);
    return toast(t(`import.${error instanceof PdfImportError ? error.code : "corrupt"}`), { duration: 6000 });
  } finally {
    busy(null);
  }
  const count = imported.cards.length;
  let mode = "new";
  if (cardCount(binder)) {
    mode = await choose(t("import.title", { count }), t("import.message"), [
      cancelButton(),
      { label: t("import.new"), value: "new" },
      { label: t("import.append"), value: "append", kind: "primary" },
    ]);
    if (!mode || (mode === "new" && !(await confirmDestroy("replace")))) return;
  }
  if (mode === "new") {
    forgetUrls([...urls.keys()]);
    first = 0;
    await save(imported.binder, { put: imported.cards, clear: true });
  } else {
    await save(append(binder, imported.binder), { put: imported.cards });
  }
  storage.persist();
  toast(t("toast.imported", { count }));
});

// --- Menu, preferences, about -----------------------------------------------------------------

function closeOnBackdrop(dialog) {
  dialog.addEventListener("click", (event) => event.target === dialog && dialog.close());
  dialog.querySelectorAll("[data-close]").forEach((button) => button.addEventListener("click", () => dialog.close()));
}
["menu", "prefs", "about", "confirm", "slot-menu"].forEach((id) => closeOnBackdrop($(id)));

let menuOpened = 0;
$("menu-button").addEventListener("click", () => {
  menuOpened = performance.now();
  $("menu").showModal();
});

const actions = {
  export: exportBinder,
  import: () => $("input-pdf").click(),
  prefs: () => {
    $("pref-lang").value = prefs.lang;
    $("pref-theme").value = prefs.theme;
    $("prefs").showModal();
  },
  about: async () => {
    $("about-version").textContent = VERSION;
    const used = await storage.usage();
    const megabytes = new Intl.NumberFormat(language(), { style: "unit", unit: "megabyte", maximumFractionDigits: 1 });
    // The size is only known in a secure context (https, localhost)
    const count = cardCount(binder);
    $("about-storage").textContent =
      used === null ? t("about.count", { count }) : t("about.storage", { count, size: megabytes.format(used / 1e6) });
    $("about").showModal();
  },
  tutorial: () => startTour(),
  reset: async () => {
    if (!(await confirmDestroy("reset"))) return;
    forgetUrls([...urls.keys()]);
    first = 0;
    await save({ pages: [], tray: [] }, { clear: true });
    toast(t("toast.reset"));
    // A fresh binder starts like a first visit
    startTour();
  },
};

$("menu").addEventListener("click", (event) => {
  const action = event.target.closest("[data-action]")?.dataset.action;
  // A double tap on the menu button must not run the action that slid under the finger
  if (!action || performance.now() - menuOpened < 400) return;
  $("menu").close();
  actions[action]();
});

$("pref-lang").addEventListener("change", (event) => {
  prefs.lang = event.target.value;
  savePrefs(prefs);
  setLanguage(prefs.lang);
  applyI18n();
  renderCaptureButtons();
  render();
});
$("pref-theme").addEventListener("change", (event) => {
  prefs.theme = event.target.value;
  savePrefs(prefs);
  applyTheme(prefs.theme);
});

// --- Tutorial: shown once on the first visit, again from the menu (spec 001 §5.1) -----------------

async function startTour() {
  const step = (key, target) => ({ title: t(`tour.${key}.title`), text: t(`tour.${key}.text`), target });
  await tour([
    step("welcome"),
    step(hasCamera ? "shoot" : "import", () => [$("shoot-camera"), $("shoot-file")]),
    step("binder", () => $("spread")),
    step("backup", () => $("menu-button")),
  ]);
  prefs.tutorial = true;
  savePrefs(prefs);
}

// --- Boot -------------------------------------------------------------------------------------

desktop.addEventListener("change", render);
window.addEventListener("resize", layout);

applyTheme(prefs.theme);
setLanguage(prefs.lang);
applyI18n();
renderCaptureButtons();
render();
load()
  .catch((error) => {
    console.error(error);
    toast(t("toast.storageError"), { duration: 10_000 });
  })
  .then(() => prefs.tutorial || startTour());

// Network-first service worker, production only (spec 001 §12)
if (import.meta.env.PROD && "serviceWorker" in navigator && window.isSecureContext) {
  navigator.serviceWorker.register("sw.js").then(async () => {
    const registration = await navigator.serviceWorker.ready;
    const urls = [location.href, ...performance.getEntriesByType("resource").map((entry) => entry.name)];
    registration.active?.postMessage({ type: "cache", urls });
  });
}
