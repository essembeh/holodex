// IndexedDB: cards (image blobs) and the binder layout (spec 001 §3). Bump DB_VERSION only with a migration.
const DB_NAME = "holodex";
const DB_VERSION = 1;
const BINDER_KEY = "main";

let dbPromise = null;

function open() {
  dbPromise ??= new Promise((resolve, reject) => {
    const request = indexedDB.open(DB_NAME, DB_VERSION);
    request.onupgradeneeded = () => {
      const db = request.result;
      db.createObjectStore("cards", { keyPath: "id" });
      db.createObjectStore("binder");
    };
    request.onsuccess = () => resolve(request.result);
    request.onerror = () => reject(request.error);
  });
  return dbPromise;
}

const done = (request) =>
  new Promise((resolve, reject) => {
    request.onsuccess = () => resolve(request.result);
    request.onerror = () => reject(request.error);
  });

async function read(store, fn) {
  const db = await open();
  return done(fn(db.transaction(store).objectStore(store)));
}

// Card id (UUID v4). Not crypto.randomUUID(): secure contexts only, missing on the dev server over the LAN
export function newId() {
  const b = crypto.getRandomValues(new Uint8Array(16));
  b[6] = (b[6] & 0x0f) | 0x40;
  b[8] = (b[8] & 0x3f) | 0x80;
  const hex = [...b].map((x) => x.toString(16).padStart(2, "0")).join("");
  return `${hex.slice(0, 8)}-${hex.slice(8, 12)}-${hex.slice(12, 16)}-${hex.slice(16, 20)}-${hex.slice(20)}`;
}

export const loadBinder = async () => (await read("binder", (s) => s.get(BINDER_KEY))) ?? { pages: [], tray: [] };
// Images are stored as ArrayBuffer, not Blob: WebKit refuses Blobs in IndexedDB in private browsing, and a Blob read
// from IndexedDB dies with its record (spec 001 §3.2). The app only handles Blobs.
export async function getCard(id) {
  const card = await read("cards", (s) => s.get(id));
  return card && { ...card, image: new Blob([card.image], { type: "image/jpeg" }) };
}
export const cardIds = () => read("cards", (s) => s.getAllKeys());

// One transaction for the layout and the cards it references: no half-applied change (spec 001 §3.2)
export async function commit({ binder, put = [], remove = [], clear = false }) {
  // Before the transaction: it would auto-commit while awaiting the reads
  const records = await Promise.all(put.map(async (card) => ({ ...card, image: await card.image.arrayBuffer() })));
  const db = await open();
  const tx = db.transaction(["cards", "binder"], "readwrite");
  const cards = tx.objectStore("cards");
  if (clear) cards.clear();
  remove.forEach((id) => cards.delete(id));
  records.forEach((card) => cards.put(card));
  if (binder) tx.objectStore("binder").put(binder, BINDER_KEY);
  return new Promise((resolve, reject) => {
    tx.oncomplete = () => resolve();
    tx.onerror = tx.onabort = () => reject(tx.error);
  });
}

// Eviction protection, asked once there is something to lose (spec 001 §3.3)
export async function persist() {
  try {
    if (navigator.storage?.persist && !(await navigator.storage.persisted())) await navigator.storage.persist();
  } catch {
    // Not granted: nothing else to do, the About screen advises installing the app
  }
}

export async function usage() {
  try {
    return (await navigator.storage?.estimate?.())?.usage ?? null;
  } catch {
    return null;
  }
}
