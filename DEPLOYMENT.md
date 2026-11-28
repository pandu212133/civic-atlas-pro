# Deployment Guide (Zero Monthly Cost)

## Option A: GitHub Pages + 6-Hour GitHub Actions Collector (Recommended Free Setup)
1. Push this repository to a **public** GitHub repository (public repos get unlimited GitHub Actions minutes).
2. In GitHub repo **Settings → Pages**, set **Source** to `GitHub Actions`.
3. Enable workflow permissions (**Settings → Actions → General → Read and write permissions**) so `.github/workflows/collect-feeds.yml` can commit `public/feed-index.json` every 6 hours (`30 0,6,12,18 * * *` UTC = 06:00, 12:00, 18:00, 00:00 IST).
4. Build command for subpath hosting:
   ```bash
   VITE_BASE_PATH=/civic-atlas-pro/ npm run build
   ```
   (Handled automatically by `.github/workflows/deploy-pages.yml`.)

## Option B: Cloudflare Pages + Restricted Cloudflare Worker Relay
1. Deploy static frontend to Cloudflare Pages:
   ```bash
   npm run build
   npx wrangler pages deploy dist --project-name civic-atlas-pro
   ```
2. Deploy the SSRF-hardened CORS relay (`worker/`):
   ```bash
   cd worker
   npx wrangler deploy
   ```
   Update `ALLOWED_ORIGINS` in `worker/wrangler.toml` to your exact Pages/GitHub Pages origin before deploying to production.
3. Paste the deployed `https://...workers.dev` URL into **Settings & Backup → Cloudflare Worker Relay URL**.
