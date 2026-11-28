# NVIDIA NIM API Setup Guide

Civic Atlas Pro uses NVIDIA's documented OpenAI-compatible API:
- **Base URL:** `https://integrate.api.nvidia.com/v1`
- **Chat Completions:** `https://integrate.api.nvidia.com/v1/chat/completions`
- **Model Discovery:** `https://integrate.api.nvidia.com/v1/models`

## Getting Your Free Prototyping Key
1. Sign in to [build.nvidia.com](https://build.nvidia.com) with an NVIDIA Developer account (no credit card required for prototyping tier).
2. Select any hosted model (e.g., `meta/llama-3.1-70b-instruct` or `deepseek-ai/deepseek-r1`) and click **Get API Key** (`nvapi-...`).

## Configuring in Civic Atlas Pro
1. Open **AI Vault** (Brain icon on mobile top bar, or **AI Vault & Models** on desktop sidebar).
2. Paste your `nvapi-...` key and choose a strong **Vault Passphrase** (used with PBKDF2-SHA-256 + AES-GCM to encrypt the key locally in IndexedDB).
3. Tap **Save Encrypted Key**, then **Test Connection**.
4. Tap **Discover Models (/v1/models)** or manually add any supported model ID.
5. Note on CORS: If Safari/Chrome blocks direct browser requests to `integrate.api.nvidia.com`, deploy the included restricted Cloudflare Worker (`worker/`) and paste its URL in **Settings & Backup → Cloudflare Worker Relay URL**.
