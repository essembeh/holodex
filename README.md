# Holodex

[![Build & Tests](https://github.com/essembeh/holodex/actions/workflows/release.yml/badge.svg)](https://github.com/essembeh/holodex/actions/workflows/release.yml)

**👉 Use it now: [essembeh.github.io/holodex](https://essembeh.github.io/holodex/)**: nothing to install, open it on
your phone and add it to the home screen.

> **TL;DR** A digital binder for your trading cards: snap a card with your phone and it lands in the
> next empty pocket, capture several cards at once, reorganise by drag and drop, export the binder as
> a printable PDF. Runs in the browser, installs on a phone home screen, stores nothing on any server.

Made for Pokémon cards, works with any 63 × 88 mm trading card.

<p align="center">
  <img src="docs/screenshots/desktop.png" alt="Holodex on a computer: two binder pages side by side, the tray on top" width="68%">
  &nbsp;
  <img src="docs/screenshots/mobile.png" alt="Holodex on a phone: one binder page, the shutter at the bottom" width="26%">
</p>

## 🔒 Privacy

- **Nothing leaves your device**: card detection runs in your browser (OpenCV.js), the cards stay in
  its IndexedDB storage. Export a PDF to keep a backup or move your binder to another device.
- **No account, no cookies, no analytics, no third-party request**: a static site, every file served
  by the instance itself.

## Features

- **Binder** of 9-pocket pages: two pages side by side on a computer, one on a phone. A new empty page
  always waits at the end.
- **Capture** from the camera or a photo file: every card wholly on the photo is found, one card, a binder
  page or cards laid on a table; a card cut by the edge of the photo is left out. One card: its corners are
  placed for you to check; several: pick the ones to keep. The perspective is straightened, colours and
  contrast corrected, and the cards land in the next empty pockets from the page shown. Shoot upright, out of
  the sleeve, in soft light, without flash.
- **Tap an empty pocket** to capture straight into it, or to fill it with a card from the tray.
- **Drag and drop** (long press on a touch screen) between two pockets to swap them, to the **tray** to
  move a card to another page, or to the bin (with undo).
- **Tap a card** to see it full screen.
- **PDF export**: one A4 page per binder page, cards at real size, printable at 100 %. The PDF carries
  the whole binder: **import it** back to start a new binder or add its pages to the current one.
- **English and French**, light and dark themes.

## Install

Nothing to install: the official instance is **[essembeh.github.io/holodex](https://essembeh.github.io/holodex/)**,
deployed from `main`. On a phone, add it to the home screen to use it as an app (offline included).

To host your own instance: the site is static, build it and serve `dist/` with any web server, under any path.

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
| `npm run bench` | card detection on your own photos in `captures/` (git-ignored), results in `captures/results/` |

On NixOS, `shell.nix` (loaded by direnv) provides Node, the Playwright browsers and ffmpeg.

Design decisions are in [`docs/specs/`](docs/specs) (in French).

## Continuous integration and deployment

[`.github/workflows/release.yml`](.github/workflows/release.yml) runs on every push:

| Job | What | When |
| --- | --- | --- |
| **Formatting** | `npm run lint` (Prettier) | every push |
| **End-to-end test** | `npm test` in Chromium and WebKit, on the built site; the Playwright report is kept 7 days on failure | every push |
| **Build docker image** | builds the image, checks it serves the right headers, pushes it to `ghcr.io/essembeh/holodex` (tag per branch, `latest` for `main`) | after the two gates |
| **Delete untagged images** | removes the images no tag points to any more | after the image |
| **Deploy on GitHub Pages** | `npm run build`, then publishes `dist/` to [essembeh.github.io/holodex](https://essembeh.github.io/holodex/) | `main` only, after the two gates |

A push on `main` that passes lint and tests is live a few minutes later. Every action is pinned to a commit.

One-time setup of the repository:

- **Settings → Pages → Source: GitHub Actions**.
- After the first image push, in the `holodex` package settings: give this repository the **Admin** role
  (needed to delete untagged images).

## Licence

GPL-3.0-or-later. Bundles [OpenCV.js](https://opencv.org) (Apache-2.0) and
[pdf-lib](https://pdf-lib.js.org) (MIT).
