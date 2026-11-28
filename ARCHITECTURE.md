# Civic Atlas Pro — System Architecture

## 1. Architectural Overview

Civic Atlas Pro is a **local-first, zero-backend-cost Progressive Web Application** designed specifically for iPhone 16 Pro Max (iOS Safari Add to Home Screen), iPadOS, macOS Safari, and desktop browsers.

```
┌─────────────────────────────────────────────────────────────────────────┐
│                   GitHub Actions 6-Hour Public Collector                │
│  Cron: 30 0,6,12,18 * * * (06:00, 12:00, 18:00, 00:00 IST)             │
│  Fetches verified public RSS/Atom/APIs -> Deduplicates -> public/feed-  │
│  index.json (NO private keys, NO user notes, NO bypassed paywalls)      │
└───────────────────────────────┬─────────────────────────────────────────┘
                                │ Static HTTPS JSON
                                ▼
┌─────────────────────────────────────────────────────────────────────────┐
│               Civic Atlas Pro PWA (React + TypeScript + Vite)           │
│  ┌──────────────┐  ┌──────────────────┐  ┌───────────────────────────┐  │
│  │ Workbox SW   │  │ Dexie IndexedDB  │  │ Web Crypto API Vault      │  │
│  │ App Shell +  │  │ 28 Structured    │  │ PBKDF2-SHA256 + AES-GCM   │  │
│  │ Offline Read │  │ Object Stores    │  │ (Memory-only unlocked key)│  │
│  └──────────────┘  └──────────────────┘  └───────────────────────────┘  │
│  ┌──────────────┐  ┌──────────────────┐  ┌───────────────────────────┐  │
│  │ Ingestion &  │  │ Hybrid Event     │  │ RAG & Verification Engine │  │
│  │ Readability  │  │ Clustering +     │  │ Multi-model NVIDIA NIM    │  │
│  │ + DOMPurify  │  │ MiniSearch FTS   │  │ + Citation URL Guard      │  │
│  └──────────────┘  └──────────────────┘  └─────────────┬─────────────┘  │
│  ┌─────────────────────────────────────────────────────┼─────────────┐  │
│  │ Export Engines: jsPDF (A4 + Telugu) | docx (.docx)  │ Web Share   │  │
│  └─────────────────────────────────────────────────────┼─────────────┘  │
└────────────────────────────────────────────────────────┼────────────────┘
                                                         │ HTTPS (CORS Relay if needed)
                                                         ▼
┌─────────────────────────────────────────────────────────────────────────┐
│          Restricted Cloudflare Worker Relay (Optional Free Tier)        │
│  • Strict destination domain allowlist + private/loopback IP block      │
│  • Zero credential logging or persistence                               │
│  • Relays RSS/allowed extraction & NVIDIA API calls when CORS blocked   │
└───────────────────────────────────────┬─────────────────────────────────┘
                                        │
                                        ▼
                       https://integrate.api.nvidia.com/v1
```

## 2. Technology Stack (Pinned in `package.json`)

- **UI Framework:** React 19 + TypeScript 5.x + Vite 8 + Tailwind CSS 4
- **Local Database:** IndexedDB via Dexie.js 4.x (28 object stores, transactional writes, schema versioning, backup/restore)
- **Cryptography:** Native Browser Web Crypto API (`PBKDF2` with SHA-256, `AES-GCM` 256-bit)
- **Validation:** Zod 4.x runtime validation for AI outputs, RSS feeds, backups, and settings
- **Full-Text Search:** MiniSearch 7.x local inverted index (zero AI tokens required)
- **Article Extraction & Sanitization:** `@mozilla/readability` + `dompurify`
- **PWA & Offline:** `vite-plugin-pwa` + `workbox-window` with `manifest.webmanifest`
- **Document Exports:** `jspdf` (A4 paginated PDF) + `docx` (authentic OOXML Word documents)
- **Testing:** Vitest (unit & integration) + Playwright (E2E & iPhone 16 Pro Max viewport simulation)

## 3. Data Flow & Always-On Processing State Machine

Every discovered article moves deterministically through visible states:
`Discovered` → `Extracting` → `AI screening` → `Researching` → `Analyzing` → `Verifying` → `Ready` (or `Partial evidence` / `Failed` / `Awaiting API quota` / `Awaiting vault unlock`).

When the app is offline, the vault is locked, or NVIDIA quota/rate limits are hit, items remain safely queued in IndexedDB (`aiProcessingJobs`) and never get mislabeled as analyzed.

## 4. iPhone 16 Pro Max (430×932 CSS px) Ergonomic Design

- Native safe-area inset handling (`env(safe-area-inset-top)`, `env(safe-area-inset-bottom)` for Dynamic Island and Home Indicator).
- Thumb-reachable 5-tab bottom navigation (`Today`, `Andhra Pradesh`, `Research`, `Revision`, `Library`) + compact More drawer for Sources, AI Vault, Compilations, PYQs, and Settings.
- Light, Dark, and OLED True-Black (`#000000`) themes with Dynamic Type scaling and `prefers-reduced-motion` support.
