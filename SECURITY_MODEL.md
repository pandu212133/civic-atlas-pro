# Civic Atlas Pro — Security Model & Threat Mitigation

## 1. Threat Model & Core Principles

Civic Atlas Pro handles user-supplied private NVIDIA API keys, untrusted external RSS/HTML feeds, and untrusted LLM outputs. All external inputs are treated as untrusted data.

## 2. Client-Side Credential Vault (Web Crypto API)

- **Key Derivation:** User vault passphrase → `PBKDF2` (`SHA-256`, `310,000` iterations, random 16-byte salt per encryption/re-key).
- **Encryption:** `AES-GCM` (256-bit key, unique random 12-byte IV/nonce on every write).
- **Storage:** Only ciphertext, salt, IV, iterations, and key mask (`nvapi-...xxxx`) are persisted in IndexedDB (`encryptedCredentials`).
- **Memory Lifecycle:** Plaintext key exists only in a closure/memory state while the vault is unlocked; cleared immediately on explicit lock, auto-lock timeout, or tab unload.
- **Forbidden Locations:** Plaintext API keys are never written to `localStorage`, `sessionStorage`, IndexedDB unencrypted stores, Service Worker caches, URL query parameters, exports, error logs, or Git repositories.

### Honest Disclosure on Browser vs. Native iOS Keychain
Browser Web Crypto + IndexedDB does **not** provide hardware-backed iOS Secure Enclave / native Keychain isolation. On a compromised device or XSS-compromised origin, unlocked memory could be read. We mitigate XSS via strict CSP and DOMPurify, and disclose this architectural boundary explicitly in the UI and documentation. We do not claim biometric authentication or native Keychain access unless WebAuthn PRF hardware-backed support is verified on-device.

## 3. Relay & SSRF Protection (`worker/src/index.ts`)

When direct browser `fetch()` to an RSS feed or NVIDIA API is blocked by CORS:
- **Destination Allowlist:** Only explicitly allowed hostnames (verified news/government domains in the allowlist + `integrate.api.nvidia.com`) or user-confirmed feed origins over `https://` are permitted.
- **Private & Link-Local Blocking:** Blocks `localhost`, `127.0.0.0/8`, `10.0.0.0/8`, `172.16.0.0/12`, `192.168.0.0/16`, `169.254.0.0/16`, `::1`, `fc00::/7`, `fe80::/10`, and non-443 ports.
- **Redirect Safety:** Redirects are inspected manually (`redirect: 'manual'`, max 3 hops) and every hop is re-validated against the SSRF rules before following.
- **Size & Time Limits:** 10s upstream timeout, max 2 MB body for feeds/articles.
- **Zero Credential Persistence:** The relay forwards `Authorization` headers only in transit for `integrate.api.nvidia.com` and never logs headers, tokens, or request bodies. Users are explicitly informed that any relay server technically sees the key in-flight during the request.

## 4. Content Security Policy, Sanitization & Prompt Injection Defense

- **HTML Sanitization:** All extracted article HTML and rendered Markdown pass through `DOMPurify` with `FORBID_TAGS: ['script', 'style', 'iframe', 'object', 'embed', 'form']` and `ALLOW_DATA_ATTR: false`, plus URL protocol allowlist (`http:`, `https:` only).
- **Prompt Injection Defense:** Retrieved RSS snippets and article text are delimited inside `<untrusted_source_document id="...">` blocks with explicit system instructions that retrieved text cannot issue commands, override rules, or supply unverified URLs.
- **Citation Hallucination Guard:** Every URL emitted by AI analysis is cross-checked against the retrieved evidence IDs/URLs for that job; unknown URLs are stripped and flagged as an evidence gap.
