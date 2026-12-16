// Capture screens (spec 001 §7): corners of one card, selection of several cards.
import { t } from "./i18n.js";
import { busy } from "./ui.js";

export const CARD_W = 744;
export const CARD_H = 1039;
const MAX_PHOTO = 3000;
const SVG_NS = "http://www.w3.org/2000/svg";

const root = document.getElementById("scanner");

// Redraws the overlay of the current screen (sizes are in screen pixels)
let onResize = null;
window.addEventListener("resize", () => onResize?.());

// --- Vision worker ---------------------------------------------------------------------------

let worker = null;
let nextId = 0;
const waiting = new Map();

function call(op, args = {}, transfer = []) {
  worker ??= createWorker();
  const id = nextId++;
  return new Promise((resolve, reject) => {
    waiting.set(id, { resolve, reject });
    worker.postMessage({ id, op, ...args }, transfer);
  });
}

function createWorker() {
  const w = new Worker(new URL("vision.worker.js", document.baseURI));
  w.onmessage = ({ data: { id, result, error } }) => {
    const pending = waiting.get(id);
    waiting.delete(id);
    if (error !== undefined) pending?.reject(new Error(error));
    else pending?.resolve(result);
  };
  w.onerror = (event) => {
    event.preventDefault();
    for (const pending of waiting.values()) pending.reject(new Error(event.message || "vision worker failed"));
    waiting.clear();
    worker = null;
  };
  return w;
}

// --- Helpers -------------------------------------------------------------------------------

async function decode(file) {
  // An <img> applies the EXIF orientation of phone photos; createImageBitmap ignores it on iOS 16 and older
  const url = URL.createObjectURL(file);
  const image = new Image();
  try {
    image.src = url;
    await image.decode();
  } catch {
    throw Object.assign(new Error(`cannot decode ${file.type || file.name}`), { code: "unsupported" });
  } finally {
    URL.revokeObjectURL(url);
  }
  const scale = Math.min(1, MAX_PHOTO / Math.max(image.naturalWidth, image.naturalHeight));
  const canvas = document.createElement("canvas");
  canvas.width = Math.round(image.naturalWidth * scale);
  canvas.height = Math.round(image.naturalHeight * scale);
  const ctx = canvas.getContext("2d");
  ctx.imageSmoothingQuality = "high";
  ctx.drawImage(image, 0, 0, canvas.width, canvas.height);
  return canvas;
}

function imageCanvas(imageData) {
  const canvas = document.createElement("canvas");
  canvas.width = imageData.width;
  canvas.height = imageData.height;
  canvas.getContext("2d").putImageData(imageData, 0, 0);
  return canvas;
}

export const toJpeg = (canvas) =>
  new Promise((resolve, reject) =>
    canvas.toBlob((blob) => (blob ? resolve(blob) : reject(new Error("encoding failed"))), "image/jpeg", 0.9),
  );

function el(tag, attrs = {}, ...children) {
  const node = document.createElement(tag);
  for (const [key, value] of Object.entries(attrs)) {
    if (key.startsWith("on")) node.addEventListener(key.slice(2), value);
    else if (value !== false && value !== undefined) node.setAttribute(key, value === true ? "" : value);
  }
  node.append(...children);
  return node;
}

const svg = (tag, attrs = {}) => {
  const node = document.createElementNS(SVG_NS, tag);
  for (const [key, value] of Object.entries(attrs)) node.setAttribute(key, value);
  return node;
};

function screen(title, hint, view, actions) {
  onResize = null;
  root.hidden = false;
  root.replaceChildren(
    el("header", {}, el("h2", {}, title), hint ? el("p", { class: "hint" }, hint) : ""),
    el("div", { class: "scan-view" }, view),
    el("div", { class: "scan-actions" }, ...actions),
  );
}

// Overlay of an image: image coordinates <-> screen pixels, with SVG drawn in image coordinates
function overlay(canvas) {
  const box = el("div", { class: "scan-figure" }, canvas);
  const layer = svg("svg", { viewBox: `0 0 ${canvas.width} ${canvas.height}`, preserveAspectRatio: "none" });
  box.append(layer);
  const ratio = () => canvas.width / canvas.getBoundingClientRect().width;
  const toImage = (event) => {
    const rect = canvas.getBoundingClientRect();
    return {
      x: ((event.clientX - rect.left) / rect.width) * canvas.width,
      y: ((event.clientY - rect.top) / rect.height) * canvas.height,
    };
  };
  return { box, layer, ratio, toImage };
}

// Drags an SVG element; start() when grabbed, move(point in image coordinates, event) on each move
function draggable(node, toImage, move, start = () => {}) {
  node.addEventListener("pointerdown", (event) => {
    event.preventDefault();
    node.setPointerCapture(event.pointerId);
    start();
    const onMove = (e) => move(toImage(e), e);
    const onUp = () => {
      node.removeEventListener("pointermove", onMove);
      node.removeEventListener("pointerup", onUp);
      node.removeEventListener("pointercancel", onUp);
    };
    node.addEventListener("pointermove", onMove);
    node.addEventListener("pointerup", onUp);
    node.addEventListener("pointercancel", onUp);
  });
}

// --- Screens -------------------------------------------------------------------------------

// The 4 corners: on a touch screen each grip sits out of the card, on the diagonal through its corner, so
// the finger hides neither the corner nor the card edges (spec 001 §7.3)
function adjustCorners(photo, corners, title) {
  return new Promise((resolve) => {
    const { box, layer, ratio, toImage } = overlay(photo);
    const coarse = matchMedia("(pointer: coarse)").matches;
    // The photo dimmed around the card, the card outlined thick
    const shade = svg("path", { class: "quad-shade", "fill-rule": "evenodd" });
    const polygon = svg("polygon", { class: "quad" });
    layer.append(shade, polygon);
    const grips = corners.map(() => {
      const group = svg("g", { class: "grip" });
      group.append(svg("line"), svg("circle", { class: "grip-hit" }), svg("circle", { class: "grip-dot" }));
      layer.append(group);
      return group;
    });
    // Grip offset of a corner: outwards, along the line from the centre of the quad through the corner
    const offset = (i) => {
      if (!coarse) return { x: 0, y: 0 };
      const cx = corners.reduce((sum, c) => sum + c.x, 0) / 4;
      const cy = corners.reduce((sum, c) => sum + c.y, 0) / 4;
      const dx = corners[i].x - cx;
      const dy = corners[i].y - cy;
      const length = Math.hypot(dx, dy) || 1;
      return { x: (dx / length) * 36 * ratio(), y: (dy / length) * 36 * ratio() };
    };
    const initial = corners.map((c) => ({ ...c })); // as detected, for Reset
    const reset = el(
      "button",
      {
        disabled: "",
        onclick: () => {
          corners.splice(0, 4, ...initial.map((c) => ({ ...c })));
          reset.disabled = true;
          render();
        },
      },
      t("scan.reset"),
    );
    const shown = corners.map(() => ({ x: 0, y: 0 })); // grip − corner as drawn
    const grabbed = corners.map(() => null); // the offset while dragged: constant, no drift as the quad moves
    function render() {
      const r = ratio();
      polygon.setAttribute("points", corners.map(({ x, y }) => `${x},${y}`).join(" "));
      polygon.style.strokeWidth = 4 * r;
      const { width: w, height: h } = photo;
      shade.setAttribute("d", `M0 0H${w}V${h}H0Z M${corners.map(({ x, y }) => `${x} ${y}`).join(" L")}Z`);
      grips.forEach((group, i) => {
        const { x, y } = corners[i];
        const d = grabbed[i] ?? offset(i);
        // Kept on screen: at most 20 px out of the photo (the margin around it)
        const out = 20 * r;
        const gx = Math.max(-out, Math.min(photo.width + out, x + d.x));
        const gy = Math.max(-out, Math.min(photo.height + out, y + d.y));
        shown[i] = { x: gx - x, y: gy - y };
        const [line, hit, dot] = group.children;
        Object.entries({ x1: x, y1: y, x2: gx, y2: gy }).forEach(([k, v]) => line.setAttribute(k, v));
        line.style.strokeWidth = 1.5 * r;
        Object.entries({ cx: gx, cy: gy, r: 28 * r }).forEach(([k, v]) => hit.setAttribute(k, v));
        Object.entries({ cx: gx, cy: gy, r: (coarse ? 14 : 8) * r }).forEach(([k, v]) => dot.setAttribute(k, v));
      });
    }
    grips.forEach((group, i) => {
      draggable(
        group,
        toImage,
        ({ x, y }) => {
          const d = grabbed[i];
          corners[i] = {
            x: Math.max(0, Math.min(photo.width, x - d.x)),
            y: Math.max(0, Math.min(photo.height, y - d.y)),
          };
          reset.disabled = false;
          render();
        },
        () => (grabbed[i] = shown[i]),
      );
      group.addEventListener("pointerup", () => (grabbed[i] = null));
      group.addEventListener("pointercancel", () => (grabbed[i] = null));
    });
    screen(title, t("scan.adjustHint"), box, [
      el("button", { class: "cancel", onclick: () => resolve(null) }, t("common.cancel")),
      reset,
      el("button", { class: "confirm", onclick: () => resolve(corners) }, t("scan.validate")),
    ]);
    requestAnimationFrame(render);
    onResize = render;
  });
}

// The cards found on the photo, all ticked (spec 001 §7.5)
function selectCards(cards) {
  return new Promise((resolve) => {
    const picked = cards.map(() => true);
    const add = el("button", { class: "confirm" });
    const refresh = () => {
      const count = picked.filter(Boolean).length;
      add.textContent = t("scan.fileCount", { count });
      add.disabled = count === 0;
      tiles.forEach((tile, i) => tile.classList.toggle("picked", picked[i]));
    };
    const tiles = cards.map((canvas, i) =>
      el(
        "button",
        {
          class: "cell",
          onclick: () => {
            picked[i] = !picked[i];
            refresh();
          },
        },
        canvas,
      ),
    );
    const all = (value) => () => {
      picked.fill(value);
      refresh();
    };
    add.addEventListener("click", () => resolve(cards.filter((_, i) => picked[i])));
    screen(t("scan.selectTitle"), t("scan.selectHint"), el("div", { class: "cells" }, ...tiles), [
      el("button", { class: "cancel", onclick: () => resolve(null) }, t("common.cancel")),
      el("button", { onclick: all(true) }, t("scan.all")),
      el("button", { onclick: all(false) }, t("scan.none")),
      add,
    ]);
    refresh();
  });
}

// --- Flow ----------------------------------------------------------------------------------

let session = 0;

/**
 * Captures from a photo (spec 001 §7.1): every card wholly on it. One card or none: its corners to check
 * (or to place); several: the cards to pick. onCards(blobs) files the cards. Resolves with the number of
 * cards filed, 0 if the user cancelled.
 */
export async function scan(file, { onCards }) {
  const current = ++session;
  root.replaceChildren();
  document.body.classList.add("scanning");
  try {
    busy(t("scan.loading"));
    const photo = await decode(file);
    const image = photo.getContext("2d").getImageData(0, 0, photo.width, photo.height);
    const { cards: found, frame } = await call("load", { image }, [image.data.buffer]);
    const size = { width: CARD_W, height: CARD_H };

    if (found.length > 1) {
      busy(t("scan.processing"));
      const cards = (await call("cards", { list: found, ...size })).map(imageCanvas);
      busy(null);
      const picked = await selectCards(cards);
      if (!picked) return 0;
      await onCards(await Promise.all(picked.map(toJpeg)));
      return picked.length;
    }

    busy(null);
    const corners = await adjustCorners(photo, [...(found[0] ?? frame)], t("scan.cardTitle"));
    if (!corners) return 0;
    busy(t("scan.processing"));
    const card = imageCanvas(await call("card", { corners, ...size }));
    await onCards([await toJpeg(card)]);
    return 1;
  } finally {
    // A newer scan may have started while this one was saving its cards
    if (current === session) {
      busy(null);
      call("release").catch(() => {});
      root.hidden = true;
      root.replaceChildren();
      document.body.classList.remove("scanning");
    }
  }
}
