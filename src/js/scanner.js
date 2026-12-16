// Scan screens (spec 001 §7): corner adjustment, card review, 3×3 grid and selection for a page.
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

// Drags an SVG element; move(point in image coordinates, event) on each move
function draggable(node, toImage, move) {
  node.addEventListener("pointerdown", (event) => {
    event.preventDefault();
    node.setPointerCapture(event.pointerId);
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

// The 4 corners: on a touch screen the grip sits below its corner, so the finger does not hide it
function adjustCorners(photo, corners, title) {
  return new Promise((resolve) => {
    const { box, layer, ratio, toImage } = overlay(photo);
    const coarse = matchMedia("(pointer: coarse)").matches;
    const polygon = svg("polygon", { class: "quad" });
    layer.append(polygon);
    const grips = corners.map(() => {
      const group = svg("g", { class: "grip" });
      group.append(svg("line"), svg("circle", { class: "grip-hit" }), svg("circle", { class: "grip-dot" }));
      layer.append(group);
      return group;
    });
    const offset = () => (coarse ? 44 * ratio() : 0);
    function render() {
      const r = ratio();
      polygon.setAttribute("points", corners.map(({ x, y }) => `${x},${y}`).join(" "));
      polygon.style.strokeWidth = 2 * r;
      grips.forEach((group, i) => {
        const { x, y } = corners[i];
        const gy = y + offset();
        const [line, hit, dot] = group.children;
        Object.entries({ x1: x, y1: y, x2: x, y2: gy }).forEach(([k, v]) => line.setAttribute(k, v));
        line.style.strokeWidth = 1.5 * r;
        Object.entries({ cx: x, cy: gy, r: 24 * r }).forEach(([k, v]) => hit.setAttribute(k, v));
        Object.entries({ cx: x, cy: gy, r: (coarse ? 10 : 7) * r }).forEach(([k, v]) => dot.setAttribute(k, v));
      });
    }
    grips.forEach((group, i) =>
      draggable(group, toImage, ({ x, y }) => {
        corners[i] = {
          x: Math.max(0, Math.min(photo.width, x)),
          y: Math.max(0, Math.min(photo.height, y - offset())),
        };
        render();
      }),
    );
    screen(title, t("scan.adjustHint"), box, [
      el("button", { class: "cancel", onclick: () => resolve(null) }, t("common.cancel")),
      el("button", { class: "primary", onclick: () => resolve(corners) }, t("scan.crop")),
    ]);
    requestAnimationFrame(render);
    onResize = render;
  });
}

// Brightness, contrast and quarter turns on the straightened card (spec 001 §7.4)
function reviewCard(imageData) {
  return new Promise((resolve) => {
    const source = imageCanvas(imageData);
    const view = document.createElement("canvas");
    const state = { brightness: 0, contrast: 0, turns: 0 };
    function render() {
      const turned = state.turns % 2 === 1;
      view.width = turned ? source.height : source.width;
      view.height = turned ? source.width : source.height;
      const ctx = view.getContext("2d");
      ctx.save();
      ctx.translate(view.width / 2, view.height / 2);
      ctx.rotate((state.turns * Math.PI) / 2);
      ctx.drawImage(source, -source.width / 2, -source.height / 2);
      ctx.restore();
      if (!state.brightness && !state.contrast) return;
      const pixels = ctx.getImageData(0, 0, view.width, view.height);
      const data = pixels.data;
      const gain = 1 + state.contrast / 100;
      const shift = state.brightness * 1.28;
      for (let i = 0; i < data.length; i += 4) {
        data[i] = (data[i] - 128) * gain + 128 + shift;
        data[i + 1] = (data[i + 1] - 128) * gain + 128 + shift;
        data[i + 2] = (data[i + 2] - 128) * gain + 128 + shift;
      }
      ctx.putImageData(pixels, 0, 0);
    }
    const slider = (key) =>
      el(
        "label",
        { class: "slider" },
        el("span", {}, t(`scan.${key}`)),
        el("input", {
          type: "range",
          min: -50,
          max: 50,
          value: 0,
          oninput: (event) => {
            state[key] = Number(event.target.value);
            render();
          },
        }),
      );
    render();
    screen(
      t("scan.reviewTitle"),
      t("scan.reviewHint"),
      el(
        "div",
        { class: "review" },
        el("div", { class: "review-card" }, view),
        el(
          "div",
          { class: "review-tools" },
          slider("brightness"),
          slider("contrast"),
          el(
            "button",
            {
              onclick: () => {
                state.turns = (state.turns + 1) % 4;
                render();
              },
            },
            t("scan.rotate"),
          ),
        ),
      ),
      [
        el("button", { onclick: () => resolve("back") }, t("scan.recrop")),
        el("button", { class: "confirm", onclick: () => resolve(view) }, t("scan.validate")),
      ],
    );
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
 * Captures from a photo (spec 001 §7.1). mode: "quick" | "advanced" | "multi".
 * onCards(blobs) files the cards. Resolves with the number of cards filed, or null if nothing was found
 * (multi) or the user cancelled.
 */
export async function scan(file, mode, { onCards }) {
  const current = ++session;
  root.replaceChildren();
  document.body.classList.add("scanning");
  try {
    busy(t("scan.loading"));
    const photo = await decode(file);
    const image = photo.getContext("2d").getImageData(0, 0, photo.width, photo.height);
    const detected = await call("load", { image }, [image.data.buffer]);
    const size = { width: CARD_W, height: CARD_H };

    if (mode === "multi") {
      busy(t("scan.processing"));
      const list = await call("detectAll");
      if (!list.length) return null;
      const cards = (await call("cards", { list, ...size })).map(imageCanvas);
      busy(null);
      const picked = await selectCards(cards);
      if (!picked) return 0;
      await onCards(await Promise.all(picked.map(toJpeg)));
      return picked.length;
    }

    // Quick: no screen at all, unless nothing was detected (then as advanced)
    if (mode === "quick" && detected.found) {
      busy(t("scan.processing"));
      const card = imageCanvas(await call("card", { corners: detected.corners, ...size }));
      await onCards([await toJpeg(card)]);
      return 1;
    }

    busy(null);
    let corners = detected.corners;
    for (;;) {
      corners = await adjustCorners(photo, [...corners], t("scan.cardTitle"));
      if (!corners) return 0;
      busy(t("scan.processing"));
      const card = await call("card", { corners, ...size });
      busy(null);
      const result = await reviewCard(card);
      if (result === "back") continue;
      await onCards([await toJpeg(result)]);
      return 1;
    }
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
