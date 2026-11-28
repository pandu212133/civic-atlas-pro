# Civic Atlas Pro — Free-Tier Limits & Resource Governance

Civic Atlas Pro targets **\$0/month** operating cost across hosting, scheduled collection, optional relay, and AI inference.

## 1. Infrastructure Free-Tier Boundaries

| Component | Provider | Verified Free-Tier Limit | Civic Atlas Pro Safeguard |
|---|---|---|---|
| Static PWA Hosting | GitHub Pages / Cloudflare Pages | 100 GB bandwidth/mo (GitHub Pages soft limit), unlimited static requests (Cloudflare Pages) | Lightweight Vite bundle, Workbox local caching, delta feed sync |
| 6-Hour News Collector | GitHub Actions | Unlimited free minutes on **public** repositories; 2,000 Linux min/mo on private repos; 500 MB artifacts | Runs every 6h (`30 0,6,12,18 * * *` UTC), ~1–2 min/run, strict per-domain concurrency & 250-item cap |
| CORS & Extraction Relay | Cloudflare Workers (Free) | 100,000 requests/day, 10 ms CPU time/request, 128 MB RAM, 50 subrequests/invocation | Only used when direct fetch fails CORS; no heavy HTML parsing on worker |
| AI Inference | NVIDIA NIM (`integrate.api.nvidia.com/v1`) | Prototyping free tier (no credit card); dynamic throttling (~40 RPM typical on common models; varies by model/load) | Client rate limiter, exponential backoff on 429, daily token/analysis caps, hash-based result caching |
| Discovery APIs | GDELT / Crossref / OpenAlex | GDELT ~1 req/5s; Crossref Polite ~3–10 req/s; OpenAlex 10 req/s keyless | Sequential/throttled queries only during targeted evidence retrieval |
| Local Device Storage | iOS Safari / Desktop IndexedDB | Dynamic disk-proportionate quota on iOS; subject to eviction if unused | Configurable retention window (default 60 days for raw articles), `navigator.storage.persist()` request, encrypted backup reminders |

## 2. Configurable Client Quotas (`usageQuotas` & `preferences`)

Users can adjust all limits in **Settings → Resource Budgets**:
- **Max articles ingested per cycle:** Default `150`
- **Source fetch concurrency:** Default `3` parallel fetches, `500 ms` per-domain spacing
- **Max AI deep analyses per day:** Default `20` (prevents rapid free-tier exhaustion)
- **Max screening batch size:** Default `10` headlines per fast-model call
- **Max input/output tokens per deep analysis:** Default `6,000` input / `3,500` output
- **Max article extraction payload:** Default `512 KB`
- **Cache key:** `SHA-256(contentHash + promptVersion + modelId)` — unchanged articles are never re-analyzed automatically.
- **Hard Stop:** Upon receiving HTTP `429` after bounded backoff or hitting the daily budget, the queue transitions remaining jobs to `Awaiting API quota` and never auto-enables any paid fallback.
