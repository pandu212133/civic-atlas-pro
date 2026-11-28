# Civic Atlas Pro — 10-Iteration Implementation Plan

| Iteration | Focus Area | Deliverables & Verification Gate |
|---|---|---|
| **1** | Architecture & App Foundation | Vite + React + TS + Tailwind v4 setup, Dexie 28-table schema & migrations, iPhone 16 Pro Max responsive shell, OLED/Dark/Light themes, Zod schemas. Verify: `tsc --noEmit`, schema unit tests. |
| **2** | RSS & Official News Acquisition | Verified Source Registry (curated India/AP/Global/Govt feeds), RSS 2.0/1.0/Atom/JSON Feed/Google News/OPML adapters, ETag/Last-Modified, source health telemetry. Verify: parser unit tests on real & malformed feeds. |
| **3** | Extraction, Deduplication & Clustering | Readability + DOMPurify extraction, quality classifier, GDELT/Crossref/OpenAlex adapters, canonical/title/entity hybrid event clustering, syndication detection. Verify: clustering & XSS sanitization tests. |
| **4** | NVIDIA API Engine & Encrypted Vault | PBKDF2 + AES-GCM Web Crypto vault, auto-lock, `/v1/models` discovery + manual ID fallback, multi-model routing, 400/401/403/404/429/5xx handling, backoff & cancellation. Verify: crypto round-trip & API error tests. |
| **5** | Retrieval, Deep Analysis & Verification | RAG evidence retrieval pipeline, prompt-injection delimiters, 47-section Master Editorial generator, citation URL verification guard, always-on processing queue. Verify: citation validator & malformed JSON recovery tests. |
| **6** | UPSC & APPSC Group 1 Modules | Official UPSC Prelims/Mains GS1-4 + Essay syllabus engine, standalone APPSC Group 1 module with 17 AP trackers, English + Telugu side-by-side reader, 0–100 dual scoring. Verify: syllabus mapping & AP scoring tests. |
| **7** | PYQs, MCQs & Revision Engine | Verified PYQ store + import, AI MCQ generator (statement/pair/assertion-reason/map/chronology), extreme-word trap highlighter, SM-2 flashcards, timed quiz with negative marking. Verify: SM-2 & negative-marking scoring tests. |
| **8** | Knowledge Management & Export Engines | MiniSearch offline FTS, highlights, notes, bookmarks, collections, schemes/constitutional/places/reports/personalities DBs, A4 PDF (`jsPDF`), real `.docx` (`docx`), Markdown, Apple Share Sheet & Shortcut docs. Verify: DOCX ZIP/OOXML & PDF generation tests. |
| **9** | PWA Optimization, Relay & 6-Hour Scheduler | Workbox PWA manifest + icons + offline shell, Cloudflare Worker relay with SSRF allowlist, GitHub Actions 6-hour collector script & workflow. Verify: Worker SSRF unit tests & collector validation. |
| **10** | Consolidation, Accessibility & Regression | Production build, full Vitest suite, Playwright E2E suite on desktop + iPhone 16 Pro Max (`430×932`) viewport, complete documentation suite (`README`, setup guides, `TEST_REPORT`, `KNOWN_LIMITATIONS`). |
