# Civic Atlas Pro — Verification & Test Report

**Date:** 2026-11-28  
**Environment:** macOS (Apple Silicon), Node `v22.22.3`, npm `10.9.8`

## 1. Typechecking & Production Build

| Check | Command | Outcome | Observed Output |
|---|---|---|---|
| App TypeScript | `npm run typecheck` (`tsc --noEmit`) | **PASS** | 0 errors |
| Cloudflare Worker TypeScript | `npx tsc -p worker/tsconfig.json` | **PASS** | 0 errors |
| Production PWA Build | `npm run build` (`tsc -b && vite build`) | **PASS** | Built in `415ms`; generated `dist/manifest.webmanifest`, `dist/sw.js`, `17` precached entries (`1703.52 KiB`) |

## 2. Live Public Feed Ingestion Verification

| Check | Command | Outcome | Observed Output |
|---|---|---|---|
| 6-Hour Public Collector | `node scripts/collect-feeds.mjs` | **PASS** | Collected `140` unique items from `12/12` live feeds into `public/feed-index.json` (PIB English, PIB Telugu, RBI Press/Publications, SEBI, The Hindu National/Editorial/AP, Indian Express Explained, Down To Earth, LiveLaw, Google News AP Pack) |

## 3. Unit & Integration Tests (`npm test` — Vitest v5.1.2)

- **Result:** **4 test files passed, 15/15 tests passed** (`982ms`)
- `tests/unit/feedsAndClustering.test.ts` (7 tests): RSS 2.0/Atom/JSON Feed parsing, UTM parameter stripping, broken/empty feed rejection, invalid future/pre-1995 date sanitization, OPML 2.0 import/export, HTML `<link rel="alternate">` discovery, DOMPurify XSS/script/event/javascript-URL removal, Readability extraction, hybrid event clustering, PTI syndication detection, and Andhra Pradesh topic classification.
- `tests/unit/securityAndNvidia.test.ts` (4 tests): AES-GCM + PBKDF2-SHA-256 unique IV/salt encryption, wrong passphrase rejection, zero plaintext key in `localStorage`/`sessionStorage`, Cloudflare Worker SSRF blocking (`127.0.0.1`, `169.254.169.254`, `10.0.0.5`, `192.168.1.1`, `localhost`, `::1`, `http://`, `:8443`, unallowlisted hosts), NVIDIA HTTP `401` no-retry & `429` pause behavior (mocked HTTP responses), malformed AI JSON rejection, and citation URL hallucination stripping.
- `tests/unit/exportsAndRevision.test.ts` (3 tests): SM-2 spaced repetition progression & lapse reset, timed UPSC quiz `+2 / -1/3` negative-marking scoring & weak-topic detection, extreme-word cue detection (`only`), real A4 PDF header (`%PDF-`) generation, real `.docx` OOXML ZIP (`PK` + `word/document.xml`) validation, Markdown generation, and Apple Shortcut URL construction.
- `tests/integration/dbAndPipeline.test.ts` (1 test): Dexie IndexedDB 29-store initialization, encrypted backup export & merge restore round-trip, initial source/PYQ seeding, manual article capture + clustering, and MiniSearch offline full-text search.

## 4. End-to-End Browser & Mobile Viewport Tests (`npx playwright test`)

- **Result:** **2/2 passed (`9.8s`)**
  1. `iphone-16-pro-max` (Playwright **WebKit 27.2**, `430×932`, touch & mobile emulation): **PASS** (`1.5s`)
  2. `desktop-chromium` (Playwright **Chromium**, Desktop viewport): **PASS** (`2.0s`)
- **Verified Flows:** Initial `feed-index.json` load, zero horizontal overflow at `430px` iPhone 16 Pro Max width, 5-tab navigation (`Today`, `AP`, `Research`, `Revision`, `Library`), manual article ingestion & clustering, Verified PYQ separation banner, offline MiniSearch lookup, encrypted AI Vault key save with zero `localStorage`/`sessionStorage` leakage, Master Editorial Reader modal with A4 PDF & Word `.docx` buttons, offline banner toggle, and zero uncaught `pageerror` exceptions.

## 5. Testing Boundaries (Honest Disclosure)
- Mobile layout was verified via **Playwright WebKit `430×932` browser emulation**, not on a physical iPhone 16 Pro Max hardware device.
- NVIDIA NIM error handling (`401`/`429`) was verified using mocked `fetch` responses; live NVIDIA NIM inference requires a user-provided `nvapi-...` key.
