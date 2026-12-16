# Holodex

> **TL;DR** A digital binder for your trading cards: snap a card with your phone and it lands in the
> next empty pocket, capture several cards at once, reorganise by drag and drop, export the binder as
> a printable PDF. Runs in the browser, installs on a phone home screen, stores nothing on any server.

Made for Pokémon cards, works with any 63 × 88 mm trading card.

## 🔒 Privacy

- **Nothing leaves your device**: card detection runs in your browser (OpenCV.js), the cards stay in
  its IndexedDB storage. Export a PDF to keep a backup or move your binder to another device.
- **No account, no cookies, no analytics, no third-party request**: a static site, every file served
  by the instance itself.

## Features

- **Binder** of 9-pocket pages: two pages side by side on a computer, one on a phone. A new empty page
  always waits at the end.
- **Capture a card** from the camera or a photo file: its edges are detected, the corners placed on the card
  in the middle of the photo for you to check, then the perspective is straightened, colours and contrast
  corrected, and the card lands in the next empty pocket from the page shown. Shoot it upright, out of its
  sleeve, in soft light, without flash.
- **Several cards** on one photo, aligned in a page or scattered on a table: each card is detected, pick
  the ones to keep.
- **Tap an empty pocket** to capture straight into it, or to fill it with a card from the tray.
- **Drag and drop** (long press on a touch screen) between two pockets to swap them, to the **tray** to
  move a card to another page, or to the bin (with undo).
- **Tap a card** to see it full screen.
- **PDF export**: one A4 page per binder page, cards at real size, printable at 100 %. The PDF carries
  the whole binder: **import it** back to start a new binder or add its pages to the current one.
- **English and French**, light and dark themes.

## Install

The site is static: build it and serve `dist/` with any web server, under any path.

```sh
npm ci
npm run build
```

Or run the Docker image (nginx, non-root, port 8000):

```sh
docker run -p 8000:8000 ghcr.io/essembeh/holodex:latest
```

The camera and the installable app need HTTPS (or `localhost`).

## Development

| Script | What |
| --- | --- |
| `npm run dev` | Vite dev server on port 8000 |
| `npm run build` / `npm run preview` | build into `dist/` / serve it on port 8000 |
| `npm run lint` / `npm run format` | Prettier, check / fix |
| `npm test` | Playwright end-to-end test, Chromium and WebKit |

Design decisions are in [`docs/specs/`](docs/specs) (in French).

## Licence

GPL-3.0-or-later. Bundles [OpenCV.js](https://opencv.org) (Apache-2.0) and
[pdf-lib](https://pdf-lib.js.org) (MIT).
