# Changelog

## v1.0.0 (2026-11-28)
- Initial production release of **Civic Atlas Pro**.
- Implemented 29-store Dexie.js IndexedDB engine with schema v1->v2 migration, encrypted backup export, and merge/replace restore.
- Implemented universal RSS 2.0/1.0/Atom/JSON Feed/Google News/OPML ingestion engine + verified 45+ live-tested sources & query packs + Crossref/OpenAlex/GDELT adapters.
- Implemented Readability + DOMPurify extraction, extraction quality classification, hybrid clustering, and syndication detection.
- Implemented PBKDF2-SHA-256 + AES-GCM Web Crypto vault and NVIDIA NIM `/v1/models` + `/v1/chat/completions` client with model routing, 401/429 handling, and citation URL guard.
- Implemented standalone Andhra Pradesh (APPSC Group 1) module with 17 topic trackers and English/Telugu side-by-side reader.
- Implemented Verified PYQ database (strictly separated from AI MCQs), SM-2 flashcards, timed negative-marking quizzes, MiniSearch offline FTS, 20 compilation types, A4 PDF, real `.docx`, Markdown, and Apple Notes Share/Shortcut integration.
- Implemented SSRF-hardened Cloudflare Worker relay and 6-hour GitHub Actions public feed collector.
