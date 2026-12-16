# CLAUDE.md

Holodex: a digital binder for trading cards (Pokémon first, any 63 × 88 mm card). Static site, no
backend, everything runs in the browser. Design decisions live in `docs/specs/*.md` (001 MVP, 002 card
identification, 003 phone as remote scanner): read the relevant spec before changing a behaviour,
update it when a decision changes. Specs are written in French.

## KISS (Keep It Simple, Stupid)

Every feature is weighed by **what it brings against the technical debt it adds**: code to write and
maintain, dependencies, edge cases, platform quirks (iOS Safari, mobile memory), tests that cannot run
in CI, external services.

- **Warn before building anything costly.** When a feature, or one detail of it, costs much more than
  it brings, say so **before** implementing it, not after: rough cost (files, dependencies, unknowns),
  what makes it expensive, and a simpler alternative that covers most of the need. Then let Seb decide.
- This applies to specs too: when writing or reviewing one, point out the costly parts and propose
  the cheaper variant, or moving the feature to a later phase.
- Prefer the platform over code (native camera input, CSS, built-in APIs), and an existing proven
  library over a home-made one, unless the library's weight outweighs the need.
- No speculative generality: no abstraction, option or extension point for a need that is not in a
  validated spec.
- A dependency, a third-party service or a test that only runs by hand counts as debt and must be
  justified.
- When a cheaper option exists for a validated decision, mention it; don't silently implement the
  expensive one, and don't silently swap it for the cheap one either.

## Architecture

npm + Vite, plain JavaScript (ES modules, no TypeScript, no framework), same tooling as `~/Projects/xake`.

- `index.html`: the page (Vite root), static markup with `data-i18n*` attributes, inline SVG icons.
- `src/js/`:
  - `main.js`: app controller (rendering, gestures wiring, zoom, menu, PDF actions, boot).
  - `binder.js`: pure model `{ pages: [[id|null ×9]], tray: [id] }`: drop rules, trim, repair, append.
  - `storage.js`: IndexedDB `holodex` (stores `cards` and `binder`), one transaction per change; images
    stored as ArrayBuffer, handed out as Blob (spec 001 §3.2).
  - `dnd.js`: Pointer Events gestures: tap, long press (touch) or move (mouse) to drag, drop targets `data-drop`.
  - `scanner.js`: captures quick / advanced / multi (spec 001 §7): corner, review and selection screens, and
    the vision worker client. `binder.js` `fill()` files the new cards in the next empty slots.
  - `pdf.js`: export (A4, real size, attachments `holodex.json` + `cards/<id>.jpg`) and import (attachments only).
  - `i18n.js` (`en`/`fr`, plurals), `prefs.js` (localStorage `holodex:v1:prefs`, theme), `ui.js` (toast, busy, dialogs).
- `public/` (served as is, not hashed): `vision.worker.js` (classic worker) and `vision-core.js` (OpenCV
  algorithms, also loadable in Node), `sw.js` (network-first), manifest, icons. OpenCV.js is copied from
  `@techstark/opencv-js` to `opencv/` by `vite.config.js`.
- Deployment: GitHub Pages (from `main`) and the Docker image (`Dockerfile`, `docker/nginx.conf`, port 8000).
  CI `.github/workflows/release.yml`: lint, e2e, image tested then pushed to `ghcr.io/essembeh/holodex`, Pages.

## Commands

No global Node on this NixOS machine: `shell.nix` provides Node 24, nixpkgs' Playwright browsers and ffmpeg, loaded by
direnv (`.envrc`). From a shell without direnv: `nix-shell --run '…'`. `@playwright/test` stays pinned to the
nixpkgs Playwright version (1.64.1): the shell warns when they differ.

| Script | What |
| --- | --- |
| `npm run dev` | Vite dev server on `0.0.0.0:8000` |
| `npm run build` / `npm run preview` | build into `dist/` / serve it on port 8000 |
| `npm run lint` / `npm run format` | Prettier (width 120), check / fix |
| `npm test` | Playwright end-to-end test (scan, gestures, PDF round trip), Chromium + WebKit, on the built site |
| `npm run bench` | detection bench on the real photos of `captures/` (git-ignored, copyrighted), results in `captures/results/` |

`lint` and `test` are distinct gates, both must pass before a change is ready.

## Conventions

- Code, comments and README in English; specs in French. Comments of 1–2 lines, reasoning goes to the specs.
- Every user-facing string goes through `t()` with keys in **both** dictionaries of `src/js/i18n.js`.
- Bump the IndexedDB version (`storage.js`) or the PDF `FORMAT_VERSION` (`pdf.js`) only with a migration:
  users would lose their collection or their backups.
- Test photos and screenshots use **fake cards** drawn by the tests, never real card art (copyright).
- CSS styles icons through `button svg`, never a bare `svg` selector (the scanner overlays are SVG).
