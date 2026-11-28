# Civic Atlas Pro — Feature Matrix & Competitive Benchmark

This matrix benchmarks the core capabilities of leading RSS aggregators, AI research assistants, and UPSC/APPSC preparation portals, mapping each to its original Civic Atlas Pro implementation, dependencies, feasibility, and operating cost.

## 1. Competitive Capability Benchmark & Implementation Plan

| Capability Domain | Reference Platforms | Civic Atlas Pro Original Implementation | Primary Dependencies | Feasibility | Cost |
|---|---|---|---|---|---|
| Multi-format RSS/Atom/JSON aggregation & OPML | Feedly, Inoreader, FreshRSS, Miniflux, NetNewsWire, Reeder | Native XML/JSON Feed parser, HTML `<link rel="alternate">` discovery, OPML 2.0 import/export, ETag/Last-Modified conditional requests | Browser `DOMParser`, `fetch`, Cloudflare Worker Relay | High | \$0 |
| Multi-source event clustering & media diversity | Google News, Ground News, NewsBlur | Hybrid clustering (canonical URL, normalized title Jaccard, entity overlap, date window, syndication detection) showing all contributing publishers | Custom TypeScript clustering engine | High | \$0 |
| Clean article reader, highlights & annotations | Readwise Reader, Reeder | Mozilla Readability + DOMPurify extraction, extraction quality badge (`Full`, `Partial`, `RSS Excerpt`, `Metadata Only`, `Paywalled`, `Blocked`), inline highlights & notes | `@mozilla/readability`, `dompurify` | High | \$0 |
| Source-grounded AI research & citations | Perplexity, NotebookLM | Retrieval-augmented pipeline before LLM calls; source-indexed context; strict URL validation rejecting hallucinated links; multi-article synthesis chat | User-supplied NVIDIA NIM API (`integrate.api.nvidia.com/v1`), MiniSearch | High | \$0 (User free-tier NVIDIA key) |
| UPSC Prelims & Mains structured analysis | Vision IAS, Drishti IAS, InsightsIAS, ForumIAS, IASbaba, NEXT IAS, Vajiram & Ravi, Rau's IAS, Shankar IAS, Civilsdaily, GKToday | 47-section adaptive Master Editorial Format (relevant sections only), GS I–IV + Prelims + Essay syllabus mapping, 150w & 250w Mains model answers, elimination traps | NVIDIA NIM model routing + local syllabus taxonomy | High | \$0 |
| Andhra Pradesh (APPSC Group 1) module | APPSC prep portals | Standalone AP module aligned to APPSC Prelims (Paper I/II) & Mains (5 merit papers + qualifying Telugu/English), 17 AP topic trackers, English + Telugu side-by-side translation | NVIDIA NIM multilingual routing + Unicode/Telugu Noto support | High | \$0 |
| PYQ linking, MCQs & spaced repetition | InsightsIAS, ForumIAS, StudyIQ | Verified PYQ repository (strictly separated from AI practice MCQs), SM-2 spaced repetition flashcards, mistake notebook, extreme-word trap detector, timed negative-marking quizzes | Dexie.js IndexedDB + SM-2 scheduler | High | \$0 |
| Offline-first iOS PWA & exports | Readwise Reader, NetNewsWire | Installable Safari A2HS PWA, Workbox app-shell caching, Dexie IndexedDB persistence, A4 PDF (`jsPDF`), real `.docx` (`docx`), Markdown, Apple Share Sheet + Shortcut | `vite-plugin-pwa`, `jspdf`, `docx`, Web Share API | High (with iOS Safari storage caveats) | \$0 |
| Automated 6-hour public ingestion | FreshRSS, Miniflux | GitHub Actions cron (`30 0,6,12,18 * * *` UTC = 06:00, 12:00, 18:00, 00:00 IST) publishing static JSON feed index; client syncs & runs AI when unlocked | GitHub Actions (unlimited public repo minutes) + GitHub Pages | High | \$0 |

## 2. Dependency & License Audit

All runtime dependencies use permissive open-source licenses compatible with zero-cost distribution:
- `react`, `react-dom` (MIT)
- `dexie` (Apache-2.0)
- `zod` (MIT)
- `minisearch` (MIT)
- `@mozilla/readability` (Apache-2.0)
- `dompurify` (Apache-2.0 / MPL-2.0)
- `jspdf` (MIT)
- `docx` (MIT)
- `lucide-react` (ISC)
- `vite-plugin-pwa` / `workbox-window` (MIT)
