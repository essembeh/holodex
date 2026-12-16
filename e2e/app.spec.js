import { expect, test } from "@playwright/test";

// Fake cards drawn in the page (never real card art, spec 001 §12), returned as a JPEG buffer
async function photo(page, kind) {
  const base64 = await page.evaluate((kind) => {
    const canvas = document.createElement("canvas");
    canvas.width = 1600;
    canvas.height = 1200;
    const ctx = canvas.getContext("2d");
    ctx.fillStyle = "#3b2a20";
    ctx.fillRect(0, 0, canvas.width, canvas.height);
    const card = (cx, cy, w, h, angle, hue) => {
      ctx.save();
      ctx.translate(cx, cy);
      ctx.rotate(angle);
      ctx.translate(-w / 2, -h / 2);
      ctx.fillStyle = "#f0c828";
      ctx.fillRect(0, 0, w, h);
      ctx.fillStyle = `hsl(${hue} 60% 50%)`;
      ctx.fillRect(w * 0.07, h * 0.1, w * 0.86, h * 0.4);
      ctx.fillStyle = "#333";
      for (let i = 0; i < 5; i++) ctx.fillRect(w * 0.1, h * (0.58 + i * 0.07), w * 0.75, h * 0.025);
      ctx.restore();
    };
    if (kind === "card") card(800, 600, 440, 614, 0.08, 200);
    if (kind === "page") {
      ctx.save();
      ctx.translate(800, 600);
      ctx.rotate(0.05);
      ctx.fillStyle = "#d8d8d8";
      ctx.fillRect(-420, -560, 840, 1120);
      ctx.restore();
      const w = 250;
      const h = 349;
      for (let i = 0; i < 9; i++) {
        const x = ((i % 3) - 1) * (w + 12);
        const y = (Math.floor(i / 3) - 1) * (h + 12);
        card(
          800 + x * Math.cos(0.05) - y * Math.sin(0.05),
          600 + x * Math.sin(0.05) + y * Math.cos(0.05),
          w,
          h,
          0.05,
          i * 40,
        );
      }
    }
    // The middle card is the smallest: the largest one must not win
    if (kind === "three")
      [330, 800, 1270].forEach((x, i) => card(x, 600, i === 1 ? 270 : 330, i === 1 ? 377 : 461, 0.05, i * 120));
    if (kind === "scattered") {
      card(330, 380, 260, 363, 0.4, 0);
      card(800, 330, 260, 363, -0.15, 120);
      card(1280, 420, 260, 363, 0.25, 240);
      card(600, 870, 260, 363, -0.5, 300);
    }
    return canvas.toDataURL("image/jpeg", 0.9).split(",")[1];
  }, kind);
  return { name: `${kind}.jpg`, mimeType: "image/jpeg", buffer: Buffer.from(base64, "base64") };
}

// The photo stored lying down with an EXIF orientation of 6, as an iPhone held upright saves it
function rotatedByExif(file) {
  const exif = Buffer.from([
    0xff,
    0xe1,
    0x00,
    0x22,
    ...Buffer.from("Exif\0\0"),
    ...Buffer.from("MM\0*\0\0\0\x08", "binary"),
    0x00,
    0x01,
    0x01,
    0x12,
    0x00,
    0x03,
    0x00,
    0x00,
    0x00,
    0x01,
    0x00,
    0x06,
    0x00,
    0x00,
    0x00,
    0x00,
    0x00,
    0x00,
  ]);
  return { ...file, buffer: Buffer.concat([file.buffer.subarray(0, 2), exif, file.buffer.subarray(2)]) };
}

async function dragTo(page, source, target) {
  const from = await source.boundingBox();
  await page.mouse.move(from.x + from.width / 2, from.y + from.height / 2);
  await page.mouse.down();
  await page.mouse.move(from.x + from.width / 2 + 20, from.y + from.height / 2, { steps: 3 });
  // The drop zones only show once the drag has started
  const to = await target.boundingBox();
  await page.mouse.move(to.x + to.width / 2, to.y + to.height / 2, { steps: 8 });
  await page.mouse.up();
}

// The menu ignores taps in the 400 ms after it opens (spec 001 §10)
async function openMenu(page) {
  await page.locator("#menu-button").click();
  await page.waitForTimeout(450);
}

const trayItems = (page) => page.locator("#tray-list .tray-item");
const slot = (page, n) => page.locator(".slot").nth(n);
const filled = (page) => page.locator(".slot .card");

// Binder as stored in IndexedDB: writes end after the view is updated
const stored = (page) =>
  page.evaluate(
    () =>
      new Promise((resolve) => {
        indexedDB.open("holodex").onsuccess = ({ target: { result: db } }) => {
          db.transaction("binder").objectStore("binder").get("main").onsuccess = ({ target }) =>
            resolve({
              tray: target.result?.tray.length ?? 0,
              cards: target.result?.pages.flat().filter(Boolean).length ?? 0,
            });
        };
      }),
  );

test("captures fill the binder", async ({ page }) => {
  await page.goto("./");
  await expect(page.locator(".page")).toHaveCount(2);

  // Quick: straight into the first empty slot, no screen
  await page.locator("#input-quick").setInputFiles(await photo(page, "card"));
  await expect(slot(page, 0).locator(".card")).toHaveCount(1, { timeout: 60_000 });
  await expect(page.locator("#toast")).toContainText("Card filed on page 1");

  // Several cards on a quick capture: the one in the middle (green art), not the first found
  await page.locator("#input-quick").setInputFiles(await photo(page, "three"));
  await expect(filled(page)).toHaveCount(2, { timeout: 60_000 });
  const art = await slot(page, 1)
    .locator("img")
    .evaluate((img) => {
      const canvas = document.createElement("canvas");
      [canvas.width, canvas.height] = [img.naturalWidth, img.naturalHeight];
      const ctx = canvas.getContext("2d");
      ctx.drawImage(img, 0, 0);
      return [...ctx.getImageData(img.naturalWidth / 2, img.naturalHeight * 0.3, 1, 1).data];
    });
  expect(art[1]).toBeGreaterThan(art[0] + 40);
  expect(art[1]).toBeGreaterThan(art[2] + 40);
  await dragTo(page, slot(page, 1).locator(".card"), page.locator(".drop-zone.to-trash"));
  await expect(filled(page)).toHaveCount(1);

  // Quick with nothing to detect: falls back to the advanced crop
  await page.locator("#input-quick").setInputFiles(await photo(page, "blank"));
  await page.getByRole("button", { name: "Crop", exact: true }).click();
  await page.getByRole("button", { name: "File the card" }).click();
  await expect(slot(page, 1).locator(".card")).toHaveCount(1);

  // EXIF orientation applied: the 1600 × 1200 photo shows upright
  await page.locator("#input-advanced").setInputFiles(rotatedByExif(await photo(page, "card")));
  await expect(page.locator(".scan-figure canvas")).toHaveJSProperty("width", 1200, { timeout: 60_000 });
  await page.getByRole("button", { name: "Cancel" }).click();

  // Advanced
  await page.locator("#input-advanced").setInputFiles(await photo(page, "card"));
  await page.getByRole("button", { name: "Crop", exact: true }).click();
  await page.getByRole("button", { name: "Rotate" }).click();
  await page.getByRole("button", { name: "File the card" }).click();
  await expect(slot(page, 2).locator(".card")).toHaveCount(1);

  // Several cards: an aligned page, then scattered cards
  await page.locator("#input-multi").setInputFiles(await photo(page, "page"));
  await page.getByRole("button", { name: "File 9 cards" }).click();
  await expect(filled(page)).toHaveCount(12);
  await page.locator("#input-multi").setInputFiles(await photo(page, "scattered"));
  await page.locator(".cell").first().click();
  await page.getByRole("button", { name: "File 3 cards" }).click();
  await expect(page.locator("#page-label")).toHaveText("Pages 1–2 / 4");
  await page.locator("#next-page").click();
  await expect(page.locator("#page-label")).toHaveText("Pages 3–4 / 4");
  await page.locator("#prev-page").click();
  await expect(page.locator("#page-label")).toHaveText("Pages 1–2 / 4");
  await expect(filled(page)).toHaveCount(15);

  // Several cards, none found
  await page.locator("#input-multi").setInputFiles(await photo(page, "blank"));
  await expect(page.locator("#toast")).toContainText("No card found");
  await expect.poll(() => stored(page)).toEqual({ tray: 0, cards: 15 });
});

test("empty slots, gestures and PDF round trip", async ({ page }) => {
  await page.goto("./");
  for (let i = 0; i < 2; i++) {
    await page.locator("#input-quick").setInputFiles(await photo(page, "card"));
    await expect(filled(page)).toHaveCount(i + 1, { timeout: 60_000 });
  }

  // Binder → tray, then an empty slot takes it back from the tray
  await dragTo(page, slot(page, 1).locator(".card"), page.locator(".drop-zone.to-tray"));
  await expect(trayItems(page)).toHaveCount(1);
  await expect(page.locator("#tray-badge")).toHaveText("1");
  await page.locator("#tray-toggle").click();
  await expect(page.locator("#tray-list")).toBeHidden();
  await page.locator("#tray-toggle").click();
  await slot(page, 5).click();
  await page.locator("#slot-menu .slot-tray-card").click();
  await expect(slot(page, 5).locator(".card")).toHaveCount(1);
  await expect(trayItems(page)).toHaveCount(0);

  // An empty slot captures into itself
  await slot(page, 7).click();
  const chooser = page.waitForEvent("filechooser");
  await page.locator('#slot-menu [data-capture="quick"]').click();
  await (await chooser).setFiles(await photo(page, "card"));
  await expect(slot(page, 7).locator(".card")).toHaveCount(1, { timeout: 60_000 });

  // Swap two binder cards
  const before = await slot(page, 0).locator(".card").getAttribute("data-card");
  await dragTo(page, slot(page, 0).locator(".card"), slot(page, 5));
  await expect(slot(page, 5).locator(".card")).toHaveAttribute("data-card", before);
  await expect(slot(page, 0).locator(".card")).toHaveCount(1);

  // Trash, then undo
  await dragTo(page, slot(page, 7).locator(".card"), page.locator(".drop-zone.to-trash"));
  await expect(filled(page)).toHaveCount(2);
  await page.getByRole("button", { name: "Undo" }).click();
  await expect(filled(page)).toHaveCount(3);
  await expect.poll(() => stored(page)).toEqual({ tray: 0, cards: 3 });

  // Survives a reload
  await page.reload();
  await expect(filled(page)).toHaveCount(3);

  // Export, reset, import
  await openMenu(page);
  const download = page.waitForEvent("download");
  await page.getByRole("button", { name: "Export to PDF" }).click();
  const pdf = await (await download).path();

  await openMenu(page);
  await page.getByRole("button", { name: "Reset the binder" }).click();
  await page.getByRole("button", { name: "Delete everything" }).click();
  await expect(filled(page)).toHaveCount(0);

  await page.locator("#input-pdf").setInputFiles(pdf);
  await expect(filled(page)).toHaveCount(3);

  // Import again: added after the current pages
  await page.locator("#input-pdf").setInputFiles(pdf);
  await page.getByRole("button", { name: "Add to this binder" }).click();
  await expect(page.locator("#page-label")).toHaveText("Pages 1–2 / 4");
  await expect(filled(page)).toHaveCount(6);
});
