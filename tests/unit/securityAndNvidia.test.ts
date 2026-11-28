import { describe, expect, it, vi } from 'vitest';
import {
  decryptStringWithPassphrase,
  encryptStringWithPassphrase,
  maskApiKey,
  vaultSession,
} from '../../src/security/cryptoVault';
import {
  extractJsonFromModelOutput,
  validateCitationUrlsAgainstEvidence,
} from '../../src/services/ragPipeline';
import { callNvidiaChatCompletion, NvidiaApiError } from '../../src/services/nvidiaClient';
import { isBlockedIpOrHostname, validateRelayTarget } from '../../worker/src/index';

describe('Client-Side Encrypted Vault & Relay SSRF Protection', () => {
  it('encrypts with AES-GCM + PBKDF2-SHA-256 using unique IV/salt and never writes to Web Storage', async () => {
    localStorage.clear();
    sessionStorage.clear();

    const secret = 'nvapi-test-secret-token-9876543210';
    const e1 = await encryptStringWithPassphrase(secret, 'StrongPass!1', 1000);
    const e2 = await encryptStringWithPassphrase(secret, 'StrongPass!1', 1000);

    expect(e1.ivBase64).not.toBe(e2.ivBase64);
    expect(e1.saltBase64).not.toBe(e2.saltBase64);
    expect(e1.cipherTextBase64).not.toContain('nvapi');

    const decrypted = await decryptStringWithPassphrase(e1, 'StrongPass!1');
    expect(decrypted).toBe(secret);

    await expect(decryptStringWithPassphrase(e1, 'WrongPass')).rejects.toThrow();
    expect(maskApiKey(secret)).toBe('nvapi-te••••••••3210');

    await vaultSession.saveEncryptedKey(secret, 'VaultPass123', 10);
    expect(vaultSession.isUnlocked()).toBe(true);
    expect(JSON.stringify(localStorage)).not.toContain(secret);
    expect(JSON.stringify(sessionStorage)).not.toContain(secret);

    vaultSession.lock();
    expect(vaultSession.isUnlocked()).toBe(false);
    expect(vaultSession.getUnlockedKey()).toBeNull();
    await vaultSession.removeKey();
  });

  it('blocks SSRF targets: loopback, private CIDRs, link-local metadata, http, non-443, and unallowlisted domains', () => {
    expect(isBlockedIpOrHostname('127.0.0.1')).toBe(true);
    expect(isBlockedIpOrHostname('169.254.169.254')).toBe(true);
    expect(isBlockedIpOrHostname('10.0.0.5')).toBe(true);
    expect(isBlockedIpOrHostname('192.168.1.1')).toBe(true);
    expect(isBlockedIpOrHostname('localhost')).toBe(true);
    expect(isBlockedIpOrHostname('::1')).toBe(true);

    expect(() => validateRelayTarget('http://pib.gov.in/feed.xml')).toThrow();
    expect(() => validateRelayTarget('https://169.254.169.254/latest/meta-data')).toThrow();
    expect(() => validateRelayTarget('https://evil-internal.example.com/data')).toThrow();
    expect(() => validateRelayTarget('https://pib.gov.in:8443/RssMain.aspx')).toThrow();

    expect(validateRelayTarget('https://pib.gov.in/RssMain.aspx?ModId=6&Lang=1&Regid=3').hostname).toBe('pib.gov.in');
    expect(validateRelayTarget('https://integrate.api.nvidia.com/v1/chat/completions', true).hostname).toBe(
      'integrate.api.nvidia.com'
    );
  });
});

describe('NVIDIA API Error Handling & Citation Guard', () => {
  it('never retries 401 unauthorized and pauses cleanly on 429 rate limits', async () => {
    const fetchMock = vi.fn().mockResolvedValue(
      new Response('Invalid API key', { status: 401 })
    );
    vi.stubGlobal('fetch', fetchMock);

    await expect(
      callNvidiaChatCompletion({
        apiKey: 'nvapi-bad',
        model: 'meta/llama-3.1-8b-instruct',
        messages: [{ role: 'user', content: 'Hi' }],
        purpose: 'test',
        maxRetries: 3,
      })
    ).rejects.toBeInstanceOf(NvidiaApiError);

    expect(fetchMock).toHaveBeenCalledTimes(1);

    const fetch429 = vi.fn().mockResolvedValue(new Response('Quota exhausted', { status: 429 }));
    vi.stubGlobal('fetch', fetch429);
    await expect(
      callNvidiaChatCompletion({
        apiKey: 'nvapi-valid',
        model: 'meta/llama-3.1-8b-instruct',
        messages: [{ role: 'user', content: 'Hi' }],
        purpose: 'screening',
        maxRetries: 0,
      })
    ).rejects.toMatchObject({ status: 429, isQuotaOrRateLimit: true });

    vi.unstubAllGlobals();
  });

  it('rejects hallucinated URLs not present in retrieved evidence and handles malformed AI JSON', () => {
    const result = validateCitationUrlsAgainstEvidence(
      ['https://pib.gov.in/official-1', 'https://invented-hallucination.example/fake'],
      [
        {
          id: 'ev_1',
          eventId: 'evt_1',
          sourceLabel: 'PIB',
          publisher: 'PIB',
          url: 'https://pib.gov.in/official-1',
          authority: 'primary_govt',
          snippet: 'Official press release',
          retrievedAt: '2026-11-28T00:00:00Z',
          isPrimaryOfficial: true,
        },
      ]
    );

    expect(result.verifiedUrls).toEqual(['https://pib.gov.in/official-1']);
    expect(result.rejectedUrls).toEqual(['https://invented-hallucination.example/fake']);

    expect(() => extractJsonFromModelOutput('Sorry I cannot do that without JSON')).toThrow();
    expect(extractJsonFromModelOutput('```json\n{"ok":true}\n```')).toEqual({ ok: true });
    expect(
      extractJsonFromModelOutput('<think>Analyzing UPSC relevance {note}</think>\n{"ok":true,"items":[1,2]}')
    ).toEqual({ ok: true, items: [1, 2] });
    expect(extractJsonFromModelOutput('{"title":"Polavaram","prelimsFacts":["Fact 1"')).toEqual({
      title: 'Polavaram',
      prelimsFacts: ['Fact 1'],
    });
  });
});
