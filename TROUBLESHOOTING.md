# Troubleshooting Guide

- **Direct Browser Feed Fetch Fails with CORS Error:** Standard browsers block cross-origin XML fetches to `pib.gov.in` or `thehindu.com`. Use **Sync News** to pull the GitHub Actions pre-collected `public/feed-index.json`, or deploy the included Cloudflare Worker (`worker/src/index.ts`).
- **HTTP 401 from NVIDIA API:** Your API key is invalid or mistyped. Re-enter a valid `nvapi-...` key in **AI Vault**. Civic Atlas Pro intentionally stops retrying 401 errors.
- **HTTP 403 / 404 for Selected Model:** Your free-tier account may not have access to that model ID or the model string changed. Use **Discover Models (/v1/models)** or enter a valid model ID manually.
- **HTTP 429 Rate Limit / Quota Exhausted:** Free-tier prototyping keys are throttled dynamically (typically ~40 RPM). The queue pauses cleanly as `Awaiting API quota` and resumes when you trigger processing after limits reset.
- **Telugu Characters in PDF:** The PDF engine renders Telugu blocks via HTML5 Canvas image embedding inside `jsPDF` so Telugu script stays crisp on iOS/macOS without requiring a multi-megabyte embedded font file.
