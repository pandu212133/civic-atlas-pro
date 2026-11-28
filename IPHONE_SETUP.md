# iPhone 16 Pro Max Setup Guide (Safari Add to Home Screen)

Civic Atlas Pro is built specifically for iPhone 16 Pro Max (`430×932` viewport, Dynamic Island & Home Indicator safe-area insets, OLED True Black theme).

## Step 1: Install as a Standalone PWA
1. Open your deployed HTTPS URL (GitHub Pages or Cloudflare Pages) in **Safari** on your iPhone 16 Pro Max.
2. Wait 3 seconds for the initial `feed-index.json` sync and app shell service worker cache.
3. Tap the **Share** button (square with upward arrow) in Safari's bottom bar.
4. Scroll down and tap **Add to Home Screen**.
5. Confirm the name **Civic Atlas** and tap **Add**.

## Step 2: Important iOS PWA Storage Note
- iOS isolates Home Screen PWA storage (`IndexedDB`) from normal Safari browser tabs. Set up your **AI Vault** inside the Home Screen app after adding it.
- iOS WebKit may evict IndexedDB data if a PWA is unused for extended periods or device storage is critically low. Export an encrypted backup periodically via **Settings & Backup → Export Encrypted Backup**.

## Step 3: Six-Hour Refresh Behavior on iOS
- GitHub Actions updates `public/feed-index.json` every 6 hours (`06:00, 12:00, 18:00, 00:00 IST`) without needing your iPhone open.
- When you open the Civic Atlas app on iPhone and unlock your AI Vault, queued items begin AI processing automatically.
