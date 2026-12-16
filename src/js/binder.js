// Binder model (spec 001 §4, §6.2): pure functions over { pages: [[id|null ×9]], tray: [id] }.
export const SLOTS = 9;

const emptyPage = () => Array(SLOTS).fill(null);
const clone = (binder) => ({ pages: binder.pages.map((page) => [...page]), tray: [...binder.tray] });

// Trailing empty pages are not stored: the view always adds one empty page at the end (spec 001 §4.2)
export function trim(binder) {
  const pages = [...binder.pages];
  while (pages.length && pages.at(-1).every((id) => id === null)) pages.pop();
  return { ...binder, pages };
}

export const cardCount = (binder) => binder.tray.length + binder.pages.flat().filter(Boolean).length;
export const allIds = (binder) => [...binder.pages.flat().filter(Boolean), ...binder.tray];

// Pages shown: the stored ones plus an empty one, rounded up to whole spreads
export function pageCount(binder, perView) {
  const count = binder.pages.length + 1;
  return Math.ceil(count / perView) * perView;
}

export const slotCard = (binder, page, slot) => binder.pages[page]?.[slot] ?? null;

function setSlot(binder, page, slot, id) {
  while (binder.pages.length <= page) binder.pages.push(emptyPage());
  binder.pages[page][slot] = id;
}

/**
 * Applies a drop. from: { kind: "slot", page, slot } | { kind: "tray", index }.
 * to: the same, or { kind: "trash" }. Returns { binder, removed } (removed: the deleted card id).
 */
export function drop(binder, from, to) {
  const next = clone(binder);
  const id = from.kind === "slot" ? slotCard(next, from.page, from.slot) : next.tray[from.index];
  if (!id) return { binder, removed: null };

  if (to.kind === "trash") {
    if (from.kind === "slot") setSlot(next, from.page, from.slot, null);
    else next.tray.splice(from.index, 1);
    return { binder: trim(next), removed: id };
  }

  if (to.kind === "slot") {
    if (from.kind === "slot" && from.page === to.page && from.slot === to.slot) return { binder, removed: null };
    const other = slotCard(next, to.page, to.slot);
    setSlot(next, to.page, to.slot, id);
    if (from.kind === "slot") setSlot(next, from.page, from.slot, other);
    // The displaced card takes the place of the one dropped, in the tray
    else if (other) next.tray.splice(from.index, 1, other);
    else next.tray.splice(from.index, 1);
    return { binder: trim(next), removed: null };
  }

  // To the tray, at an insertion index
  let index = Math.max(0, Math.min(to.index, next.tray.length));
  if (from.kind === "slot") setSlot(next, from.page, from.slot, null);
  else {
    next.tray.splice(from.index, 1);
    if (index > from.index) index--;
  }
  next.tray.splice(index, 0, id);
  return { binder: trim(next), removed: null };
}

/**
 * Files new cards in the empty slots from page `fromPage` on, page after page (spec 001 §7.6); the first one in
 * `preferred` ({ page, slot }) if given and still empty. Returns { binder, placed: [{ page, slot }] }.
 */
export function fill(binder, ids, fromPage, preferred = null) {
  const next = clone(binder);
  const queue = [...ids];
  const placed = [];
  const put = (page, slot) => {
    setSlot(next, page, slot, queue.shift());
    placed.push({ page, slot });
  };
  if (preferred && queue.length && !slotCard(next, preferred.page, preferred.slot)) put(preferred.page, preferred.slot);
  for (let page = fromPage; queue.length; page++)
    for (let slot = 0; slot < SLOTS && queue.length; slot++) if (!slotCard(next, page, slot)) put(page, slot);
  return { binder: trim(next), placed };
}

// Appends imported pages after the last non-empty page, and the imported tray after the current one (spec 001 §9)
export function append(binder, imported) {
  const base = trim(binder);
  return trim({ pages: [...base.pages, ...imported.pages], tray: [...base.tray, ...imported.tray] });
}

// Every stored card referenced exactly once (spec 001 §3.2): drops dangling or repeated ids, orphans go to the tray
export function repair(binder, storedIds) {
  const stored = new Set(storedIds);
  const seen = new Set();
  const keep = (id) => {
    if (!id || !stored.has(id) || seen.has(id)) return false;
    seen.add(id);
    return true;
  };
  const pages = (binder.pages ?? []).map((page) =>
    Array.from({ length: SLOTS }, (_, slot) => (keep(page?.[slot]) ? page[slot] : null)),
  );
  const tray = (binder.tray ?? []).filter(keep);
  tray.push(...storedIds.filter((id) => !seen.has(id)));
  return trim({ pages, tray });
}
