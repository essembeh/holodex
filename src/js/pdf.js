// PDF export and import (spec 001 §8, §9): A4 pages of real-size cards, the binder state and the card images as
// attachments. Import reads the attachments only, never the drawn pages.
import { newId } from "./storage.js";
import { PDFArray, PDFDict, PDFDocument, PDFName, PDFRawStream, StandardFonts, decodePDFRawStream, rgb } from "pdf-lib";

export const FORMAT = "holodex";
export const FORMAT_VERSION = 1;
const STATE_FILE = "holodex.json";
const cardFile = (id) => `cards/${id}.jpg`;

const MM = 72 / 25.4;
const PAGE = { w: 210 * MM, h: 297 * MM };
const CARD = { w: 63 * MM, h: 88 * MM };
const GAP = 2 * MM;

export class PdfImportError extends Error {
  constructor(code) {
    super(code);
    this.code = code; // notHolodex | newer | corrupt
  }
}

/**
 * binder: { pages, tray }; getCard(id) → stored card; labels: { page(n), tray(n) } for the footers.
 * Returns the PDF bytes.
 */
export async function exportPdf(binder, getCard, { version, labels, onProgress }) {
  const doc = await PDFDocument.create();
  doc.setTitle("Holodex");
  doc.setProducer(`Holodex ${version}`);
  doc.setCreator(`Holodex ${version}`);
  const font = await doc.embedFont(StandardFonts.Helvetica);

  const trayPages = [];
  for (let i = 0; i < binder.tray.length; i += 9) trayPages.push(binder.tray.slice(i, i + 9));
  const sheets = [
    ...binder.pages.map((ids, i) => ({ ids, label: labels.page(i + 1) })),
    ...trayPages.map((ids, i) => ({ ids, label: labels.tray(i + 1) })),
  ];
  const total = binder.pages.flat().filter(Boolean).length + binder.tray.length;
  const cards = {};
  let done = 0;

  const left = (PAGE.w - 3 * CARD.w - 2 * GAP) / 2;
  const top = (PAGE.h - 3 * CARD.h - 2 * GAP) / 2;
  for (const { ids, label } of sheets) {
    const page = doc.addPage([PAGE.w, PAGE.h]);
    for (let slot = 0; slot < 9; slot++) {
      const x = left + (slot % 3) * (CARD.w + GAP);
      const y = PAGE.h - top - (Math.floor(slot / 3) + 1) * CARD.h - Math.floor(slot / 3) * GAP;
      const id = ids[slot];
      if (!id) {
        page.drawRectangle({
          x,
          y,
          width: CARD.w,
          height: CARD.h,
          borderColor: rgb(0.7, 0.7, 0.7),
          borderWidth: 0.5,
          borderDashArray: [4, 3],
        });
        continue;
      }
      const card = await getCard(id);
      const bytes = new Uint8Array(await card.image.arrayBuffer());
      const image = await doc.embedJpg(bytes);
      // Contain: a card turned a quarter is stored in landscape
      const scale = Math.min(CARD.w / image.width, CARD.h / image.height);
      const w = image.width * scale;
      const h = image.height * scale;
      page.drawImage(image, { x: x + (CARD.w - w) / 2, y: y + (CARD.h - h) / 2, width: w, height: h });
      await doc.attach(bytes, cardFile(id), { mimeType: "image/jpeg" });
      cards[id] = { createdAt: card.createdAt, source: card.source, meta: card.meta ?? {} };
      onProgress?.(++done, total);
    }
    const size = 8;
    page.drawText(label, {
      x: (PAGE.w - font.widthOfTextAtSize(label, size)) / 2,
      y: top / 2 - size / 2,
      size,
      font,
      color: rgb(0.45, 0.45, 0.45),
    });
  }

  const state = {
    format: FORMAT,
    version: FORMAT_VERSION,
    app: version,
    exportedAt: new Date().toISOString(),
    pages: binder.pages,
    tray: binder.tray,
    cards,
  };
  await doc.attach(new TextEncoder().encode(JSON.stringify(state)), STATE_FILE, { mimeType: "application/json" });
  return doc.save();
}

// pdf-lib writes attachments but cannot read them: walk the EmbeddedFiles name tree of the catalog (spec 001 §9)
function attachments(doc) {
  const files = new Map();
  const walk = (node) => {
    const kids = node.lookupMaybe(PDFName.of("Kids"), PDFArray);
    for (let i = 0; i < (kids?.size() ?? 0); i++) walk(kids.lookup(i, PDFDict));
    const names = node.lookupMaybe(PDFName.of("Names"), PDFArray);
    for (let i = 0; i + 1 < (names?.size() ?? 0); i += 2) {
      const spec = names.lookup(i + 1, PDFDict);
      const stream = spec.lookup(PDFName.of("EF"), PDFDict).lookup(PDFName.of("F"));
      const bytes = stream instanceof PDFRawStream ? decodePDFRawStream(stream).decode() : stream.getContents();
      files.set(names.lookup(i).decodeText(), bytes);
    }
  };
  const tree = doc.catalog.lookupMaybe(PDFName.of("Names"), PDFDict)?.lookupMaybe(PDFName.of("EmbeddedFiles"), PDFDict);
  if (tree) walk(tree);
  return files;
}

/**
 * Reads a Holodex PDF. Returns { binder, cards } with fresh card ids (spec 001 §9: importing twice duplicates,
 * never collides). Throws PdfImportError.
 */
export async function importPdf(bytes) {
  let files;
  try {
    files = attachments(await PDFDocument.load(bytes, { updateMetadata: false }));
  } catch {
    throw new PdfImportError("notHolodex");
  }
  const raw = files.get(STATE_FILE);
  if (!raw) throw new PdfImportError("notHolodex");
  let state;
  try {
    state = JSON.parse(new TextDecoder().decode(raw));
  } catch {
    throw new PdfImportError("corrupt");
  }
  if (state?.format !== FORMAT) throw new PdfImportError("notHolodex");
  if (!(state.version <= FORMAT_VERSION)) throw new PdfImportError("newer");
  if (!Array.isArray(state.pages) || !Array.isArray(state.tray)) throw new PdfImportError("corrupt");

  const ids = new Map();
  const cards = [];
  const remap = (old) => {
    if (old === null || old === undefined) return null;
    if (ids.has(old)) throw new PdfImportError("corrupt");
    const image = files.get(cardFile(old));
    if (!image) throw new PdfImportError("corrupt");
    const id = newId();
    ids.set(old, id);
    const info = state.cards?.[old] ?? {};
    cards.push({
      id,
      image: new Blob([image], { type: "image/jpeg" }),
      createdAt: info.createdAt ?? new Date().toISOString(),
      source: "pdf",
      meta: info.meta ?? {},
    });
    return id;
  };
  const pages = state.pages.map((page) => Array.from({ length: 9 }, (_, slot) => remap(page?.[slot])));
  const tray = state.tray.map(remap).filter(Boolean);
  return { binder: { pages, tray }, cards };
}
