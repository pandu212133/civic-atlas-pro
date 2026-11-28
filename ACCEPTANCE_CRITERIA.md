# Civic Atlas Pro — Acceptance Criteria

1. **Zero Cost & Zero Mandatory Accounts:** Runs fully client-side with optional free GitHub Pages/Actions and Cloudflare Workers; no paid services or logins required.
2. **Client-Side Encrypted Vault:** NVIDIA API key encrypted with PBKDF2-SHA-256 + AES-GCM with unique random IV/salt; zero plaintext storage in `localStorage`, `sessionStorage`, logs, exports, or repo.
3. **Resilient News Ingestion:** Parses RSS 2.0, RSS 1.0, Atom, JSON Feed, Google News RSS, OPML, GDELT, Crossref, OpenAlex, and user-pasted URLs/text; handles broken/empty/malformed feeds gracefully with honest health telemetry.
4. **Honest AI Processing & Grounding:** Always-on queue respects lock/offline/quota states; never fabricates URLs, PYQs, or official statistics; validates AI citations against retrieved evidence; stops cleanly on quota exhaustion.
5. **Authentic UPSC & APPSC Depth:** Separate UPSC and APPSC relevance scores (not probability claims); official syllabus mapping; standalone Andhra Pradesh module with 17 topic trackers and English/Telugu side-by-side reading; verified PYQs strictly separated from AI MCQs.
6. **Real Document Exports:** Generates multi-page A4 PDFs, valid `.docx` OOXML files (verified programmatically), Markdown, plain text, and Apple Share Sheet / Apple Shortcut integration.
7. **iPhone 16 Pro Max Ready PWA:** Installable via Safari Add to Home Screen, safe-area compliant, OLED-friendly, one-handed 5-tab navigation, offline reading/search/quiz support.
8. **Verified Quality:** Production Vite build succeeds with zero TypeScript errors; Vitest unit/integration tests and Playwright E2E tests (including mobile 430×932 viewport) execute and pass honestly.
