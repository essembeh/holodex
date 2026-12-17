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
    // One whole card (green art) between two cut by the edges of the photo: only the whole one is found
    if (kind === "cut") [-60, 800, 1660].forEach((x, i) => card(x, 600, 330, 461, 0.05, i * 120));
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

// Imports a photo from the command bar
async function shoot(page, file) {
  const chooser = page.waitForEvent("filechooser");
  await page.locator("#shoot-file").click();
  await (await chooser).setFiles(file);
}

// One card: the corner screen, then filed
async function fileOne(page, file) {
  await shoot(page, file);
  await page.getByRole("button", { name: "Confirm" }).click({ timeout: 60_000 });
}

const corners = (page) =>
  page
    .locator(".quad")
    .getAttribute("points")
    .then((points) => points.split(" ").map((p) => p.split(",").map(Number)));

// The tutorial covers the page on a first visit: seen already, except in its own test
test.beforeEach(async ({ page }, info) => {
  if (info.title.startsWith("tutorial")) return;
  await page.addInitScript(() => {
    const key = "holodex:v1:prefs";
    localStorage.setItem(key, JSON.stringify({ ...JSON.parse(localStorage.getItem(key) ?? "{}"), tutorial: true }));
  });
});

test("tutorial: shown once on the first visit, again from the menu", async ({ page }) => {
  await page.goto("./");
  const card = page.locator(".tour-card");
  await expect(card).toContainText("Welcome to Holodex");
  for (let i = 0; i < 3; i++) await card.locator(".tour-next").click();
  await expect(card).toContainText("Back up as a PDF");
  await expect(card.locator(".tour-count")).toHaveText("4 / 4");
  await card.locator(".tour-next").click();
  await expect(page.locator(".tour")).toHaveCount(0);
  await page.reload();
  await expect(page.locator("#page-label")).toBeVisible();
  await expect(page.locator(".tour")).toHaveCount(0);
  await openMenu(page);
  await page.locator('[data-action="tutorial"]').click();
  await expect(card).toContainText("Welcome to Holodex");
  await page.keyboard.press("Escape");
  await expect(page.locator(".tour")).toHaveCount(0);
});

test("captures fill the binder", async ({ page }) => {
  await page.goto("./");
  await expect(page.locator(".page")).toHaveCount(2);

  // One card: corners already on the card (not the default frame, 80 % of the height), then filed
  await shoot(page, await photo(page, "card"));
  await expect(page.locator(".quad")).toBeVisible({ timeout: 60_000 });
  for (const [, y] of await corners(page)) expect(Math.abs(y - 600)).toBeLessThan(400);
  // A corner moved, then Reset: back to the detected corners
  const detected = await corners(page);
  const reset = page.getByRole("button", { name: "Reset" });
  await expect(reset).toBeDisabled();
  const grip = await page.locator(".grip-hit").first().boundingBox();
  await page.mouse.move(grip.x + grip.width / 2, grip.y + grip.height / 2);
  await page.mouse.down();
  await page.mouse.move(grip.x + grip.width / 2 - 40, grip.y + grip.height / 2 - 30, { steps: 4 });
  await page.mouse.up();
  expect(await corners(page)).not.toEqual(detected);
  await reset.click();
  expect(await corners(page)).toEqual(detected);
  await expect(reset).toBeDisabled();
  await page.getByRole("button", { name: "Confirm" }).click();
  await expect(slot(page, 0).locator(".card")).toHaveCount(1);
  await expect(page.locator("#toast")).toContainText("Card filed on page 1");

  // Cards cut by the edges of the photo are left out: the corners go on the whole one (green art)
  await shoot(page, await photo(page, "cut"));
  await expect(page.locator(".quad")).toBeVisible({ timeout: 60_000 });
  for (const [x] of await corners(page)) expect(Math.abs(x - 800)).toBeLessThan(200);
  await page.getByRole("button", { name: "Confirm" }).click();
  await expect(filled(page)).toHaveCount(2);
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

  // Nothing to detect: the default frame, still filed
  await fileOne(page, await photo(page, "blank"));
  await expect(slot(page, 2).locator(".card")).toHaveCount(1);

  // EXIF orientation applied: the 1600 × 1200 photo shows upright
  await shoot(page, rotatedByExif(await photo(page, "card")));
  await expect(page.locator(".scan-figure canvas")).toHaveJSProperty("width", 1200, { timeout: 60_000 });
  await page.getByRole("button", { name: "Cancel" }).click();
  await expect(filled(page)).toHaveCount(3);

  // Several cards: an aligned page, then scattered cards, to pick from
  await shoot(page, await photo(page, "page"));
  await page.getByRole("button", { name: "File 9 cards" }).click({ timeout: 60_000 });
  await expect(filled(page)).toHaveCount(12);
  await shoot(page, await photo(page, "scattered"));
  await page.locator(".cell").first().click({ timeout: 60_000 });
  await page.getByRole("button", { name: "File 3 cards" }).click();
  await expect(page.locator("#page-label")).toHaveText("Pages 1–2 / 4");
  await page.locator("#next-page").click();
  await expect(page.locator("#page-label")).toHaveText("Pages 3–4 / 4");
  await page.locator("#prev-page").click();
  await expect(page.locator("#page-label")).toHaveText("Pages 1–2 / 4");
  // Go to page N with the slider under the page number, live; Escape closes it
  await page.locator("#page-label").click();
  await page.locator("#goto-range").fill("3");
  await expect(page.locator("#page-label")).toHaveText("Pages 3–4 / 4");
  await expect(page.locator("#goto-next")).toBeDisabled();
  await page.locator("#goto-prev").click();
  await expect(page.locator("#page-label")).toHaveText("Pages 1–2 / 4");
  await page.keyboard.press("Escape");
  await expect(page.locator("#goto")).toBeHidden();
  await expect(filled(page)).toHaveCount(15);
  await expect.poll(() => stored(page)).toEqual({ tray: 0, cards: 15 });
});

test("command bar: camera in the middle, file only without a camera", async ({ page }) => {
  await page.addInitScript(
    (fake) => (navigator.mediaDevices.enumerateDevices = async () => fake),
    [{ kind: "videoinput", deviceId: "", label: "" }],
  );
  await page.goto("./");
  await expect(page.locator("#shoot-camera")).toBeVisible();
  let chooser = page.waitForEvent("filechooser");
  await page.locator("#shoot-camera").click();
  expect(await (await chooser).element().getAttribute("id")).toBe("input-camera");
  chooser = page.waitForEvent("filechooser");
  await page.locator("#shoot-file").click();
  expect(await (await chooser).element().getAttribute("id")).toBe("input-file");

  // Without a camera: the import takes the middle, labelled. A new page: no device list to swap on a reload
  const other = await page.context().newPage();
  await other.addInitScript(() => (navigator.mediaDevices.enumerateDevices = async () => []));
  await other.goto("./");
  await expect(other.locator("#shoot-camera")).toBeHidden();
  await expect(other.locator("#shoot-file")).toContainText("Import a photo");
});

test("tray: a swipe down on the page opens it, a swipe up closes it", async ({ page }) => {
  // A finger: Playwright's mouse makes mouse pointer events, ignored by the swipe
  const swipe = (dy) =>
    page.locator("#binder-area").evaluate((area, dy) => {
      const at = (type, y) =>
        area.dispatchEvent(new PointerEvent(type, { pointerType: "touch", clientX: 200, clientY: y, bubbles: true }));
      at("pointerdown", 400);
      at("pointerup", 400 + dy);
    }, dy);
  await page.goto("./");
  // Closed on a first visit
  await expect(page.locator(".tray")).toBeHidden();
  await swipe(120);
  await expect(page.locator(".tray")).toBeVisible();
  await expect(page.locator("#tray-toggle")).toHaveAttribute("aria-pressed", "true");
  await page.reload();
  await expect(page.locator(".tray")).toBeVisible();
  await swipe(-120);
  await expect(page.locator(".tray")).toBeHidden();
});

test("zoom: next and previous go through the whole collection, the binder follows", async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 });
  await page.goto("./");
  await shoot(page, await photo(page, "page"));
  await page.locator(".scan-actions button.confirm").click({ timeout: 60_000 });
  await fileOne(page, await photo(page, "card"));
  await expect.poll(() => stored(page)).toEqual({ tray: 0, cards: 10 });
  // The last capture left the binder on page 2, where its card went
  await page.locator("#prev-page").click();
  await expect(page.locator("#page-label")).toContainText("1 /");
  await page.mouse.move(1, 1);
  await slot(page, 8).locator(".card").click();
  await expect(page.locator("#zoom-count")).toHaveText("Page 1 · 9 / 10");
  await page.locator("#zoom-next").click();
  await expect(page.locator("#zoom-count")).toHaveText("Page 2 · 10 / 10");
  await expect(page.locator("#zoom-next")).toBeHidden();
  await page.screenshot({ path: test.info().outputPath("zoom.png") });
  await page.locator("#zoom-close").click();
  await expect(page.locator("#page-label")).toContainText("2");
});

test("export in the installed app: shared from a fresh tap", async ({ page }) => {
  await page.addInitScript(() => {
    navigator.standalone = true;
    navigator.canShare = () => true;
    navigator.share = async ({ files }) => {
      // Like Safari: a share outside a user gesture is refused
      if (!navigator.userActivation.isActive) throw new DOMException("No user gesture", "NotAllowedError");
      window.shared = files[0].name;
    };
  });
  await page.goto("./");
  await fileOne(page, await photo(page, "card"));
  await expect(filled(page)).toHaveCount(1);
  await openMenu(page);
  await page.getByRole("button", { name: "Export to PDF" }).click();
  await expect(page.locator("#confirm")).toContainText("PDF ready", { timeout: 30_000 });
  await page.getByRole("button", { name: "Save the PDF" }).click();
  await expect.poll(() => page.evaluate(() => window.shared)).toMatch(/^holodex-.*\.pdf$/);
});

test("empty slots, gestures and PDF round trip", async ({ page }) => {
  // A computer without a camera
  await page.addInitScript(() => (navigator.mediaDevices.enumerateDevices = async () => []));
  await page.goto("./");
  for (let i = 0; i < 2; i++) {
    await fileOne(page, await photo(page, "card"));
    await expect(filled(page)).toHaveCount(i + 1);
  }

  // Binder → tray, then an empty slot takes it back from the tray
  await dragTo(page, slot(page, 1).locator(".card"), page.locator(".drop-zone.to-tray"));
  await expect(trayItems(page)).toHaveCount(1);
  await expect(page.locator("#tray-badge")).toHaveText("1");
  await expect(page.locator("#tray-list")).toBeHidden();
  await page.locator("#tray-toggle").click();
  await expect(page.locator("#tray-list")).toBeVisible();
  await slot(page, 5).click();
  await page.locator("#slot-menu .slot-tray-card").click();
  await expect(slot(page, 5).locator(".card")).toHaveCount(1);
  await expect(trayItems(page)).toHaveCount(0);

  // An empty slot captures into itself (no camera here: the file only)
  await slot(page, 7).click();
  await expect(page.locator('#slot-menu [data-source="camera"]')).toBeHidden();
  const chooser = page.waitForEvent("filechooser");
  await page.locator('#slot-menu [data-source="file"]').click();
  await (await chooser).setFiles(await photo(page, "card"));
  await page.getByRole("button", { name: "Confirm" }).click({ timeout: 60_000 });
  await expect(slot(page, 7).locator(".card")).toHaveCount(1);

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
  // A reset starts like a first visit: the tutorial again
  await expect(page.locator(".tour-card")).toContainText("Welcome to Holodex");
  await page.locator(".tour-skip").click();

  await page.locator("#input-pdf").setInputFiles(pdf);
  await expect(filled(page)).toHaveCount(3);

  // Import again: added after the current pages
  await page.locator("#input-pdf").setInputFiles(pdf);
  await page.getByRole("button", { name: "Add to this binder" }).click();
  await expect(page.locator("#page-label")).toHaveText("Pages 1–2 / 4");
  await expect(filled(page)).toHaveCount(6);
});
